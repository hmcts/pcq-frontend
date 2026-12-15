import chai from 'chai';
import config from 'config';
import rewire from 'rewire';
import sinon from 'sinon';
import request from 'supertest';
import { fileURLToPath } from 'node:url';

const { expect } = chai;
const appPath = fileURLToPath(new URL('../../app.js', import.meta.url));

describe('CSRF protection', () => {
    let server;
    let agent;
    let warn;
    let error;
    let originalPort;
    let originalCsrfProtection;

    before(() => {
        originalPort = config.app.port;
        originalCsrfProtection = config.app.useCSRFProtection;
        config.app.port = 0;
        config.app.useCSRFProtection = 'true';

        warn = sinon.spy();
        error = sinon.spy();
        const app = rewire(appPath);
        app.__set__('logger', () => ({warn, error}));
        server = app.init();
        agent = request.agent(server.app);
    });

    after(() => {
        server.http.close();
        config.app.port = originalPort;
        config.app.useCSRFProtection = originalCsrfProtection;
    });

    beforeEach(() => {
        warn.resetHistory();
        error.resetHistory();
    });

    it('logs and rejects a request without a parsed body', async () => {
        await agent.post('/csrf-test').expect(500);

        expect(warn.calledOnce).to.equal(true);
        expect(warn.firstCall.args[0]).to.contain('POST request body is unavailable');
        expect(error.firstCall.args[0].code).to.equal('EBADCSRFTOKEN');
    });

    it('logs and rejects a request with an unsupported content type without logging its body', async () => {
        await agent.post('/csrf-test').type('text').send('private data').expect(500);

        expect(warn.calledOnce).to.equal(true);
        expect(warn.firstCall.args[0]).to.contain('Content-Type header present: true');
        expect(warn.firstCall.args[0]).not.to.contain('private data');
        expect(error.firstCall.args[0].code).to.equal('EBADCSRFTOKEN');
    });

    it('accepts a valid form token without logging a missing body', async () => {
        const tokenResponse = await agent.get('/csrf-token').expect(200);
        await agent.post('/csrf-test').type('form').send({_csrf: tokenResponse.body.csrfToken}).expect(404);

        expect(warn.called).to.equal(false);
    });

    it('rejects a parsed form without a token', async () => {
        await agent.post('/csrf-test').type('form').send({field: 'value'}).expect(500);

        expect(warn.called).to.equal(false);
        expect(error.firstCall.args[0].code).to.equal('EBADCSRFTOKEN');
    });
});
