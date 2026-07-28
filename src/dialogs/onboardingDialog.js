const { ComponentDialog, WaterfallDialog } = require('botbuilder-dialogs');
const { CardFactory } = require('botbuilder');

class OnboardingDialog extends ComponentDialog {
    constructor() {
        super('onboardingDialog');

        this.addDialog(new WaterfallDialog('onboardingWaterfall', [
            this.showOnboarding.bind(this)
        ]));
        this.initialDialogId = 'onboardingWaterfall';
    }

    async showOnboarding(stepContext) {
        const card = {
            type: 'AdaptiveCard',
            $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
            version: '1.5',
            body: [
                { type: 'TextBlock', text: 'New Hire Onboarding', weight: 'Bolder', size: 'Medium' },
                { type: 'TextBlock', text: 'Complete these steps during your first weeks.', isSubtle: true, spacing: 'None' },
                {
                    type: 'Container',
                    style: 'emphasis',
                    items: [
                        { type: 'TextBlock', text: 'BEFORE DAY 1', weight: 'Bolder', size: 'Small', color: 'Attention' }
                    ]
                },
                this.step('1', 'Complete Pre-hire Paperwork', 'Submit all forms to HR before your start date', 'HR Department'),
                this.step('2', 'Sign NDA & Offer Letter', 'Must be signed before access is granted', 'HR Department'),
                {
                    type: 'Container',
                    style: 'emphasis',
                    items: [
                        { type: 'TextBlock', text: 'WEEK 1', weight: 'Bolder', size: 'Small', color: 'Warning' }
                    ]
                },
                this.step('3', 'Badge & Building Access', 'Report to front desk with photo ID', 'Office Manager'),
                this.step('4', 'IT Setup', 'Submit ticket for email, VPN, and system access', 'IT Help Desk'),
                this.step('5', 'Team Orientation', 'Meet your manager and team members', 'Your Manager'),
                {
                    type: 'Container',
                    style: 'emphasis',
                    items: [
                        { type: 'TextBlock', text: 'FIRST 30 DAYS', weight: 'Bolder', size: 'Small', color: 'Good' }
                    ]
                },
                this.step('6', 'Required Training', 'Complete mandatory compliance training', 'HR / LMS'),
                this.step('7', '30-Day Check-in', 'Review goals and progress with your manager', 'Your Manager')
            ]
        };

        await stepContext.context.sendActivity({
            attachments: [CardFactory.adaptiveCard(card)]
        });

        return await stepContext.endDialog();
    }

    step(num, title, desc, contact) {
        return {
            type: 'ColumnSet',
            spacing: 'Small',
            columns: [
                { type: 'Column', width: '30px', items: [
                    { type: 'TextBlock', text: num, weight: 'Bolder', size: 'Medium', horizontalAlignment: 'Center' }
                ]},
                { type: 'Column', width: 'stretch', items: [
                    { type: 'TextBlock', text: `**${title}**`, size: 'Small' },
                    { type: 'TextBlock', text: desc, size: 'Small', isSubtle: true, spacing: 'None', wrap: true },
                    { type: 'TextBlock', text: contact, size: 'Small', isSubtle: true, spacing: 'None' }
                ]}
            ]
        };
    }
}

module.exports = { OnboardingDialog };
