#Requires -Modules PnP.PowerShell
<#
.SYNOPSIS
    Builds, packages, and deploys the AMA Chat Bubble SPFx extension to SharePoint Online.

.DESCRIPTION
    This script performs the following:
    1. Builds the SPFx solution in ship mode
    2. Packages the .sppkg file
    3. Uploads and deploys to the tenant app catalog
    4. Adds the Application Customizer to specified sites

.PARAMETER TenantUrl
    The SharePoint Online tenant admin URL (e.g., https://contoso-admin.sharepoint.com)

.PARAMETER BotAppUrl
    The AMA Bot Azure App Service URL (e.g., https://ama-bot.azurewebsites.net).
    The SPFx bubble fetches tokens from this URL's /api/token endpoint.

.PARAMETER SiteUrls
    Array of site URLs where the customizer should be activated.
    If omitted, the extension relies on tenant-wide deployment (skipFeatureDeployment: true).

.PARAMETER AppCatalogUrl
    The tenant app catalog site URL. Defaults to the tenant app catalog.

.EXAMPLE
    .\deploy-spfx.ps1 -TenantUrl "https://contoso-admin.sharepoint.com" `
                      -BotAppUrl "https://ama-bot.azurewebsites.net" `
                      -SiteUrls @("https://contoso.sharepoint.com/sites/hr", "https://contoso.sharepoint.com/sites/it")
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$TenantUrl,

    [Parameter(Mandatory = $true)]
    [string]$BotAppUrl,

    [Parameter(Mandatory = $false)]
    [string[]]$SiteUrls = @(),

    [Parameter(Mandatory = $false)]
    [string]$AppCatalogUrl = ""
)

$ErrorActionPreference = "Stop"

# -------------------------------------------------------------------
# Configuration
# -------------------------------------------------------------------
$SolutionName       = "ama-chat-bubble"
$PackagePath        = Join-Path $PSScriptRoot "..\sharepoint\solution\$SolutionName.sppkg"
$CustomizerTitle    = "AMAChatApplicationCustomizer"
$CustomizerId       = "a4b6c8d0-1e2f-3a4b-5c6d-7e8f9a0b1c2d"
$ProjectRoot        = Split-Path $PSScriptRoot -Parent

# -------------------------------------------------------------------
# Step 1: Build the solution
# -------------------------------------------------------------------
Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host " Step 1: Building SPFx Solution" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

Push-Location $ProjectRoot
try {
    Write-Host "Running gulp bundle --ship ..." -ForegroundColor Yellow
    & npx gulp bundle --ship
    if ($LASTEXITCODE -ne 0) { throw "gulp bundle --ship failed with exit code $LASTEXITCODE" }

    Write-Host "Running gulp package-solution --ship ..." -ForegroundColor Yellow
    & npx gulp package-solution --ship
    if ($LASTEXITCODE -ne 0) { throw "gulp package-solution --ship failed with exit code $LASTEXITCODE" }
}
finally {
    Pop-Location
}

if (-not (Test-Path $PackagePath)) {
    throw "Package not found at $PackagePath. Build may have failed."
}

Write-Host "`nPackage created: $PackagePath" -ForegroundColor Green

# -------------------------------------------------------------------
# Step 2: Connect to SharePoint Online
# -------------------------------------------------------------------
Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host " Step 2: Connecting to SharePoint" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

if ([string]::IsNullOrEmpty($AppCatalogUrl)) {
    Connect-PnPOnline -Url $TenantUrl -Interactive
    $AppCatalogUrl = Get-PnPTenantAppCatalogUrl
    Write-Host "App Catalog URL: $AppCatalogUrl" -ForegroundColor Green
}

Connect-PnPOnline -Url $AppCatalogUrl -Interactive

# -------------------------------------------------------------------
# Step 3: Upload and deploy the package
# -------------------------------------------------------------------
Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host " Step 3: Uploading & Deploying Package" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

$appInfo = Add-PnPApp -Path $PackagePath -Scope Tenant -Overwrite -Publish
Write-Host "App uploaded and published: $($appInfo.Title) (ID: $($appInfo.Id))" -ForegroundColor Green

Write-Host "Waiting for deployment to propagate..." -ForegroundColor Yellow
Start-Sleep -Seconds 5

# -------------------------------------------------------------------
# Step 4: Add customizer to specific sites (optional)
# -------------------------------------------------------------------
if ($SiteUrls.Count -gt 0) {
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host " Step 4: Adding Customizer to Sites" -ForegroundColor Cyan
    Write-Host "========================================`n" -ForegroundColor Cyan

    $clientSideComponentProperties = @{
        botAppUrl = $BotAppUrl
    } | ConvertTo-Json -Compress

    foreach ($siteUrl in $SiteUrls) {
        Write-Host "Processing: $siteUrl" -ForegroundColor Yellow

        try {
            Connect-PnPOnline -Url $siteUrl -Interactive

            $existingActions = Get-PnPCustomAction -Scope Site | Where-Object { $_.ClientSideComponentId -eq $CustomizerId }

            if ($existingActions) {
                Write-Host "  Customizer already exists on this site. Updating..." -ForegroundColor Yellow
                foreach ($action in $existingActions) {
                    $action | Remove-PnPCustomAction -Force
                }
            }

            Add-PnPCustomAction `
                -Name $CustomizerTitle `
                -Title $CustomizerTitle `
                -Description "AMA Bot Chat Bubble" `
                -Location "ClientSideExtension.ApplicationCustomizer" `
                -ClientSideComponentId $CustomizerId `
                -ClientSideComponentProperties $clientSideComponentProperties `
                -Scope Site

            Write-Host "  Customizer added successfully." -ForegroundColor Green
        }
        catch {
            Write-Warning "  Failed to add customizer to $siteUrl : $_"
        }
    }
}
else {
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host " Step 4: Tenant-Wide Deployment" -ForegroundColor Cyan
    Write-Host "========================================`n" -ForegroundColor Cyan

    Write-Host "skipFeatureDeployment is enabled." -ForegroundColor Yellow
    Write-Host "The customizer will be available tenant-wide." -ForegroundColor Yellow
    Write-Host ""
    Write-Host "To configure the bot URL for tenant-wide deployment," -ForegroundColor Yellow
    Write-Host "add a Tenant-Wide Extension entry in the tenant app catalog:" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "  1. Go to: $AppCatalogUrl/Lists/TenantWideExtensions" -ForegroundColor White
    Write-Host "  2. Add a new item with:" -ForegroundColor White
    Write-Host "     - Title: AMA Bot Chat" -ForegroundColor White
    Write-Host "     - Component Id: $CustomizerId" -ForegroundColor White
    Write-Host "     - Component Properties: {""botAppUrl"":""$BotAppUrl""}" -ForegroundColor White
    Write-Host "     - Location: ClientSideExtension.ApplicationCustomizer" -ForegroundColor White
    Write-Host ""
}

# -------------------------------------------------------------------
# Done
# -------------------------------------------------------------------
Write-Host "`n========================================" -ForegroundColor Green
Write-Host " Deployment Complete!" -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Green
Write-Host "Solution: $SolutionName" -ForegroundColor White
Write-Host "App Catalog: $AppCatalogUrl" -ForegroundColor White
if ($SiteUrls.Count -gt 0) {
    Write-Host "Sites configured: $($SiteUrls.Count)" -ForegroundColor White
}
Write-Host ""
