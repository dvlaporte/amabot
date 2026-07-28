const { ActivityHandler, CardFactory } = require('botbuilder');
const { DialogSet, DialogTurnStatus } = require('botbuilder-dialogs');
const { CLURecognizer } = require('./services/cluRecognizer');
const { RootDialog } = require('./dialogs/rootDialog');
const { welcomeCard } = require('./cards/welcome');

class AMABot extends ActivityHandler {
    constructor(conversationState, userState) {
        super();
        this.conversationState = conversationState;
        this.userState = userState;
        this.dialogState = this.conversationState.createProperty('DialogState');
        this.chatHistory = this.conversationState.createProperty('ChatHistory');

        this.cluRecognizer = new CLURecognizer();
        this.rootDialog = new RootDialog(this.cluRecognizer);
        this.dialogs = new DialogSet(this.dialogState);
        this.dialogs.add(this.rootDialog);

        this.onMessage(async (context, next) => {
            context.turnState.set('chatHistory', this.chatHistory);

            const dc = await this.dialogs.createContext(context);
            const results = await dc.continueDialog();

            if (results.status === DialogTurnStatus.empty) {
                await dc.beginDialog(this.rootDialog.id);
            }
            await next();
        });

        this.onMembersAdded(async (context, next) => {
            for (const member of context.activity.membersAdded) {
                if (member.id !== context.activity.recipient.id) {
                    await context.sendActivity({
                        attachments: [CardFactory.adaptiveCard(welcomeCard)]
                    });
                }
            }
            await next();
        });
    }

    async run(context) {
        await super.run(context);
        await this.conversationState.saveChanges(context, false);
        await this.userState.saveChanges(context, false);
    }
}

module.exports = { AMABot };
