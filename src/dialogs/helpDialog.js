const { ComponentDialog, WaterfallDialog } = require('botbuilder-dialogs');
const { CardFactory } = require('botbuilder');
const { helpCard } = require('../cards/help');

class HelpDialog extends ComponentDialog {
    constructor() {
        super('helpDialog');
        this.addDialog(new WaterfallDialog('helpWaterfall', [
            async (stepContext) => {
                await stepContext.context.sendActivity({
                    attachments: [CardFactory.adaptiveCard(helpCard)]
                });
                return await stepContext.endDialog();
            }
        ]));
        this.initialDialogId = 'helpWaterfall';
    }
}

module.exports = { HelpDialog };
