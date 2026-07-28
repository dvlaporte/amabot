<#
.SYNOPSIS
    Creates the three SharePoint lists required by AMA Bot.

.DESCRIPTION
    Authenticates via Azure AD app-only (client credentials) and creates:
    1. "Employee Directory" on the HR site
    2. "Knowledge Base" on the IT site
    3. "Bot Authorized Users" on the HR site

    If a list already exists, it is skipped (not overwritten).

.PARAMETER TenantId
    Azure AD tenant ID.

.PARAMETER ClientId
    Azure AD app registration client ID (must have Sites.FullControl.All or Sites.Manage.All).

.PARAMETER ClientSecret
    Azure AD app registration client secret.

.PARAMETER HRSiteUrl
    Full URL of the HR SharePoint site (e.g., https://contoso.sharepoint.com/sites/hr).

.PARAMETER ITSiteUrl
    Full URL of the IT SharePoint site (e.g., https://contoso.sharepoint.com/sites/it).

.EXAMPLE
    .\provision-sharepoint-lists.ps1 `
        -TenantId "00000000-0000-0000-0000-000000000000" `
        -ClientId "11111111-1111-1111-1111-111111111111" `
        -ClientSecret "your-secret-here" `
        -HRSiteUrl "https://contoso.sharepoint.com/sites/hr" `
        -ITSiteUrl "https://contoso.sharepoint.com/sites/it"
#>

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)] [string]$TenantId,
    [Parameter(Mandatory = $true)] [string]$ClientId,
    [Parameter(Mandatory = $true)] [string]$ClientSecret,
    [Parameter(Mandatory = $true)] [string]$HRSiteUrl,
    [Parameter(Mandatory = $true)] [string]$ITSiteUrl
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

# ============================================================================
# Auth helper — get an access token for a given SharePoint host
# ============================================================================
function Get-SPAccessToken {
    param([string]$SiteUrl)

    $host_ = ([Uri]$SiteUrl).Host
    $resource = "https://$host_"

    $body = @{
        grant_type    = "client_credentials"
        client_id     = $ClientId
        client_secret = $ClientSecret
        resource      = $resource
    }

    $resp = Invoke-RestMethod `
        -Uri "https://login.microsoftonline.com/$TenantId/oauth2/token" `
        -Method Post `
        -Body $body `
        -ContentType "application/x-www-form-urlencoded"

    if (-not $resp.access_token) {
        throw "Failed to get access token for $resource"
    }
    return $resp.access_token
}

# ============================================================================
# REST helpers
# ============================================================================
function Get-RequestDigest {
    param([string]$SiteUrl, [string]$Token)

    $resp = Invoke-WebRequest -Uri "$SiteUrl/_api/contextinfo" -Method Post -Headers @{
        "Authorization" = "Bearer $Token"
        "Accept"        = "application/json;odata=verbose"
    } -UseBasicParsing

    return ($resp.Content | ConvertFrom-Json).d.GetContextWebInformation.FormDigestValue
}

function Test-ListExists {
    param([string]$SiteUrl, [string]$Token, [string]$ListTitle)

    $encoded = [Uri]::EscapeDataString($ListTitle)
    try {
        $null = Invoke-WebRequest `
            -Uri "$SiteUrl/_api/web/lists/getByTitle('$encoded')" `
            -Headers @{
                "Authorization" = "Bearer $Token"
                "Accept"        = "application/json;odata=verbose"
            } -Method Get -UseBasicParsing
        return $true
    } catch {
        return $false
    }
}

function New-SPList {
    param([string]$SiteUrl, [string]$Token, [string]$Digest, [string]$Title, [string]$Description)

    $body = @{
        "__metadata" = @{ "type" = "SP.List" }
        "Title"              = $Title
        "Description"        = $Description
        "BaseTemplate"       = 100
        "AllowContentTypes"  = $false
    } | ConvertTo-Json -Depth 3

    $headers = @{
        "Authorization"   = "Bearer $Token"
        "Accept"          = "application/json;odata=verbose"
        "Content-Type"    = "application/json;odata=verbose"
        "X-RequestDigest" = $Digest
    }

    $bytes = [System.Text.Encoding]::UTF8.GetBytes($body)
    Invoke-WebRequest -Uri "$SiteUrl/_api/web/lists" -Headers $headers -Method Post -Body $bytes -UseBasicParsing | Out-Null
}

function Add-SPField {
    param(
        [string]$SiteUrl,
        [string]$Token,
        [string]$Digest,
        [string]$ListTitle,
        [string]$FieldName,
        [int]$FieldType = 2,
        [bool]$Required = $false
    )

    $encoded = [Uri]::EscapeDataString($ListTitle)
    $body = @{
        "__metadata" = @{ "type" = "SP.Field" }
        "Title"         = $FieldName
        "FieldTypeKind" = $FieldType
        "Required"      = $Required
    } | ConvertTo-Json -Depth 3

    $headers = @{
        "Authorization"   = "Bearer $Token"
        "Accept"          = "application/json;odata=verbose"
        "Content-Type"    = "application/json;odata=verbose"
        "X-RequestDigest" = $Digest
    }

    $bytes = [System.Text.Encoding]::UTF8.GetBytes($body)
    Invoke-WebRequest `
        -Uri "$SiteUrl/_api/web/lists/getByTitle('$encoded')/fields" `
        -Headers $headers -Method Post -Body $bytes -UseBasicParsing | Out-Null
}

function Add-SPFieldToDefaultView {
    param(
        [string]$SiteUrl,
        [string]$Token,
        [string]$Digest,
        [string]$ListTitle,
        [string]$FieldName
    )

    $encodedList = [Uri]::EscapeDataString($ListTitle)
    $headers = @{
        "Authorization"   = "Bearer $Token"
        "Accept"          = "application/json;odata=verbose"
        "Content-Type"    = "application/json;odata=verbose"
        "X-RequestDigest" = $Digest
    }

    try {
        Invoke-WebRequest `
            -Uri "$SiteUrl/_api/web/lists/getByTitle('$encodedList')/DefaultView/ViewFields/addViewField('$FieldName')" `
            -Headers $headers -Method Post -UseBasicParsing | Out-Null
    } catch {
        # Field may already be in the view
    }
}

# ============================================================================
# Create a list with columns and add them to the default view
# ============================================================================
function Provision-List {
    param(
        [string]$SiteUrl,
        [string]$Token,
        [string]$ListTitle,
        [string]$Description,
        [array]$Columns
    )

    if (Test-ListExists -SiteUrl $SiteUrl -Token $Token -ListTitle $ListTitle) {
        Write-Host "  [SKIP] '$ListTitle' already exists on $SiteUrl" -ForegroundColor Yellow
        return
    }

    $digest = Get-RequestDigest -SiteUrl $SiteUrl -Token $Token

    Write-Host "  Creating list '$ListTitle'..." -ForegroundColor Gray
    New-SPList -SiteUrl $SiteUrl -Token $Token -Digest $Digest -Title $ListTitle -Description $Description

    foreach ($col in $Columns) {
        Write-Host "    Adding column: $($col.Name) ($($col.TypeName))" -ForegroundColor Gray
        Add-SPField -SiteUrl $SiteUrl -Token $Token -Digest $Digest `
            -ListTitle $ListTitle -FieldName $col.Name -FieldType $col.Type -Required $col.Required

        Add-SPFieldToDefaultView -SiteUrl $SiteUrl -Token $Token -Digest $Digest `
            -ListTitle $ListTitle -FieldName $col.Name
    }

    Write-Host "  [OK] '$ListTitle' created with $($Columns.Count) custom columns" -ForegroundColor Green
}

# ============================================================================
# Column definitions
# FieldTypeKind: 2 = Single Line Text, 3 = Multi-Line Text, 8 = Boolean
# ============================================================================

$EmployeeColumns = @(
    @{ Name = "FirstName";      Type = 2; TypeName = "Text";    Required = $true }
    @{ Name = "LastName";       Type = 2; TypeName = "Text";    Required = $true }
    @{ Name = "JobTitle";       Type = 2; TypeName = "Text";    Required = $false }
    @{ Name = "Department";     Type = 2; TypeName = "Text";    Required = $false }
    @{ Name = "Email";          Type = 2; TypeName = "Text";    Required = $true }
    @{ Name = "Phone";          Type = 2; TypeName = "Text";    Required = $false }
    @{ Name = "OfficeLocation"; Type = 2; TypeName = "Text";    Required = $false }
)

$KnowledgeBaseColumns = @(
    @{ Name = "Summary";  Type = 3; TypeName = "Note";  Required = $false }
    @{ Name = "Category"; Type = 2; TypeName = "Text";  Required = $false }
)

$AccessControlColumns = @(
    @{ Name = "Email";  Type = 2; TypeName = "Text";    Required = $true }
    @{ Name = "Role";   Type = 2; TypeName = "Text";    Required = $false }
    @{ Name = "Active"; Type = 8; TypeName = "Boolean"; Required = $false }
)

# ============================================================================
# Main
# ============================================================================
Write-Host "`n=== AMA Bot — SharePoint List Provisioning ===" -ForegroundColor Cyan
Write-Host ""

# Get tokens for each site host (may be the same if HR and IT are on the same tenant)
Write-Host "[Auth] Getting access token for HR site..." -ForegroundColor Gray
$hrToken = Get-SPAccessToken -SiteUrl $HRSiteUrl
Write-Host "[OK] Authenticated to HR site" -ForegroundColor Green

Write-Host "[Auth] Getting access token for IT site..." -ForegroundColor Gray
$itToken = Get-SPAccessToken -SiteUrl $ITSiteUrl
Write-Host "[OK] Authenticated to IT site" -ForegroundColor Green

Write-Host ""

# --- List 1: Employee Directory ---
Write-Host "[1/3] Employee Directory -> $HRSiteUrl" -ForegroundColor Cyan
Provision-List -SiteUrl $HRSiteUrl -Token $hrToken `
    -ListTitle "Employee Directory" `
    -Description "Employee directory for AMA Bot lookups" `
    -Columns $EmployeeColumns

Write-Host ""

# --- List 2: Knowledge Base ---
Write-Host "[2/3] Knowledge Base -> $ITSiteUrl" -ForegroundColor Cyan
Provision-List -SiteUrl $ITSiteUrl -Token $itToken `
    -ListTitle "Knowledge Base" `
    -Description "IT knowledge base articles for AMA Bot" `
    -Columns $KnowledgeBaseColumns

Write-Host ""

# --- List 3: Bot Authorized Users ---
Write-Host "[3/3] Bot Authorized Users -> $HRSiteUrl" -ForegroundColor Cyan
Provision-List -SiteUrl $HRSiteUrl -Token $hrToken `
    -ListTitle "Bot Authorized Users" `
    -Description "Access control list for AMA Bot" `
    -Columns $AccessControlColumns

Write-Host ""
Write-Host "=== Provisioning Complete ===" -ForegroundColor Green
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Cyan
Write-Host "  1. Add test data to Employee Directory and Knowledge Base" -ForegroundColor Gray
Write-Host "  2. Add authorized user emails to 'Bot Authorized Users' (set Active = Yes)" -ForegroundColor Gray
Write-Host "  3. Update .env with:" -ForegroundColor Gray
Write-Host "     SP_HR_URL=$HRSiteUrl" -ForegroundColor White
Write-Host "     SP_IT_URL=$ITSiteUrl" -ForegroundColor White
Write-Host ""
