# AMA Bot - AI Assistant

Bot Framework v4 conversational assistant for the AMA intranet.

## Features

| Intent | Example | What it does |
|--------|---------|-------------|
| Help | "help", "menu" | Shows capability card |
| FindEmployee | "find John Smith" | Searches employee directory via Graph |
| SubmitITTicket | "submit IT ticket" | Guided ticket submission flow |
| FindPolicy | "company policy" | Finds and links to policy documents |
| Onboarding | "new hire checklist" | Shows onboarding steps |
| HRInfo | "benefits", "PTO" | HR info cards |
| *(anything else)* | "how do I reset MFA?" | Claude AI conversational response |

## Architecture

- **Bot Framework v4** — Node.js with restify
- **Azure CLU** — Intent recognition (with keyword fallback)
- **Claude AI (Haiku)** — General conversation + SharePoint context
- **Microsoft Graph** — Employee directory, knowledge base from SharePoint lists
- **Adaptive Cards** — Rich responses in Teams / WebChat

## Setup

### 1. Azure AD App Registration

Create a new app registration in the production tenant:
- Single tenant
- Client secret
- API permissions: `Sites.Read.All` (application)

### 2. Azure CLU

1. Create a Language resource in Azure
2. Open Language Studio
3. Import `deploy/ama-bot-clu-project.json`
4. Train and deploy to `production`

### 3. Deploy

```bash
az group create --name ama-bot-rg --location eastus

az deployment group create \
  --resource-group ama-bot-rg \
  --template-file deploy/azuredeploy.json \
  --parameters appId=<APP_ID> appSecret=<SECRET> tenantId=<TENANT_ID> ...
```

### 4. Local Development

```bash
cd C:\AMABot
npm install
# Fill in .env
npm run dev
```

Bot runs on `http://localhost:3978/api/messages`. Use Bot Framework Emulator to test.

## Project Structure

```
AMABot/
├── src/
│   ├── index.js              # Entry point, restify server
│   ├── bot.js                # AMABot ActivityHandler
│   ├── cards/                # Adaptive Card definitions
│   ├── dialogs/              # Waterfall dialogs per intent
│   ├── middleware/            # Logging middleware
│   ├── public/               # chat.html for iframe embedding
│   └── services/
│       ├── claudeService.js  # Claude AI + SharePoint context
│       ├── cluRecognizer.js  # Azure CLU intent recognition
│       └── graphService.js   # Microsoft Graph SP list access
├── deploy/
│   ├── azuredeploy.json              # ARM template
│   └── ama-bot-clu-project.json      # CLU utterances
├── teams-manifest/           # Teams app manifest
├── spfx-chat-bubble/         # SPFx extension for SharePoint chat widget
└── .env.example              # Environment template
```
