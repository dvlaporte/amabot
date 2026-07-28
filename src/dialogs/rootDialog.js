const { ComponentDialog, WaterfallDialog, TextPrompt } = require('botbuilder-dialogs');
const { CardFactory } = require('botbuilder');
const { HelpDialog } = require('./helpDialog');
const { FindEmployeeDialog } = require('./findEmployeeDialog');
const { SubmitITTicketDialog } = require('./submitITTicketDialog');
const { FindPolicyDialog } = require('./findPolicyDialog');
const { OnboardingDialog } = require('./onboardingDialog');
const { HRInfoDialog } = require('./hrInfoDialog');
const { AIService } = require('../services/aiService');

const ROOT_DIALOG = 'rootDialog';
const ROOT_WATERFALL = 'rootWaterfall';
const TEXT_PROMPT = 'textPrompt';

class RootDialog extends ComponentDialog {
    constructor(cluRecognizer) {
        super(ROOT_DIALOG);

        this.cluRecognizer = cluRecognizer;
        this.aiService = new AIService();

        this.addDialog(new TextPrompt(TEXT_PROMPT));
        this.addDialog(new HelpDialog());
        this.addDialog(new FindEmployeeDialog());
        this.addDialog(new SubmitITTicketDialog());
        this.addDialog(new FindPolicyDialog());
        this.addDialog(new OnboardingDialog());
        this.addDialog(new HRInfoDialog());

        this.addDialog(new WaterfallDialog(ROOT_WATERFALL, [
            this.routeStep.bind(this)
        ]));

        this.initialDialogId = ROOT_WATERFALL;
    }

    async routeStep(stepContext) {
        const text = stepContext.context.activity.text || '';
        const result = await this.cluRecognizer.recognize(text);

        const intentMap = {
            'Help': 'helpDialog',
            'FindEmployee': 'findEmployeeDialog',
            'SubmitITTicket': 'submitITTicketDialog',
            'FindPolicy': 'findPolicyDialog',
            'Onboarding': 'onboardingDialog',
            'HRInfo': 'hrInfoDialog'
        };

        const dialogId = (result.confidence >= 0.75) ? intentMap[result.intent] : null;

        if (dialogId) {
            return await stepContext.beginDialog(dialogId, { text, entities: result.entities });
        }

        const chatHistoryAccessor = stepContext.context.turnState.get('chatHistory');
        const history = chatHistoryAccessor ? (await chatHistoryAccessor.get(stepContext.context, [])) : [];

        const aiResponse = await this.aiService.generateResponse(text, history);
        if (aiResponse) {
            if (chatHistoryAccessor) {
                history.push({ role: 'user', content: text });
                history.push({ role: 'assistant', content: aiResponse });
                while (history.length > 20) { history.shift(); }
                await chatHistoryAccessor.set(stepContext.context, history);
            }
            await stepContext.context.sendActivity(aiResponse);
        } else {
            await stepContext.context.sendActivity(
                `I'm not sure how to help with that. Type **help** to see what I can do, or try:\n` +
                `- "find John Smith"\n` +
                `- "submit IT ticket"\n` +
                `- "company policy"\n` +
                `- "benefits info"`
            );
        }
        return await stepContext.endDialog();
    }
}

module.exports = { RootDialog };
