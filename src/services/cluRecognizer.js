const { ConversationAnalysisClient } = require('@azure/ai-language-conversations');
const { AzureKeyCredential } = require('@azure/core-auth');

class CLURecognizer {
    constructor() {
        this.endpoint = process.env.CLU_ENDPOINT;
        this.apiKey = process.env.CLU_API_KEY;
        this.projectName = process.env.CLU_PROJECT_NAME || 'ama-bot-clu';
        this.deploymentName = process.env.CLU_DEPLOYMENT_NAME || 'production';
        this.isConfigured = !!(this.endpoint && this.apiKey);
    }

    async recognize(text) {
        if (!this.isConfigured) {
            return this.keywordFallback(text);
        }

        try {
            const client = new ConversationAnalysisClient(
                this.endpoint,
                new AzureKeyCredential(this.apiKey)
            );

            const result = await client.analyzeConversation({
                kind: 'Conversation',
                analysisInput: {
                    conversationItem: {
                        id: '1',
                        text: text,
                        participantId: 'user'
                    }
                },
                parameters: {
                    projectName: this.projectName,
                    deploymentName: this.deploymentName
                }
            });

            const prediction = result.result.prediction;
            const topIntent = prediction.topIntent;
            const topIntentObj = (prediction.intents || []).find(i => i.category === topIntent);
            const confidence = topIntentObj?.confidenceScore || 0;
            console.log(`[CLU] "${text}" → intent=${topIntent}, confidence=${confidence}`);
            return {
                intent: topIntent,
                confidence,
                entities: prediction.entities || []
            };
        } catch (error) {
            console.error(`CLU error: ${error.message}`);
            return this.keywordFallback(text);
        }
    }

    keywordFallback(text) {
        const lower = text.toLowerCase().trim();
        const map = [
            { patterns: ['help', 'menu', 'what can you do'], intent: 'Help' },
            { patterns: ['find employee', 'search employee', 'look up employee', 'who is', 'employee directory'], intent: 'FindEmployee' },
            { patterns: ['it ticket', 'submit ticket', 'help desk', 'tech support'], intent: 'SubmitITTicket' },
            { patterns: ['find policy', 'show policy', 'company policy', 'code of conduct', 'security policy'], intent: 'FindPolicy' },
            { patterns: ['onboarding', 'new hire', 'first day', 'orientation'], intent: 'Onboarding' },
            { patterns: ['hr benefits', 'pto policy', 'leave policy', 'payroll info'], intent: 'HRInfo' }
        ];

        for (const { patterns, intent } of map) {
            if (patterns.some(p => lower.includes(p))) {
                return { intent, confidence: 0.85, entities: [], fallback: true };
            }
        }

        return { intent: 'None', confidence: 0, entities: [], fallback: true };
    }
}

module.exports = { CLURecognizer };
