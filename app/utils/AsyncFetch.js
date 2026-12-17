'use strict';

const config = require('config');
const logger = require('app/components/logger');
const log = logger('Init');

class AsyncFetch {
    buildRequest(url, fetchOptions) {
        return new Request(url, fetchOptions);
    }

    retryOptions() {
        return {
            retries: config.utils.api.retries,
            retryDelay: config.utils.api.retryDelay
        };
    }

    isHealthEndpoint(url) {
        return url.endsWith('health');
    }

    async fetch(url, fetchOptions, parseBody) {
        if (!this.isHealthEndpoint(url)) {
            log.info(`Calling url ${url}`);
        }

        let asyncReq;
        let response;
        try {
            asyncReq = this.buildRequest(url, fetchOptions);
            response = await fetch(asyncReq, this.retryOptions());

            if (!this.isHealthEndpoint(url)) {
                log.info(`Status: ${response.status}`);
            }
            const body = await parseBody(response);

            if (!response.ok) {
                log.error(`HTTP ${response.status}: ${response.statusText}`);
                this.logBody(body);

                if (response.status !== 400) {
                    throw new Error(response.statusText);
                }
            }

            return body;
        } catch (err) {
            const method = asyncReq ? ` ${asyncReq.method}` : '';
            const status = response ? ` HTTP ${response.status}` : '';
            log.error(`AsyncFetch failed${method}${status}: ${err}`);
            throw err;
        }
    }

    logBody(body) {
        try {
            const json = JSON.stringify(body);
            log.error(json);
        } catch (e) {
            log.error(body);
            return e;
        }
    }
}

module.exports = AsyncFetch;
