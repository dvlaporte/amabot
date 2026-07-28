Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Import-Module Az.Accounts, Az.Resources -ErrorAction Stop

<#
.SYNOPSIS
    Enables the Direct Line channel on the AMA Bot Azure Bot Service
    and outputs the secret for use in the DIRECT_LINE_SECRET env var.

.NOTES
    Update $ResourceGroup and $BotServiceName for your deployment.
    The Direct Line secret goes into the bot's .env file as DIRECT_LINE_SECRET.
    The bot's /api/token endpoint exchanges it for short-lived tokens —
    the secret is never sent to the browser.
#>

$context = Get-AzContext
if (-not $context) {
    Connect-AzAccount -UseDeviceAuthentication
}

# === CONFIGURE THESE FOR YOUR DEPLOYMENT ===
$ResourceGroup  = "rg-ama-bot"
$BotServiceName = "ama-bot-service"

# =============================================================================
# Step 1: Enable Direct Line channel and get secret
# =============================================================================
Write-Host "`n=== Enabling Direct Line channel ===" -ForegroundColor Cyan

$subscriptionId = $context.Subscription.Id
$apiVersion = "2022-09-15"
$channelUrl = "/subscriptions/$subscriptionId/resourceGroups/$ResourceGroup/providers/Microsoft.BotService/botServices/$BotServiceName/channels/DirectLineChannel"

$existing = $null
try {
    $existing = Get-AzResource -ResourceId $channelUrl -ApiVersion $apiVersion -ErrorAction SilentlyContinue
} catch {}

if (-not $existing) {
    Write-Host "[INFO] Creating Direct Line channel..." -ForegroundColor Yellow
    $body = @{
        location = "global"
        properties = @{
            channelName = "DirectLineChannel"
            properties = @{
                sites = @(
                    @{
                        siteName = "Default Site"
                        isEnabled = $true
                        isV1Enabled = $false
                        isV3Enabled = $true
                    }
                )
            }
        }
    }
    New-AzResource -ResourceId $channelUrl -ApiVersion $apiVersion -Properties ($body.properties) -Location "global" -Force | Out-Null
    Write-Host "[OK] Direct Line channel created." -ForegroundColor Green
} else {
    Write-Host "[OK] Direct Line channel already exists." -ForegroundColor Green
}

Write-Host "[INFO] Retrieving Direct Line secret..." -ForegroundColor Gray
$listKeysPath = "/subscriptions/$subscriptionId/resourceGroups/$ResourceGroup/providers/Microsoft.BotService/botServices/$BotServiceName/channels/DirectLineChannel/listChannelWithKeys?api-version=$apiVersion"

$keysResponse = Invoke-AzRestMethod -Path $listKeysPath -Method POST
$keysData = $keysResponse.Content | ConvertFrom-Json
$secret = $keysData.properties.properties.sites[0].key

Write-Host "[OK] Direct Line Secret: $($secret.Substring(0, 8))..." -ForegroundColor Green
Write-Host ""
Write-Host "Add this to your .env file as DIRECT_LINE_SECRET:" -ForegroundColor Yellow
Write-Host $secret -ForegroundColor White
Write-Host ""
Write-Host "The bot's /api/token endpoint exchanges this secret for" -ForegroundColor Gray
Write-Host "short-lived tokens. The secret never reaches the browser." -ForegroundColor Gray
