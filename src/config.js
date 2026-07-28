const fs = require('fs');
const path = require('path');

const REQUIRED_VARS = [
    'MICROSOFT_APP_ID',
    'MICROSOFT_APP_PASSWORD',
    'MICROSOFT_APP_TENANT_ID'
];

const OPTIONAL_GROUPS = {
    'Azure OpenAI': ['AZURE_OPENAI_ENDPOINT', 'AZURE_OPENAI_API_KEY'],
    'Microsoft Graph': ['GRAPH_CLIENT_ID', 'GRAPH_CLIENT_SECRET', 'GRAPH_TENANT_ID'],
    'Azure CLU': ['CLU_ENDPOINT', 'CLU_API_KEY']
};

function validateEnv() {
    const missing = REQUIRED_VARS.filter(v => !process.env[v]);
    if (missing.length > 0) {
        console.error(`[Config] FATAL: Missing required env vars: ${missing.join(', ')}`);
        process.exit(1);
    }

    for (const [group, vars] of Object.entries(OPTIONAL_GROUPS)) {
        const groupMissing = vars.filter(v => !process.env[v]);
        if (groupMissing.length > 0 && groupMissing.length < vars.length) {
            console.warn(`[Config] WARNING: ${group} partially configured — missing: ${groupMissing.join(', ')}`);
        } else if (groupMissing.length === vars.length) {
            console.warn(`[Config] INFO: ${group} not configured — features using it will be disabled`);
        }
    }
}

function loadDataSources() {
    const configPath = path.join(__dirname, '..', 'config', 'datasources.json');
    if (!fs.existsSync(configPath)) {
        console.warn('[Config] datasources.json not found — using defaults');
        return {};
    }

    const raw = fs.readFileSync(configPath, 'utf-8');
    const resolved = raw.replace(/\$\{(\w+)\}/g, (_, varName) => process.env[varName] || '');

    try {
        return JSON.parse(resolved);
    } catch (e) {
        console.error(`[Config] Failed to parse datasources.json: ${e.message}`);
        return {};
    }
}

function isGraphConfigured() {
    return !!(process.env.GRAPH_CLIENT_ID && process.env.GRAPH_CLIENT_SECRET && process.env.GRAPH_TENANT_ID);
}

function isAIConfigured() {
    return !!(process.env.AZURE_OPENAI_ENDPOINT && process.env.AZURE_OPENAI_API_KEY);
}

function isCluConfigured() {
    return !!(process.env.CLU_ENDPOINT && process.env.CLU_API_KEY);
}

let _dataSources = null;

function getDataSources() {
    if (!_dataSources) {
        _dataSources = loadDataSources();
    }
    return _dataSources;
}

function getDataSource(name) {
    const sources = getDataSources();
    const source = sources[name];
    if (!source) {
        return null;
    }
    if (!source.siteUrl) {
        console.warn(`[Config] Data source "${name}" has no siteUrl configured`);
        return null;
    }
    return source;
}

module.exports = {
    validateEnv,
    getDataSources,
    getDataSource,
    isGraphConfigured,
    isAIConfigured,
    isCluConfigured
};
