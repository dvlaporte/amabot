const helpCard = {
    type: 'AdaptiveCard',
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    version: '1.5',
    body: [
        { type: 'TextBlock', text: 'AMA Bot Help', weight: 'Bolder', size: 'Medium' },
        { type: 'TextBlock', text: 'Here is everything I can help you with:', isSubtle: true, spacing: 'None' },
        {
            type: 'Container',
            style: 'emphasis',
            items: [
                { type: 'TextBlock', text: 'PEOPLE & HR', weight: 'Bolder', size: 'Small', color: 'Accent' }
            ]
        },
        row('Find Employee', '"find [name]" or "who is [name]"', 'Search the employee directory'),
        row('HR Info', '"benefits", "PTO", "payroll"', 'Benefits, leave, compensation details'),
        row('Onboarding', '"onboarding" or "new hire"', 'New hire onboarding checklist'),
        {
            type: 'Container',
            style: 'emphasis',
            items: [
                { type: 'TextBlock', text: 'IT & POLICIES', weight: 'Bolder', size: 'Small', color: 'Accent' }
            ]
        },
        row('Submit IT Ticket', '"submit IT ticket"', 'Create a help desk ticket'),
        row('Policies', '"company policy" or "code of conduct"', 'Find and open policy documents')
    ]
};

function row(title, example, desc) {
    return {
        type: 'ColumnSet',
        spacing: 'Small',
        columns: [
            { type: 'Column', width: '110px', items: [
                { type: 'TextBlock', text: `**${title}**`, size: 'Small' }
            ]},
            { type: 'Column', width: 'stretch', items: [
                { type: 'TextBlock', text: desc, size: 'Small', wrap: true },
                { type: 'TextBlock', text: example, size: 'Small', isSubtle: true, spacing: 'None' }
            ]}
        ]
    };
}

module.exports = { helpCard };
