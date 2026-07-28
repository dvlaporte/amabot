Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

<#
.SYNOPSIS
    Registers the AMA Bot chat bubble SPFx customizer on target SharePoint sites.

.DESCRIPTION
    Uses SharePoint REST API with app-only auth (client credentials) to register
    the Application Customizer custom action on each target site.
    The SPFx bubble only needs the bot's App Service URL — it fetches
    short-lived Direct Line tokens from the bot's /api/token endpoint.

.NOTES
    Fill in the variables below for your production tenant before running.
#>

# === CONFIGURE THESE FOR YOUR TENANT ===
$TenantId     = ""    # Azure AD tenant ID
$ClientId     = ""    # App registration client ID (with Sites.FullControl.All)
$ClientSecret = ""    # App registration client secret
$BotAppUrl    = ""    # e.g. https://ama-bot.azurewebsites.net

$ComponentId  = "a4b6c8d0-1e2f-3a4b-5c6d-7e8f9a0b1c2d"

$Sites = @(
    # Add your target site URLs here
    # "https://yourtenant.sharepoint.com/sites/site1",
    # "https://yourtenant.sharepoint.com/sites/site2"
)

if (-not $TenantId -or -not $ClientId -or -not $ClientSecret -or -not $BotAppUrl) {
    Write-Host "[ERROR] Fill in TenantId, ClientId, ClientSecret, and BotAppUrl before running." -ForegroundColor Red
    exit 1
}

if ($Sites.Count -eq 0) {
    Write-Host "[ERROR] Add at least one site URL to the `$Sites array." -ForegroundColor Red
    exit 1
}

# =============================================================================
# Step 1: Get access token via client credentials
# =============================================================================
Write-Host "=== Getting SharePoint app-only access token ===" -ForegroundColor Cyan

$tenantHost = ([Uri]$Sites[0]).Host
$resource = "https://$tenantHost"

$tokenBody = @{
    grant_type    = "client_credentials"
    client_id     = $ClientId
    client_secret = $ClientSecret
    resource      = $resource
}

$tokenResp = Invoke-RestMethod `
    -Uri "https://login.microsoftonline.com/$TenantId/oauth2/token" `
    -Method Post `
    -Body $tokenBody `
    -ContentType "application/x-www-form-urlencoded"

$accessToken = $tokenResp.access_token
if (-not $accessToken) {
    Write-Host "[ERROR] Failed to get access token." -ForegroundColor Red
    exit 1
}
Write-Host "[OK] Authenticated via app-only credentials" -ForegroundColor Green

$ClientProperties = "{`"botAppUrl`":`"$BotAppUrl`"}"

# =============================================================================
# Step 2: Register custom action on each site
# =============================================================================
foreach ($siteUrl in $Sites) {
    Write-Host "`nRegistering customizer on $siteUrl..." -ForegroundColor Cyan

    try {
        $digestResp = Invoke-WebRequest -Uri "$siteUrl/_api/contextinfo" -Headers @{
            "Authorization" = "Bearer $accessToken"
            "Accept"        = "application/json;odata=verbose"
        } -Method Post -UseBasicParsing
        $digest = ($digestResp.Content | ConvertFrom-Json).d.GetContextWebInformation.FormDigestValue

        $headers = @{
            "Authorization"    = "Bearer $accessToken"
            "Accept"           = "application/json;odata=verbose"
            "Content-Type"     = "application/json;odata=verbose"
            "X-RequestDigest"  = $digest
        }

        $caUrl = "$siteUrl/_api/site/usercustomactions"
        $getHeaders = @{
            "Authorization" = "Bearer $accessToken"
            "Accept"        = "application/json;odata=verbose"
        }
        $existingResp = Invoke-WebRequest -Uri $caUrl -Headers $getHeaders -Method Get -UseBasicParsing
        $existingData = $existingResp.Content | ConvertFrom-Json
        $existingActions = $existingData.d.results | Where-Object { $_.ClientSideComponentId -eq $ComponentId }

        foreach ($action in $existingActions) {
            Write-Host "  Removing existing registration..." -ForegroundColor Gray
            $deleteHeaders = @{
                "Authorization"   = "Bearer $accessToken"
                "Accept"          = "application/json;odata=verbose"
                "X-RequestDigest" = $digest
                "X-HTTP-Method"   = "DELETE"
                "If-Match"        = "*"
            }
            Invoke-WebRequest -Uri "$siteUrl/_api/site/usercustomactions('$($action.Id)')" -Headers $deleteHeaders -Method Post -UseBasicParsing | Out-Null
        }

        $addBody = @{
            "__metadata" = @{ "type" = "SP.UserCustomAction" }
            "Title"                        = "AMA Bot Chat Bubble"
            "Name"                         = "AMABotChatBubble"
            "Description"                  = "Floating AMA Bot chat bubble"
            "Location"                     = "ClientSideExtension.ApplicationCustomizer"
            "ClientSideComponentId"        = $ComponentId
            "ClientSideComponentProperties" = $ClientProperties
        } | ConvertTo-Json -Depth 5

        $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($addBody)
        Invoke-WebRequest -Uri $caUrl -Headers $headers -Method Post -Body $bodyBytes -UseBasicParsing | Out-Null
        Write-Host "[OK] Registered on $siteUrl" -ForegroundColor Green
    } catch {
        Write-Host "[ERROR] $siteUrl : $_" -ForegroundColor Red
    }
}

Write-Host "`n[DONE] AMA Bot chat bubble registered on all sites." -ForegroundColor Green
