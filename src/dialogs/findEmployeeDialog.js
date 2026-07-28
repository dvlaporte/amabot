const { ComponentDialog, WaterfallDialog, TextPrompt } = require('botbuilder-dialogs');
const { CardFactory } = require('botbuilder');
const { GraphService } = require('../services/graphService');
const { employeeCard } = require('../cards/employee');

class FindEmployeeDialog extends ComponentDialog {
    constructor() {
        super('findEmployeeDialog');
        this.graphService = new GraphService();

        this.addDialog(new TextPrompt('namePrompt'));
        this.addDialog(new WaterfallDialog('findEmployeeWaterfall', [
            this.askNameStep.bind(this),
            this.searchStep.bind(this)
        ]));
        this.initialDialogId = 'findEmployeeWaterfall';
    }

    async askNameStep(stepContext) {
        const text = stepContext.options?.text || '';
        const nameMatch = text.match(/(?:find|search|look up|who is)\s+(.+)/i);
        if (nameMatch) {
            return await stepContext.next(nameMatch[1].trim());
        }
        return await stepContext.prompt('namePrompt', 'Who are you looking for? Enter a name:');
    }

    async searchStep(stepContext) {
        const query = stepContext.result;
        try {
            const employees = await this.graphService.searchEmployees(query);

            if (employees.length === 0) {
                await stepContext.context.sendActivity(
                    `No employees found matching "${query}". Try a first or last name.`
                );
            } else if (employees.length === 1) {
                await stepContext.context.sendActivity({
                    attachments: [CardFactory.adaptiveCard(employeeCard(employees[0]))]
                });
            } else {
                const cards = employees.slice(0, 5).map(emp =>
                    CardFactory.adaptiveCard(employeeCard(emp))
                );
                await stepContext.context.sendActivity({
                    text: `Found ${employees.length} match${employees.length > 1 ? 'es' : ''}:`,
                    attachments: cards,
                    attachmentLayout: 'carousel'
                });
            }
        } catch (error) {
            console.error('Employee search error:', error.message);
            await stepContext.context.sendActivity(
                'I had trouble searching the directory. Please try again or check the Employee Directory on SharePoint.'
            );
        }
        return await stepContext.endDialog();
    }
}

module.exports = { FindEmployeeDialog };
