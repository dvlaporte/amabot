const welcomeCard = {
    type: 'AdaptiveCard',
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    version: '1.5',
    body: [
        {
            type: 'Container',
            style: 'emphasis',
            bleed: true,
            items: [
                {
                    type: 'ColumnSet',
                    columns: [
                        {
                            type: 'Column',
                            width: 'auto',
                            items: [
                                { type: 'TextBlock', text: '●', size: 'ExtraLarge', weight: 'Bolder', color: 'Good' }
                            ]
                        },
                        {
                            type: 'Column',
                            width: 'stretch',
                            verticalContentAlignment: 'Center',
                            items: [
                                { type: 'TextBlock', text: 'AMA Bot', weight: 'Bolder', size: 'Large' },
                                { type: 'TextBlock', text: 'AMA AI Assistant', size: 'Small', isSubtle: true, spacing: 'None' }
                            ]
                        }
                    ]
                }
            ]
        },
        {
            type: 'TextBlock',
            text: 'Welcome! I can help you find people, look up policies, submit IT tickets, and more.',
            wrap: true,
            spacing: 'Medium'
        },
        {
            type: 'TextBlock',
            text: 'Try one of these:',
            weight: 'Bolder',
            size: 'Small',
            spacing: 'Medium'
        },
        {
            type: 'ColumnSet',
            columns: [
                {
                    type: 'Column',
                    width: 'stretch',
                    items: [
                        { type: 'TextBlock', text: '**People**', size: 'Small' },
                        { type: 'TextBlock', text: '"find John Smith"', size: 'Small', isSubtle: true, spacing: 'None' },
                        { type: 'TextBlock', text: '**IT Support**', size: 'Small', spacing: 'Medium' },
                        { type: 'TextBlock', text: '"submit IT ticket"', size: 'Small', isSubtle: true, spacing: 'None' }
                    ]
                },
                {
                    type: 'Column',
                    width: 'stretch',
                    items: [
                        { type: 'TextBlock', text: '**Policies**', size: 'Small' },
                        { type: 'TextBlock', text: '"company policy"', size: 'Small', isSubtle: true, spacing: 'None' },
                        { type: 'TextBlock', text: '**HR**', size: 'Small', spacing: 'Medium' },
                        { type: 'TextBlock', text: '"benefits info"', size: 'Small', isSubtle: true, spacing: 'None' }
                    ]
                }
            ]
        }
    ],
    actions: [
        { type: 'Action.Submit', title: 'Help', data: { text: 'help' } }
    ]
};

module.exports = { welcomeCard };
