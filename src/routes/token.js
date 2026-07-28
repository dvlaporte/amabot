const https = require('https');

async function exchangeDirectLineToken(secret) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'directline.botframework.com',
            path: '/v3/directline/tokens/generate',
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${secret}`,
                'Content-Type': 'application/json'
            }
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                if (res.statusCode === 200) {
                    try {
                        resolve(JSON.parse(data));
                    } catch (e) {
                        reject(new Error('Invalid token response'));
                    }
                } else {
                    reject(new Error(`Token exchange failed: ${res.statusCode}`));
                }
            });
        });

        req.on('error', reject);
        req.setTimeout(5000, () => { req.destroy(); reject(new Error('Token exchange timeout')); });
        req.end();
    });
}

function registerTokenRoute(server) {
    const directLineSecret = process.env.DIRECT_LINE_SECRET;

    if (!directLineSecret) {
        console.warn('[Token] DIRECT_LINE_SECRET not set — /api/token endpoint disabled');
        return;
    }

    server.post('/api/token', async (req, res, next) => {
        try {
            const tokenResponse = await exchangeDirectLineToken(directLineSecret);
            res.send(200, { token: tokenResponse.token });
        } catch (error) {
            console.error(`[Token] Exchange failed: ${error.message}`);
            res.send(500, { error: 'Failed to generate chat token' });
        }
        return next();
    });

    console.log('[Token] /api/token endpoint registered');
}

module.exports = { registerTokenRoute };
