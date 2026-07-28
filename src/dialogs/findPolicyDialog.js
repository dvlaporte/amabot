const { ComponentDialog, WaterfallDialog } = require('botbuilder-dialogs');
const { CardFactory } = require('botbuilder');

const POLICIES = [
    { name: 'Code of Conduct', id: 'POL-HR-001', site: 'hr', library: 'HR Policies', file: 'Code-of-Conduct.docx' },
    { name: 'Acceptable Use Policy', id: 'POL-IT-001', site: 'it', library: 'IT Policies', file: 'Acceptable-Use.docx' },
    { name: 'Data Security Policy', id: 'POL-IT-002', site: 'it', library: 'IT Policies', file: 'Data-Security.docx' },
    { name: 'Remote Work Policy', id: 'POL-HR-002', site: 'hr', library: 'HR Policies', file: 'Remote-Work.docx' },
    { name: 'Travel & Expense Policy', id: 'POL-HR-003', site: 'hr', library: 'HR Policies', file: 'Travel-Expense.docx' },
    { name: 'Anti-Harassment Policy', id: 'POL-HR-004', site: 'hr', library: 'HR Policies', file: 'Anti-Harassment.docx' }
];

class FindPolicyDialog extends ComponentDialog {
    constructor() {
        super('findPolicyDialog');

        this.addDialog(new WaterfallDialog('findPolicyWaterfall', [
            this.searchPolicies.bind(this)
        ]));
        this.initialDialogId = 'findPolicyWaterfall';
    }

    async searchPolicies(stepContext) {
        const text = (stepContext.options?.text || '').toLowerCase();

        const hrUrl = process.env.SP_HR_URL || '';
        const itUrl = process.env.SP_IT_URL || '';
        const siteUrls = { hr: hrUrl, it: itUrl };

        const matches = POLICIES.filter(p =>
            text.includes(p.name.toLowerCase()) ||
            text.includes(p.id.toLowerCase()) ||
            p.name.toLowerCase().split(/\s+/).some(word => text.includes(word))
        );

        if (matches.length === 0) {
            const items = POLICIES.map(p => {
                const baseUrl = siteUrls[p.site] || '';
                const url = baseUrl ? `${baseUrl}/${encodeURIComponent(p.library)}/${p.file}` : '#';
                return { type: 'TextBlock', text: `[${p.id} - ${p.name}](${url})`, size: 'Small' };
            });

            const card = {
                type: 'AdaptiveCard',
                $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
                version: '1.5',
                body: [
                    { type: 'TextBlock', text: 'Company Policies', weight: 'Bolder', size: 'Medium' },
                    { type: 'TextBlock', text: 'Which policy are you looking for?', isSubtle: true, spacing: 'None' },
                    ...items
                ]
            };

            await stepContext.context.sendActivity({
                attachments: [CardFactory.adaptiveCard(card)]
            });
        } else {
            for (const policy of matches.slice(0, 3)) {
                const baseUrl = siteUrls[policy.site] || '';
                const url = baseUrl ? `${baseUrl}/${encodeURIComponent(policy.library)}/${policy.file}` : '#';
                const card = {
                    type: 'AdaptiveCard',
                    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
                    version: '1.5',
                    body: [
                        { type: 'TextBlock', text: policy.name, weight: 'Bolder', size: 'Medium' },
                        {
                            type: 'FactSet',
                            facts: [
                                { title: 'Document ID', value: policy.id },
                                { title: 'Library', value: policy.library },
                                { title: 'Area', value: policy.site.toUpperCase() }
                            ]
                        }
                    ],
                    actions: [
                        { type: 'Action.OpenUrl', title: 'Open Document', url }
                    ]
                };
                await stepContext.context.sendActivity({
                    attachments: [CardFactory.adaptiveCard(card)]
                });
            }
        }

        return await stepContext.endDialog();
    }
}

module.exports = { FindPolicyDialog };
