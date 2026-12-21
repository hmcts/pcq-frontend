'use strict';

const logger = require('app/components/logger')('Init');

exports.forceHttps = function (req, res, next) {
    if (req.headers['x-forwarded-proto'] !== 'https') {
        // 302 temporary - this is a feature that can be disabled
        let url;
        try{
            url = new URL(`https://${req.get('Host')}${req.url}`);
        } catch(err){
            logger.error(err);
            url = new URL(`https://${req.get('Host')}/offline`);
        }
        return res.redirect(302, url);
    }
    next();
};


// deps - optional dependencies
exports.getStore = (redisConfig, deps = {}) => {
    if (redisConfig.enabled !== 'true') {
        const { MemoryStore } = require('express-session');
        return new MemoryStore();
    }

    const createClient = deps.createClient || require('redis').createClient;
    const RedisStore = deps.RedisStore || require('connect-redis').RedisStore;
    const options = {
        socket: {
            host: redisConfig.host,
            port: Number(redisConfig.port)
        },
        pingInterval: redisConfig.keepAlive === 'false' ? 0: 60000
    };

    if (redisConfig.useTLS === 'true') {
        options.socket.tls = true;
        options.password = redisConfig.password;
    }

    const client = createClient(options);
    client.on('error', err => logger.error(err));
    client.connect().catch(err => logger.error(err));
    return new RedisStore({ client });
};
