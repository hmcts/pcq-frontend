import chai from 'chai';
import utils from 'app/components/utils.js';
import sinon from 'sinon';

const { expect } = chai;

describe('utils', () => {

    describe('forceHttps', () => {
        it('redirects to https site on http call', () => {
            const req = {
                headers: {'x-forwarded-proto': 'http'},
                url: '/test',
                get: () => 'localhost'
            };
            const res = {redirect: sinon.spy()};
            const next = sinon.spy();

            utils.forceHttps(req, res, next);

            expect(res.redirect.calledOnce).to.equal(true);
            expect(res.redirect.args[0][1].href).to.equal('https://localhost/test');
            expect(next.notCalled).to.equal(true);
        });

        it('calls next if req is https already', () => {
            const req = {
                headers: {'x-forwarded-proto': 'https'},
                url: '/test',
                get: () => 'localhost'
            };
            const res = {redirect: sinon.spy()};
            const next = sinon.spy();

            utils.forceHttps(req, res, next);

            expect(next.calledOnce).to.equal(true);
            expect(res.redirect.notCalled).to.equal(true);
        });

        it('redirects to offline if url not valid', () => {
            const req = {
                headers: {'x-forwarded-proto': 'http'},
                url: '[/]test',
                get: () => 'localhost'
            };
            const res = {redirect: sinon.spy()};
            const next = sinon.spy();

            utils.forceHttps(req, res, next);

            expect(res.redirect.calledOnce).to.equal(true);
            expect(res.redirect.args[0][1].href).to.equal('https://localhost/offline');
            expect(next.notCalled).to.equal(true);
        });
    });

    describe('getStore', () => {
        const redisConfig = {
            enabled: 'true',
            host: 'localhost',
            port: '6379'
        };

        let redisClientStub;
        let createClientStub;
        let RedisStoreStub;
        let deps;

        beforeEach(() => {
            redisClientStub = {
                on: sinon.stub(),
                connect: sinon.stub().resolves()
            };

            createClientStub = sinon.stub().returns(redisClientStub);
            RedisStoreStub = sinon.spy();
            deps = {
                createClient: createClientStub,
                RedisStore: RedisStoreStub
            };
        });

        it('connects the client and passes it to RedisStore', () => {
            const store = utils.getStore(redisConfig, deps);

            expect(store).to.be.instanceOf(RedisStoreStub);
            sinon.assert.calledOnceWithExactly(RedisStoreStub, {
                client: redisClientStub
            });
            sinon.assert.calledOnceWithExactly(
                redisClientStub.on, 'error', sinon.match.func
            );
            sinon.assert.calledOnce(redisClientStub.connect);
            sinon.assert.callOrder(redisClientStub.on, redisClientStub.connect);
        });

        it('sets a 60-second ping interval by default', () => {
            utils.getStore(redisConfig, deps);

            expect(createClientStub.firstCall.args[0].pingInterval).to.equal(60000);
        });

        it('disables periodic pings when keepAlive is false', () => {
            utils.getStore({ ...redisConfig, keepAlive: 'false' }, deps);

            expect(createClientStub.firstCall.args[0].pingInterval).to.equal(0);
        });

        it('sets password and socket TLS when TLS is enabled', () => {
            utils.getStore({
                ...redisConfig,
                useTLS: 'true',
                password: 'secret'
            }, deps);

            const options = createClientStub.firstCall.args[0];
            expect(options.socket).to.deep.equal({
                host: 'localhost',
                port: 6379,
                tls: true
            });
            expect(options.password).to.equal('secret');
        });

        it('omits password and socket TLS when TLS is disabled', () => {
            utils.getStore({
                ...redisConfig,
                useTLS: 'false',
                password: 'secret'
            }, deps);

            const options = createClientStub.firstCall.args[0];
            expect(options.socket).to.deep.equal({
                host: 'localhost',
                port: 6379
            });
            expect(options).to.not.have.property('password');
        });
    });

});
