const path = require('path');
const restify = require('restify');
const { BotFrameworkAdapter, ConversationState, MemoryStorage, UserState } = require('botbuilder');
const { AMABot } = require('./bot');
const { LoggingMiddleware } = require('./middleware/logging');
const { AccessControlMiddleware } = require('./middleware/accessControl');
const { GraphService } = require('./services/graphService');
const { registerTokenRoute } = require('./routes/token');
const { validateEnv, isGraphConfigured } = require('./config');

require('dotenv').config();

validateEnv();

const server = restify.createServer({
    name: 'ama-bot'
});

server.use(restify.plugins.bodyParser({ maxBodySize: 1024 * 256 }));

server.use((req, res, next) => {
    res.header('X-Content-Type-Options', 'nosniff');
    res.header('X-Frame-Options', 'DENY');
    res.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.header('Cache-Control', 'no-store');
    next();
});

const publicPath = path.resolve(path.join(__dirname, 'public'));
server.get('/public/*', (req, res, next) => {
    const requested = path.resolve(path.join(__dirname, 'public', req.params['*']));
    if (!requested.startsWith(publicPath)) {
        res.send(403);
        return next(false);
    }
    return restify.plugins.serveStaticFiles(publicPath)(req, res, next);
});

registerTokenRoute(server);

server.get('/health', (req, res, next) => {
    res.send(200, { status: 'ok', timestamp: new Date().toISOString() });
    return next();
});

const adapter = new BotFrameworkAdapter({
    appId: process.env.MICROSOFT_APP_ID,
    appPassword: process.env.MICROSOFT_APP_PASSWORD,
    channelAuthTenant: process.env.MICROSOFT_APP_TENANT_ID
});

adapter.onTurnError = async (context, error) => {
    console.error(`[onTurnError] ${error.message}`);
    try {
        await context.sendActivity('Something went wrong. Please try again or contact IT support.');
    } catch (sendError) {
        console.error(`[onTurnError] Failed to send error message: ${sendError.message}`);
    }
};

adapter.use(new LoggingMiddleware());

if (isGraphConfigured()) {
    const graphService = new GraphService();
    adapter.use(new AccessControlMiddleware(graphService));
}

const memoryStorage = new MemoryStorage();
const conversationState = new ConversationState(memoryStorage);
const userState = new UserState(memoryStorage);

const bot = new AMABot(conversationState, userState);

server.post('/api/messages', async (req, res) => {
    await adapter.process(req, res, (context) => bot.run(context));
});

const port = process.env.PORT || 3978;
server.listen(port, () => {
    console.log(`AMA Bot listening on port ${port}`);
});
