#!/usr/bin/env pwsh
# =============================================================================
# deploy-clu.ps1 — Provision Azure AI Language (CLU) for AMA Bot
# Requires: PowerShell 7+, Az module
# Usage:    pwsh ./deploy-clu.ps1
# =============================================================================

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ProjectRoot   = Split-Path -Parent $PSScriptRoot
if (-not $ProjectRoot) { $ProjectRoot = "C:\AMABot" }
$DeployDir     = Join-Path $ProjectRoot "deploy"
$EnvFile       = Join-Path $ProjectRoot ".env"
$CluProjectFile = Join-Path $DeployDir "ama-bot-clu-project.json"
$ResourceGroup = "rg-ama-bot"
$Location      = "eastus"
$LanguageResourceName = "ama-bot-language"
$CluProjectName      = "ama-bot-clu"
$CluDeploymentName   = "production"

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

# -----------------------------------------------------------------------------
# Helper: Update a key in the .env file (preserves comments and order)
# -----------------------------------------------------------------------------
function Set-EnvValue {
    param(
        [string]$Path,
        [string]$Key,
        [string]$Value
    )
    $lines = Get-Content $Path
    $found = $false
    $updated = $lines | ForEach-Object {
        if ($_ -match "^$Key=") {
            $found = $true
            "$Key=$Value"
        } else {
            $_
        }
    }
    if (-not $found) {
        $updated += "$Key=$Value"
    }
    $updated | Set-Content $Path -Encoding UTF8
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

Import-Module Az -ErrorAction Stop

# =============================================================================
# Step 2: Connect to Azure (if not already connected)
# =============================================================================
Write-Host "`n=== Step 2: Connecting to Azure ===" -ForegroundColor Cyan

$context = Get-AzContext -ErrorAction SilentlyContinue
if (-not $context) {
    Write-Host "[INFO] No active Azure session. Launching interactive login..." -ForegroundColor Yellow
    Connect-AzAccount
    $context = Get-AzContext
}
Write-Host "[OK] Connected as: $($context.Account.Id)" -ForegroundColor Green

# =============================================================================
# Step 3: Ensure resource group exists
# =============================================================================
Write-Host "`n=== Step 3: Ensuring resource group '$ResourceGroup' exists ===" -ForegroundColor Cyan

$rg = Get-AzResourceGroup -Name $ResourceGroup -ErrorAction SilentlyContinue
if (-not $rg) {
    New-AzResourceGroup -Name $ResourceGroup -Location $Location | Out-Null
    Write-Host "[OK] Resource group '$ResourceGroup' created." -ForegroundColor Green
} else {
    Write-Host "[OK] Resource group '$ResourceGroup' already exists." -ForegroundColor Green
}

# =============================================================================
# Step 4: Create Azure AI Language resource (TextAnalytics)
# =============================================================================
Write-Host "`n=== Step 4: Creating Azure AI Language resource ===" -ForegroundColor Cyan

$existingResource = Get-AzCognitiveServicesAccount `
    -ResourceGroupName $ResourceGroup `
    -Name $LanguageResourceName `
    -ErrorAction SilentlyContinue

if (-not $existingResource) {
    Write-Host "[INFO] Creating Cognitive Services account '$LanguageResourceName' (kind: TextAnalytics)..." -ForegroundColor Yellow

    New-AzCognitiveServicesAccount `
        -ResourceGroupName $ResourceGroup `
        -Name $LanguageResourceName `
        -Type "TextAnalytics" `
        -SkuName "S" `
        -Location $Location `
        -CustomSubdomainName $LanguageResourceName | Out-Null

    Write-Host "[OK] Language resource created." -ForegroundColor Green
} else {
    Write-Host "[OK] Language resource '$LanguageResourceName' already exists." -ForegroundColor Green
}

# =============================================================================
# Step 5: Retrieve endpoint and key
# =============================================================================
Write-Host "`n=== Step 5: Retrieving endpoint and API key ===" -ForegroundColor Cyan

$account = Get-AzCognitiveServicesAccount `
    -ResourceGroupName $ResourceGroup `
    -Name $LanguageResourceName

$keys = Get-AzCognitiveServicesAccountKey `
    -ResourceGroupName $ResourceGroup `
    -Name $LanguageResourceName

$CluEndpoint = $account.Endpoint
$CluApiKey   = $keys.Key1

Write-Host "[OK] Endpoint: $CluEndpoint" -ForegroundColor Green
Write-Host "[OK] API Key:  $($CluApiKey.Substring(0, 8))..." -ForegroundColor Green

# =============================================================================
# Step 6: Import CLU project via REST API
# =============================================================================
Write-Host "`n=== Step 6: Importing CLU project from ama-bot-clu-project.json ===" -ForegroundColor Cyan

if (-not (Test-Path $CluProjectFile)) {
    Write-Host "[ERROR] CLU project file not found: $CluProjectFile" -ForegroundColor Red
    exit 1
}

$projectPayload = Get-Content $CluProjectFile -Raw

$importUri = "$($CluEndpoint)language/authoring/analyze-conversations/projects/$($CluProjectName)/:import?api-version=2023-04-01"

Write-Host "[INFO] Importing project '$CluProjectName'..." -ForegroundColor Gray

$importHeaders = @{
    "Ocp-Apim-Subscription-Key" = $CluApiKey
    "Content-Type"              = "application/json"
}

try {
    $importWebResponse = Invoke-WebRequest `
        -Uri $importUri `
        -Method Post `
        -Headers $importHeaders `
        -Body ([System.Text.Encoding]::UTF8.GetBytes($projectPayload)) `
        -UseBasicParsing
} catch {
    $errBody = $_.Exception.Response
    if ($errBody) {
        $reader = New-Object System.IO.StreamReader($errBody.GetResponseStream())
        $reader.BaseStream.Position = 0
        $errText = $reader.ReadToEnd()
        Write-Host "[ERROR] Import failed: $errText" -ForegroundColor Red
    } else {
        Write-Host "[ERROR] Import failed: $_" -ForegroundColor Red
    }
    exit 1
}

$operationUrl = $importWebResponse.Headers["operation-location"]
if ($operationUrl -is [array]) { $operationUrl = $operationUrl[0] }
if ($operationUrl) {
    Write-Host "[INFO] Waiting for import to complete..." -ForegroundColor Gray
    $pollHeaders = @{ "Ocp-Apim-Subscription-Key" = $CluApiKey }
    do {
        Start-Sleep -Seconds 3
        $opStatus = Invoke-RestMethod -Uri $operationUrl -Headers $pollHeaders
        Write-Host "       Status: $($opStatus.status)" -ForegroundColor Gray
    } while ($opStatus.status -notin @("succeeded", "failed", "cancelled"))

    if ($opStatus.status -ne "succeeded") {
        Write-Host "[ERROR] Import failed: $($opStatus | ConvertTo-Json -Depth 5)" -ForegroundColor Red
        exit 1
    }
}

Write-Host "[OK] CLU project imported successfully." -ForegroundColor Green

# =============================================================================
# Step 7: Train the model
# =============================================================================
Write-Host "`n=== Step 7: Training CLU model ===" -ForegroundColor Cyan

$trainUri = "$($CluEndpoint)language/authoring/analyze-conversations/projects/$($CluProjectName)/:train?api-version=2023-04-01"

$trainBody = @{
    modelLabel          = $CluDeploymentName
    trainingMode        = "standard"
    trainingConfigVersion = "latest"
    evaluationOptions   = @{
        kind            = "percentage"
        testingSplitPercentage = 20
        trainingSplitPercentage = 80
    }
} | ConvertTo-Json -Depth 5

Write-Host "[INFO] Starting training job..." -ForegroundColor Gray

$trainWebResponse = Invoke-WebRequest `
    -Uri $trainUri `
    -Method Post `
    -Headers $importHeaders `
    -Body ([System.Text.Encoding]::UTF8.GetBytes($trainBody)) `
    -UseBasicParsing

$trainOpUrl = $trainWebResponse.Headers["operation-location"]
if ($trainOpUrl -is [array]) { $trainOpUrl = $trainOpUrl[0] }
if ($trainOpUrl) {
    Write-Host "[INFO] Training in progress (this may take several minutes)..." -ForegroundColor Yellow
    $pollHeaders = @{ "Ocp-Apim-Subscription-Key" = $CluApiKey }
    do {
        Start-Sleep -Seconds 10
        $trainOpStatus = Invoke-RestMethod -Uri $trainOpUrl -Headers $pollHeaders
        $pct = if ($trainOpStatus.PSObject.Properties["percentComplete"]) { "$($trainOpStatus.percentComplete)%" } else { "..." }
        Write-Host "       Status: $($trainOpStatus.status)  Progress: $pct" -ForegroundColor Gray
    } while ($trainOpStatus.status -notin @("succeeded", "failed", "cancelled"))

    if ($trainOpStatus.status -ne "succeeded") {
        Write-Host "[ERROR] Training failed: $($trainOpStatus | ConvertTo-Json -Depth 5)" -ForegroundColor Red
        exit 1
    }
}

Write-Host "[OK] Model training completed." -ForegroundColor Green

# =============================================================================
# Step 8: Deploy the trained model
# =============================================================================
Write-Host "`n=== Step 8: Deploying trained model as '$CluDeploymentName' ===" -ForegroundColor Cyan

$deployUri = "$($CluEndpoint)language/authoring/analyze-conversations/projects/$($CluProjectName)/deployments/$($CluDeploymentName)?api-version=2023-04-01"

$deployBody = @{
    trainedModelLabel = $CluDeploymentName
} | ConvertTo-Json

Write-Host "[INFO] Creating deployment..." -ForegroundColor Gray

$deployWebResponse = Invoke-WebRequest `
    -Uri $deployUri `
    -Method Put `
    -Headers $importHeaders `
    -Body ([System.Text.Encoding]::UTF8.GetBytes($deployBody)) `
    -UseBasicParsing

$deployOpUrl = $deployWebResponse.Headers["operation-location"]
if ($deployOpUrl -is [array]) { $deployOpUrl = $deployOpUrl[0] }
if ($deployOpUrl) {
    Write-Host "[INFO] Deployment in progress..." -ForegroundColor Yellow
    $pollHeaders = @{ "Ocp-Apim-Subscription-Key" = $CluApiKey }
    do {
        Start-Sleep -Seconds 5
        $deployOpStatus = Invoke-RestMethod -Uri $deployOpUrl -Headers $pollHeaders
        Write-Host "       Status: $($deployOpStatus.status)" -ForegroundColor Gray
    } while ($deployOpStatus.status -notin @("succeeded", "failed", "cancelled"))

    if ($deployOpStatus.status -ne "succeeded") {
        Write-Host "[ERROR] Deployment failed: $($deployOpStatus | ConvertTo-Json -Depth 5)" -ForegroundColor Red
        exit 1
    }
}

Write-Host "[OK] Model deployed as '$CluDeploymentName'." -ForegroundColor Green

# =============================================================================
# Step 9: Update .env file with CLU values
# =============================================================================
Write-Host "`n=== Step 9: Updating .env file ===" -ForegroundColor Cyan

Set-EnvValue -Path $EnvFile -Key "CLU_ENDPOINT" -Value $CluEndpoint
Set-EnvValue -Path $EnvFile -Key "CLU_API_KEY"  -Value $CluApiKey

Write-Host "[OK] .env updated with CLU_ENDPOINT and CLU_API_KEY." -ForegroundColor Green

# =============================================================================
# Step 10: Update Azure Web App settings (if deployed)
# =============================================================================
Write-Host "`n=== Step 10: Updating Azure Web App settings ===" -ForegroundColor Cyan

$webAppName = "ama-bot-app"
$webApp = Get-AzWebApp -ResourceGroupName $ResourceGroup -Name $webAppName -ErrorAction SilentlyContinue

if ($webApp) {
    $appSettings = @{}
    foreach ($setting in $webApp.SiteConfig.AppSettings) {
        $appSettings[$setting.Name] = $setting.Value
    }
    $appSettings["CLU_ENDPOINT"] = $CluEndpoint
    $appSettings["CLU_API_KEY"]  = $CluApiKey

    Set-AzWebApp -ResourceGroupName $ResourceGroup -Name $webAppName -AppSettings $appSettings | Out-Null
    Write-Host "[OK] Web app '$webAppName' settings updated with CLU values." -ForegroundColor Green
} else {
    Write-Host "[WARN] Web app '$webAppName' not found. Run deploy-azure.ps1 first, then re-run this script." -ForegroundColor Yellow
}

# =============================================================================
# Summary
# =============================================================================
Write-Host "`n==============================================================================" -ForegroundColor Cyan
Write-Host " CLU Deployment Complete" -ForegroundColor Green
Write-Host "==============================================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Language Resource : $LanguageResourceName" -ForegroundColor White
Write-Host "  CLU Endpoint     : $CluEndpoint" -ForegroundColor White
Write-Host "  CLU Project      : $CluProjectName" -ForegroundColor White
Write-Host "  CLU Deployment   : $CluDeploymentName" -ForegroundColor White
Write-Host ""
Write-Host "  Next steps:" -ForegroundColor Cyan
Write-Host "    1. Re-deploy the bot if already deployed:   pwsh ./deploy-azure.ps1" -ForegroundColor Gray
Write-Host "    2. Test CLU via Language Studio:             https://language.cognitive.azure.com" -ForegroundColor Gray
Write-Host "    3. Verify bot recognizes intents in Teams" -ForegroundColor Gray
Write-Host "    4. Fine-tune utterances in Language Studio if accuracy is low" -ForegroundColor Gray
Write-Host ""
