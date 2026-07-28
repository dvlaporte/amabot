const { Client } = require('@microsoft/microsoft-graph-client');
const { ClientSecretCredential } = require('@azure/identity');
const { TokenCredentialAuthenticationProvider } = require('@microsoft/microsoft-graph-client/authProviders/azureTokenCredentials');
const { getDataSource, isGraphConfigured } = require('../config');

class GraphService {
    constructor() {
        this._client = null;
        this._siteIdCache = new Map();
        this._listIdCache = new Map();
    }

    get client() {
        if (!this._client) {
            if (!isGraphConfigured()) {
                throw new Error('Graph API not configured');
            }
            const credential = new ClientSecretCredential(
                process.env.GRAPH_TENANT_ID,
                process.env.GRAPH_CLIENT_ID,
                process.env.GRAPH_CLIENT_SECRET
            );
            const authProvider = new TokenCredentialAuthenticationProvider(credential, {
                scopes: ['https://graph.microsoft.com/.default']
            });
            this._client = Client.initWithMiddleware({ authProvider });
        }
        return this._client;
    }

    async searchEmployees(query) {
        const ds = getDataSource('employees');
        if (!ds) return [];

        const siteId = await this.getSiteId(ds.siteUrl);
        const listId = await this.getListId(siteId, ds.listName);
        if (!listId) return [];

        const items = await this.client
            .api(`/sites/${siteId}/lists/${listId}/items`)
            .expand('fields')
            .top(500)
            .get();

        const q = (query || '').toLowerCase();
        const f = ds.fields;
        return (items.value || [])
            .filter(item => {
                const first = (item.fields[f.firstName] || item.fields.Title || '').toLowerCase();
                const last = (item.fields[f.lastName] || '').toLowerCase();
                return first.includes(q) || last.includes(q) || `${first} ${last}`.includes(q);
            })
            .slice(0, 10)
            .map(item => ({
                firstName: item.fields[f.firstName] || item.fields.Title,
                lastName: item.fields[f.lastName],
                title: item.fields[f.title],
                department: item.fields[f.department],
                email: item.fields[f.email],
                phone: item.fields[f.phone],
                location: item.fields[f.location]
            }));
    }

    async getKBArticles(category) {
        const ds = getDataSource('knowledgeBase');
        if (!ds) return [];

        const siteId = await this.getSiteId(ds.siteUrl);
        const listId = await this.getListId(siteId, ds.listName);
        if (!listId) return [];

        const items = await this.client
            .api(`/sites/${siteId}/lists/${listId}/items`)
            .expand('fields')
            .top(500)
            .get();

        let results = items.value || [];
        const f = ds.fields;
        if (category) {
            const cat = category.toLowerCase();
            results = results.filter(item =>
                (item.fields[f.category] || '').toLowerCase() === cat
            );
        }

        return results.slice(0, 10).map(item => ({
            title: item.fields[f.title] || item.fields.Title,
            summary: item.fields[f.summary],
            category: item.fields[f.category],
            id: item.id
        }));
    }

    async queryList(dataSourceName) {
        const ds = getDataSource(dataSourceName);
        if (!ds) return [];

        const siteId = await this.getSiteId(ds.siteUrl);
        const listId = await this.getListId(siteId, ds.listName);
        if (!listId) return [];

        const items = await this.client
            .api(`/sites/${siteId}/lists/${listId}/items`)
            .expand('fields')
            .top(500)
            .get();

        const f = ds.fields;
        return (items.value || []).map(item => {
            const mapped = {};
            for (const [key, spField] of Object.entries(f)) {
                mapped[key] = item.fields[spField];
            }
            return mapped;
        });
    }

    async getSiteId(siteUrl) {
        if (this._siteIdCache.has(siteUrl)) {
            return this._siteIdCache.get(siteUrl);
        }
        const url = new URL(siteUrl);
        const result = await this.client
            .api(`/sites/${url.hostname}:${url.pathname}`)
            .select('id')
            .get();
        this._siteIdCache.set(siteUrl, result.id);
        return result.id;
    }

    async getListId(siteId, listName) {
        const cacheKey = `${siteId}:${listName}`;
        if (this._listIdCache.has(cacheKey)) {
            return this._listIdCache.get(cacheKey);
        }
        const result = await this.client
            .api(`/sites/${siteId}/lists`)
            .filter(`displayName eq '${listName}'`)
            .select('id')
            .get();
        const id = result.value[0]?.id || null;
        if (id) {
            this._listIdCache.set(cacheKey, id);
        }
        return id;
    }
}

module.exports = { GraphService };
