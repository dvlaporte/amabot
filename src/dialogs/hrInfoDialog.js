const { ComponentDialog, WaterfallDialog } = require('botbuilder-dialogs');
const { CardFactory } = require('botbuilder');

class HRInfoDialog extends ComponentDialog {
    constructor() {
        super('hrInfoDialog');

        this.addDialog(new WaterfallDialog('hrInfoWaterfall', [
            this.showHRInfo.bind(this)
        ]));
        this.initialDialogId = 'hrInfoWaterfall';
    }

    async showHRInfo(stepContext) {
        const text = (stepContext.options?.text || '').toLowerCase();

        let body;
        if (text.includes('benefit') || text.includes('compensation')) {
            body = this.benefitsInfo();
        } else if (text.includes('pto') || text.includes('leave') || text.includes('vacation')) {
            body = this.ptoInfo();
        } else if (text.includes('payroll') || text.includes('pay')) {
            body = this.payrollInfo();
        } else {
            body = this.generalHR();
        }

        const hrUrl = process.env.SP_HR_URL || '#';

        const card = {
            type: 'AdaptiveCard',
            $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
            version: '1.5',
            body,
            actions: [
                {
                    type: 'Action.OpenUrl',
                    title: 'HR Home',
                    url: `${hrUrl}/SitePages/Home.aspx`
                }
            ]
        };

        await stepContext.context.sendActivity({
            attachments: [CardFactory.adaptiveCard(card)]
        });

        return await stepContext.endDialog();
    }

    generalHR() {
        return [
            { type: 'TextBlock', text: 'HR & People Resources', weight: 'Bolder', size: 'Medium' },
            { type: 'TextBlock', text: 'Human Resources contacts and quick links', isSubtle: true, spacing: 'None' },
            { type: 'TextBlock', text: 'Ask me about:', size: 'Small', spacing: 'Medium' },
            { type: 'TextBlock', text: '- **benefits** or **compensation**\n- **PTO** or **leave**\n- **payroll** or **pay schedule**', size: 'Small', wrap: true }
        ];
    }

    benefitsInfo() {
        return [
            { type: 'TextBlock', text: 'Benefits & Compensation', weight: 'Bolder', size: 'Medium' },
            { type: 'TextBlock', text: 'Contact HR for the latest benefits details or check the HR SharePoint site.', size: 'Small', wrap: true }
        ];
    }

    ptoInfo() {
        return [
            { type: 'TextBlock', text: 'PTO & Leave Policy', weight: 'Bolder', size: 'Medium' },
            { type: 'TextBlock', text: 'Check with HR or the employee handbook for current PTO policies and accrual rates.', size: 'Small', wrap: true }
        ];
    }

    payrollInfo() {
        return [
            { type: 'TextBlock', text: 'Payroll Information', weight: 'Bolder', size: 'Medium' },
            { type: 'TextBlock', text: 'Contact HR or Payroll for pay schedule, direct deposit, and tax document questions.', size: 'Small', wrap: true }
        ];
    }
}

module.exports = { HRInfoDialog };
