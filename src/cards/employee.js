function employeeCard(emp) {
    const initials = `${(emp.firstName || '?')[0]}${(emp.lastName || '?')[0]}`;

    return {
        type: 'AdaptiveCard',
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
        version: '1.5',
        body: [
            {
                type: 'ColumnSet',
                columns: [
                    {
                        type: 'Column',
                        width: 'auto',
                        items: [
                            {
                                type: 'Container',
                                style: 'emphasis',
                                items: [
                                    { type: 'TextBlock', text: initials, weight: 'Bolder', size: 'Large', horizontalAlignment: 'Center' }
                                ],
                                minHeight: '48px'
                            }
                        ]
                    },
                    {
                        type: 'Column',
                        width: 'stretch',
                        items: [
                            { type: 'TextBlock', text: `${emp.firstName} ${emp.lastName}`, weight: 'Bolder', size: 'Medium' },
                            { type: 'TextBlock', text: emp.title || '-', color: 'Accent', size: 'Small', spacing: 'None' },
                            { type: 'TextBlock', text: `${emp.department || '-'} | ${emp.location || '-'}`, size: 'Small', isSubtle: true, spacing: 'None' }
                        ]
                    }
                ]
            },
            {
                type: 'FactSet',
                facts: [
                    { title: 'Email', value: emp.email || '-' },
                    { title: 'Phone', value: emp.phone || '-' },
                    { title: 'Location', value: emp.location || '-' }
                ]
            }
        ],
        actions: emp.email ? [
            {
                type: 'Action.OpenUrl',
                title: 'Send Email',
                url: `mailto:${emp.email}`
            },
            {
                type: 'Action.OpenUrl',
                title: 'Teams Chat',
                url: `https://teams.microsoft.com/l/chat/0/0?users=${emp.email}`
            }
        ] : []
    };
}

module.exports = { employeeCard };
