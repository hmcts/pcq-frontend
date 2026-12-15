import chai from 'chai';
import nock from 'nock';
import rewire from 'rewire';
import sinon from 'sinon';
import AsyncFetch from 'app/utils/AsyncFetch.js';

const { expect } = chai;
const asyncFetch = new AsyncFetch();

describe('AsyncFetch', () => {
    const testUrl = 'http://localhost:8888';
    it('parses a valid request', async () => {
        nock(testUrl)
            .get('/')
            .reply(
                200,
                {expect: 'this json'}
            );

        const body = await asyncFetch.fetch(testUrl, {}, res => res.json());
        expect(body).to.deep.equal({expect: 'this json'});
    });

    it('parses body on 400', async () => {
        nock(testUrl)
            .get('/')
            .reply(
                400,
                {expect: 'this json'}
            );

        const body = await asyncFetch.fetch(testUrl, {}, res => res.json());
        expect(body).to.deep.equal({expect: 'this json'});
    });

    it('rejects bad requests (not 400)', async () => {
        nock(testUrl)
            .get('/')
            .reply(404);

        let errored = false;
        try {
            await asyncFetch.fetch(testUrl, {}, res => res.json());
        } catch (err) {
            errored = true;
            expect(err.message).to.contain('Unexpected end of JSON input');
        }
        expect(errored).to.equal(true);
    });

    it('rejects bad requests (not 400) with json body', async () => {
        nock(testUrl)
            .get('/')
            .reply(
                404,
                {test: 'json'}
            );

        let errored = false;
        try {
            await asyncFetch.fetch(testUrl, {}, res => res.json());
        } catch (err) {
            errored = true;
            expect(err.message).to.contain('Not Found');
        }
        expect(errored).to.equal(true);
    });

    it('logs a non json body', () => {
        const RewiredAsyncFetch = rewire('app/utils/AsyncFetch');
        const JSON = {
            stringify: () => {
                throw Error('Force error');
            }
        };
        const revert = RewiredAsyncFetch.__set__('JSON', JSON);
        const testAsyncFetch = new RewiredAsyncFetch();

        // Test will fail if the error thrown is not caught
        const err = testAsyncFetch.logBody('non json');
        expect(err.message).to.equal('Force error');
        revert();
    });

    it('logs the status code for a 400 response while returning its body', async () => {
        const RewiredAsyncFetch = rewire('app/utils/AsyncFetch');
        const log = {info: sinon.spy(), error: sinon.spy()};
        RewiredAsyncFetch.__set__('log', log);
        nock(testUrl).get('/').reply(400, {message: 'invalid'});

        const body = await new RewiredAsyncFetch().fetch(testUrl, {}, res => res.json());

        expect(body).to.deep.equal({message: 'invalid'});
        expect(log.error.calledWith('HTTP 400: Bad Request')).to.equal(true);
    });

    it('logs the method, status and error when response parsing fails', async () => {
        const RewiredAsyncFetch = rewire('app/utils/AsyncFetch');
        const log = {info: sinon.spy(), error: sinon.spy()};
        RewiredAsyncFetch.__set__('log', log);
        nock(testUrl).get('/').reply(502, 'not json');

        try {
            await new RewiredAsyncFetch().fetch(testUrl, {}, res => res.json());
            expect.fail('Expected response parsing to fail');
        } catch (err) {
            expect(err).to.be.instanceOf(SyntaxError);
        }

        expect(log.error.firstCall.args[0]).to.equal('HTTP 502: Bad Gateway');
        expect(log.error.lastCall.args[0]).to.contain('AsyncFetch failed GET HTTP 502: SyntaxError:');
    });

    it('logs the request method and error when fetch fails', async () => {
        const RewiredAsyncFetch = rewire('app/utils/AsyncFetch');
        const log = {info: sinon.spy(), error: sinon.spy()};
        RewiredAsyncFetch.__set__('log', log);
        const revert = RewiredAsyncFetch.__set__('fetch', sinon.stub().rejects(new Error('network failure')));

        try {
            await new RewiredAsyncFetch().fetch(testUrl, {method: 'POST'}, res => res.json());
            expect.fail('Expected fetch to fail');
        } catch (err) {
            expect(err.message).to.equal('network failure');
        } finally {
            revert();
        }

        expect(log.error.calledOnce).to.equal(true);
        expect(log.error.firstCall.args[0]).to.contain('AsyncFetch failed POST: Error: network failure');
    });
});
