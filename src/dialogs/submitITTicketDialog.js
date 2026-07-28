const { ComponentDialog, WaterfallDialog, TextPrompt, ChoicePrompt, ChoiceFactory } = require('botbuilder-dialogs');
const { CardFactory } = require('botbuilder');

class SubmitITTicketDialog extends ComponentDialog {
    constructor() {
        super('submitITTicketDialog');

        this.addDialog(new TextPrompt('ticketSubject'));
        this.addDialog(new TextPrompt('ticketDescription'));
        this.addDialog(new ChoicePrompt('ticketPriority'));
        this.addDialog(new ChoicePrompt('ticketCategory'));

        this.addDialog(new WaterfallDialog('submitITTicketWaterfall', [
            this.categoryStep.bind(this),
            this.subjectStep.bind(this),
            this.descriptionStep.bind(this),
            this.priorityStep.bind(this),
            this.confirmStep.bind(this)
        ]));
        this.initialDialogId = 'submitITTicketWaterfall';
    }

    async categoryStep(stepContext) {
        return await stepContext.prompt('ticketCategory', {
            prompt: 'What type of IT issue?',
            choices: ChoiceFactory.toChoices([
                'Network / VPN', 'Hardware', 'Software', 'Account / Access',
                'Email', 'Security Incident', 'Other'
            ])
        });
    }

    async subjectStep(stepContext) {
        stepContext.values.category = stepContext.result.value;
        return await stepContext.prompt('ticketSubject', 'Brief subject for the ticket:');
    }

    async descriptionStep(stepContext) {
        stepContext.values.subject = stepContext.result;
        return await stepContext.prompt('ticketDescription', 'Describe the issue:');
    }

    async priorityStep(stepContext) {
        stepContext.values.description = stepContext.result;
        return await stepContext.prompt('ticketPriority', {
            prompt: 'Priority level?',
            choices: ChoiceFactory.toChoices(['Low', 'Medium', 'High', 'Critical'])
        });
    }

    async confirmStep(stepContext) {
        stepContext.values.priority = stepContext.result.value;
        const ticketNum = `INC-${Date.now().toString().slice(-6)}`;

        const card = {
            type: 'AdaptiveCard',
            $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
            version: '1.5',
            body: [
                {
                    type: 'Container',
                    style: 'emphasis',
                    items: [
                        { type: 'TextBlock', text: 'IT Ticket Submitted', weight: 'Bolder', size: 'Medium', color: 'Good' },
                        { type: 'TextBlock', text: ticketNum, weight: 'Bolder', size: 'ExtraLarge', spacing: 'None' }
                    ]
                },
                {
                    type: 'FactSet',
                    facts: [
                        { title: 'Category', value: stepContext.values.category },
                        { title: 'Subject', value: stepContext.values.subject },
                        { title: 'Priority', value: stepContext.values.priority },
                        { title: 'Status', value: 'New' },
                        { title: 'Assigned To', value: 'IT Help Desk' }
                    ]
                },
                {
                    type: 'TextBlock',
                    text: stepContext.values.description,
                    wrap: true,
                    spacing: 'Medium',
                    size: 'Small',
                    color: 'Dark'
                },
                {
                    type: 'TextBlock',
                    text: 'Contact IT Help Desk for urgent issues.',
                    size: 'Small',
                    isSubtle: true,
                    spacing: 'Medium'
                }
            ]
        };

        await stepContext.context.sendActivity({
            attachments: [CardFactory.adaptiveCard(card)]
        });

        return await stepContext.endDialog();
    }
}

module.exports = { SubmitITTicketDialog };
