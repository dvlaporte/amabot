#!/usr/bin/env pwsh
# =============================================================================
# deploy-azure.ps1 — Deploy AMA Bot to Azure
# Requires: PowerShell 7+, Az module
# Usage:    pwsh ./deploy-azure.ps1
# =============================================================================

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ProjectRoot   = Split-Path -Parent $PSScriptRoot
if (-not $ProjectRoot) { $ProjectRoot = "C:\AMABot" }
$DeployDir     = Join-Path $ProjectRoot "deploy"
$EnvFile       = Join-Path $ProjectRoot ".env"
$ArmTemplate   = Join-Path $DeployDir   "azuredeploy.json"
$ResourceGroup = "rg-ama-bot"
$Location      = "westus"
$BotName       = "ama-bot"
$WebAppName    = "$BotName-app"

# -----------------------------------------------------------------------------
# Helper: Read .env file into a hashtable
# -----------------------------------------------------------------------------
function Read-EnvFile {
    param([string]$Path)
    $vars = @{}
    if (-not (Test-Path $Path)) {
        Write-Host "[ERROR] .env file not found at $Path" -ForegroundColor Red
        exit 1
    }
    foreach ($line in Get-Content $Path) {
        $trimmed = $line.Trim()
        if ($trimmed -eq "" -or $trimmed.StartsWith("#")) { continue }
        $parts = $trimmed -split "=", 2
        if ($parts.Count -eq 2) {
            $vars[$parts[0].Trim()] = $parts[1].Trim()
        }
    }
    return $vars
}

# =============================================================================
# Step 1: Check for Az PowerShell module
# =============================================================================
Write-Host "`n=== Step 1: Checking Az PowerShell module ===" -ForegroundColor Cyan

if (-not (Get-Module -ListAvailable -Name Az)) {
    Write-Host "[INFO] Az module not found. Installing..." -ForegroundColor Yellow
    Install-Module -Name Az -Scope CurrentUser -Repository PSGallery -Force -AllowClobber
    Write-Host "[OK] Az module installed." -ForegroundColor Green
} else {
    Write-Host "[OK] Az module is available." -ForegroundColor Green
}

Import-Module Az.Accounts, Az.Resources, Az.Websites -ErrorAction Stop

# =============================================================================
# Step 2: Connect to Azure (if not already connected)
# =============================================================================
Write-Host "`n=== Step 2: Connecting to Azure ===" -ForegroundColor Cyan

$context = Get-AzContext -ErrorAction SilentlyContinue
if (-not $context) {
    Write-Host "[INFO] No active Azure session. Launching device code login..." -ForegroundColor Yellow
    Connect-AzAccount -UseDeviceAuthentication
    $context = Get-AzContext
}
Write-Host "[OK] Connected as: $($context.Account.Id)" -ForegroundColor Green
Write-Host "     Subscription: $($context.Subscription.Name) ($($context.Subscription.Id))" -ForegroundColor Gray

# =============================================================================
# Step 3: Read .env values
# =============================================================================
Write-Host "`n=== Step 3: Reading .env configuration ===" -ForegroundColor Cyan

$env_vars = Read-EnvFile -Path $EnvFile

$AppId       = $env_vars["MICROSOFT_APP_ID"]
$AppSecret   = $env_vars["MICROSOFT_APP_PASSWORD"]
$TenantId    = $env_vars["MICROSOFT_APP_TENANT_ID"]
$CluEndpoint = if ($env_vars["CLU_ENDPOINT"]) { $env_vars["CLU_ENDPOINT"] } else { "" }
$CluApiKey   = if ($env_vars["CLU_API_KEY"])   { $env_vars["CLU_API_KEY"]   } else { "" }

$SpHrUrl = $env_vars["SP_HR_URL"]
$SpItUrl = $env_vars["SP_IT_URL"]

Write-Host "[OK] App ID:    $AppId" -ForegroundColor Green
Write-Host "[OK] Tenant ID: $TenantId" -ForegroundColor Green
Write-Host "[OK] CLU Endpoint: $(if ($CluEndpoint) { $CluEndpoint } else { '(not set yet)' })" -ForegroundColor Green

# =============================================================================
# Step 4: Create resource group
# =============================================================================
Write-Host "`n=== Step 4: Creating resource group '$ResourceGroup' in '$Location' ===" -ForegroundColor Cyan

$rg = Get-AzResourceGroup -Name $ResourceGroup -ErrorAction SilentlyContinue
if (-not $rg) {
    New-AzResourceGroup -Name $ResourceGroup -Location $Location | Out-Null
    Write-Host "[OK] Resource group '$ResourceGroup' created." -ForegroundColor Green
} else {
    Write-Host "[OK] Resource group '$ResourceGroup' already exists." -ForegroundColor Green
}

# =============================================================================
# Step 5: Deploy ARM template
# =============================================================================
Write-Host "`n=== Step 5: Deploying ARM template ===" -ForegroundColor Cyan
Write-Host "[INFO] Template: $ArmTemplate" -ForegroundColor Gray

$cluEndpointValue = if ($CluEndpoint) { $CluEndpoint } else { "https://placeholder.cognitiveservices.azure.com/" }
$cluApiKeyValue = if ($CluApiKey) { $CluApiKey } else { "placeholder" }

$paramsObj = @{
    "`$schema" = "https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#"
    contentVersion = "1.0.0.0"
    parameters = @{
        botName     = @{ value = $BotName }
        appId       = @{ value = $AppId }
        appSecret   = @{ value = $AppSecret }
        tenantId    = @{ value = $TenantId }
        cluEndpoint = @{ value = $cluEndpointValue }
        cluApiKey   = @{ value = $cluApiKeyValue }
    }
}
$paramsFile = Join-Path $env:TEMP "ama-arm-params.json"
$paramsObj | ConvertTo-Json -Depth 5 | Set-Content $paramsFile -Encoding UTF8

$deployment = New-AzResourceGroupDeployment `
    -Name "ama-bot-deploy-$(Get-Date -Format 'yyyyMMdd-HHmmss')" `
    -ResourceGroupName $ResourceGroup `
    -TemplateFile $ArmTemplate `
    -TemplateParameterFile $paramsFile `
    -Verbose

Remove-Item $paramsFile -Force -ErrorAction SilentlyContinue

Write-Host "[OK] ARM deployment completed: $($deployment.ProvisioningState)" -ForegroundColor Green

# =============================================================================
# Step 6: Add SharePoint URL app settings to the web app
# =============================================================================
Write-Host "`n=== Step 6: Adding SharePoint URL app settings ===" -ForegroundColor Cyan

$webApp = Get-AzWebApp -ResourceGroupName $ResourceGroup -Name $WebAppName
$appSettings = @{}

foreach ($setting in $webApp.SiteConfig.AppSettings) {
    $appSettings[$setting.Name] = $setting.Value
}

$appSettings["SP_HR_URL"] = $SpHrUrl
$appSettings["SP_IT_URL"] = $SpItUrl

# Add Direct Line secret if present in .env
if ($env_vars["DIRECT_LINE_SECRET"]) {
    $appSettings["DIRECT_LINE_SECRET"] = $env_vars["DIRECT_LINE_SECRET"]
}

# Add Azure OpenAI settings if present
if ($env_vars["AZURE_OPENAI_ENDPOINT"]) {
    $appSettings["AZURE_OPENAI_ENDPOINT"]   = $env_vars["AZURE_OPENAI_ENDPOINT"]
    $appSettings["AZURE_OPENAI_API_KEY"]    = $env_vars["AZURE_OPENAI_API_KEY"]
    $appSettings["AZURE_OPENAI_DEPLOYMENT"] = if ($env_vars["AZURE_OPENAI_DEPLOYMENT"]) { $env_vars["AZURE_OPENAI_DEPLOYMENT"] } else { "gpt-4o-mini" }
}

# Add Graph credentials if present
if ($env_vars["GRAPH_CLIENT_ID"]) {
    $appSettings["GRAPH_CLIENT_ID"]     = $env_vars["GRAPH_CLIENT_ID"]
    $appSettings["GRAPH_CLIENT_SECRET"] = $env_vars["GRAPH_CLIENT_SECRET"]
    $appSettings["GRAPH_TENANT_ID"]     = $env_vars["GRAPH_TENANT_ID"]
}

Set-AzWebApp -ResourceGroupName $ResourceGroup -Name $WebAppName -AppSettings $appSettings | Out-Null

Write-Host "[OK] App settings applied:" -ForegroundColor Green
Write-Host "     SP_HR_URL = $SpHrUrl" -ForegroundColor Gray
Write-Host "     SP_IT_URL = $SpItUrl" -ForegroundColor Gray

# =============================================================================
# Step 7: Zip deploy the bot code
# =============================================================================
Write-Host "`n=== Step 7: Building deployment package ===" -ForegroundColor Cyan

$zipPath = Join-Path $env:TEMP "ama-bot-deploy.zip"

if (Test-Path $zipPath) { Remove-Item $zipPath -Force }

$excludeDirs = @("node_modules", ".env", "deploy", "spfx-chat-bubble", "teams-manifest", ".git")

Write-Host "[INFO] Creating zip package (excluding: $($excludeDirs -join ', '))..." -ForegroundColor Gray

$filesToZip = Get-ChildItem -Path $ProjectRoot -Recurse -File | Where-Object {
    $relativePath = $_.FullName.Substring($ProjectRoot.Length + 1)
    $topFolder = ($relativePath -split "[\\/]")[0]
    $topFolder -notin $excludeDirs
}

Add-Type -AssemblyName System.IO.Compression.FileSystem

$zipArchive = [System.IO.Compression.ZipFile]::Open($zipPath, 'Create')
foreach ($file in $filesToZip) {
    $entryName = $file.FullName.Substring($ProjectRoot.Length + 1) -replace "\\", "/"
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
        $zipArchive, $file.FullName, $entryName, [System.IO.Compression.CompressionLevel]::Optimal
    ) | Out-Null
}
$zipArchive.Dispose()

$zipSizeMB = [math]::Round((Get-Item $zipPath).Length / 1MB, 2)
Write-Host "[OK] Package created: $zipPath ($zipSizeMB MB)" -ForegroundColor Green

Write-Host "[INFO] Deploying to Azure Web App '$WebAppName'..." -ForegroundColor Yellow

Publish-AzWebApp `
    -ResourceGroupName $ResourceGroup `
    -Name $WebAppName `
    -ArchivePath $zipPath `
    -Force | Out-Null

Write-Host "[OK] Zip deployment completed." -ForegroundColor Green

Remove-Item $zipPath -Force -ErrorAction SilentlyContinue

# =============================================================================
# Step 8: Output results
# =============================================================================
Write-Host "`n==============================================================================" -ForegroundColor Cyan
Write-Host " AMA Bot Deployment Complete" -ForegroundColor Green
Write-Host "==============================================================================" -ForegroundColor Cyan

$webAppUrl   = "https://$WebAppName.azurewebsites.net"
$botEndpoint = "$webAppUrl/api/messages"

Write-Host ""
Write-Host "  Resource Group : $ResourceGroup" -ForegroundColor White
Write-Host "  Web App URL    : $webAppUrl" -ForegroundColor White
Write-Host "  Bot Endpoint   : $botEndpoint" -ForegroundColor White
Write-Host "  Bot Service    : $BotName-service" -ForegroundColor White
Write-Host ""

if (-not $CluEndpoint) {
    Write-Host "  [NOTICE] CLU endpoint is not configured yet." -ForegroundColor Yellow
    Write-Host "  Run deploy-clu.ps1 to provision Azure AI Language and update settings." -ForegroundColor Yellow
    Write-Host ""
}

Write-Host "  Next steps:" -ForegroundColor Cyan
Write-Host "    1. Verify the web app is running:  curl $webAppUrl/health" -ForegroundColor Gray
Write-Host "    2. Deploy CLU (if not done):       pwsh ./deploy-clu.ps1" -ForegroundColor Gray
Write-Host "    3. Enable Direct Line:             pwsh ./setup-directline-and-spfx.ps1" -ForegroundColor Gray
Write-Host "    4. Upload Teams manifest via Teams Admin Center" -ForegroundColor Gray
Write-Host ""
