const { getDataSource, isGraphConfigured } = require('../config');

const CACHE_TTL_MS = 5 * 60 * 1000;
const ACCESS_DENIED_MSG = 'You do not have access to AMA Bot. Please contact your administrator to request access.';

class AccessControlMiddleware {
    constructor(graphService) {
        this.graphService = graphService;
        this._cache = new Map();
        this._allowedUsers = null;
        this._lastFetch = 0;
    }

    async onTurn(context, next) {
        if (context.activity.type !== 'message') {
            return await next();
        }

        if (!isGraphConfigured()) {
            return await next();
        }

        const acConfig = getDataSource('accessControl');
        if (!acConfig) {
            return await next();
        }

        const userEmail = this._getUserEmail(context);
        if (!userEmail) {
            await context.sendActivity(ACCESS_DENIED_MSG);
            return;
        }

        const isAllowed = await this._checkAccess(userEmail, acConfig);
        if (!isAllowed) {
            await context.sendActivity(ACCESS_DENIED_MSG);
            return;
        }

        return await next();
    }

    _getUserEmail(context) {
        const from = context.activity.from;
        if (!from) return null;

        if (from.aadObjectId && context.activity.channelData?.tenant?.id) {
            return (from.name || '').toLowerCase();
        }

        const email = from.id || from.name || '';
        if (email.includes('@')) {
            return email.toLowerCase();
        }

        const channelAccount = context.activity.recipient;
        if (channelAccount && channelAccount.id && channelAccount.id.includes('@')) {
            return channelAccount.id.toLowerCase();
        }

        return (from.name || from.id || '').toLowerCase();
    }

    async _checkAccess(userIdentifier, acConfig) {
        try {
            const allowedUsers = await this._fetchAllowedUsers(acConfig);
            if (!allowedUsers || allowedUsers.length === 0) {
                console.warn('[AccessControl] Authorized users list is empty — denying all');
                return false;
            }

            const normalized = userIdentifier.toLowerCase().trim();
            return allowedUsers.some(u =>
                u.email === normalized ||
                u.displayName === normalized
            );
        } catch (error) {
            console.error(`[AccessControl] Error checking access: ${error.message}`);
            return false;
        }
    }

    async _fetchAllowedUsers(acConfig) {
        const now = Date.now();
        if (this._allowedUsers && (now - this._lastFetch) < CACHE_TTL_MS) {
            return this._allowedUsers;
        }

        try {
            const siteId = await this.graphService.getSiteId(acConfig.siteUrl);
            const listId = await this.graphService.getListId(siteId, acConfig.listName);

            if (!listId) {
                console.error(`[AccessControl] List "${acConfig.listName}" not found`);
                return null;
            }

            const items = await this.graphService.client
                .api(`/sites/${siteId}/lists/${listId}/items`)
                .expand('fields')
                .top(1000)
                .get();

            const fields = acConfig.fields;
            this._allowedUsers = (items.value || [])
                .filter(item => {
                    const activeField = fields.active ? item.fields[fields.active] : true;
                    return activeField === true || activeField === 'Yes' || activeField === 'Active';
                })
                .map(item => ({
                    email: (item.fields[fields.email] || '').toLowerCase().trim(),
                    displayName: (item.fields[fields.displayName] || '').toLowerCase().trim(),
                    role: item.fields[fields.role] || 'user'
                }));

            this._lastFetch = now;
            console.log(`[AccessControl] Loaded ${this._allowedUsers.length} authorized users`);
            return this._allowedUsers;
        } catch (error) {
            console.error(`[AccessControl] Failed to fetch authorized users: ${error.message}`);
            if (this._allowedUsers) {
                console.warn('[AccessControl] Using stale cache');
                return this._allowedUsers;
            }
            return null;
        }
    }

    clearCache() {
        this._allowedUsers = null;
        this._lastFetch = 0;
    }
}

module.exports = { AccessControlMiddleware };
