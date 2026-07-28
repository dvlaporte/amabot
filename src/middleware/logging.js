class LoggingMiddleware {
    async onTurn(context, next) {
        const activity = context.activity;
        if (activity.type === 'message') {
            const from = activity.from?.name || activity.from?.id || 'unknown';
            const channel = activity.channelId || 'unknown';
            console.log(`[${new Date().toISOString()}] ${channel}/${from}: message received`);
        }
        await next();
    }
}

module.exports = { LoggingMiddleware };
