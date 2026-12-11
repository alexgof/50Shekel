$ErrorActionPreference = 'Stop'

$repoRoot = (Resolve-Path $PSScriptRoot).Path
$clientRoot = Join-Path $repoRoot 'src\Client'
$apiRoot = Join-Path $repoRoot 'src\Api'
$apiRootPrefix = $apiRoot.TrimEnd('\') + '\'
$browserOutput = Join-Path $clientRoot 'dist\client\browser'
$wwwRoot = Join-Path $apiRoot 'wwwroot'
$artifactRoot = Join-Path $repoRoot 'artifacts'
$publishRoot = Join-Path $artifactRoot 'publish'
$zipPath = Join-Path $artifactRoot '50shekel-azure.zip'

Push-Location $clientRoot
try {
    npm ci
    if ($LASTEXITCODE -ne 0) { throw "npm ci failed with exit code $LASTEXITCODE" }
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Angular build failed with exit code $LASTEXITCODE" }
}
finally {
    Pop-Location
}

if (-not (Test-Path (Join-Path $browserOutput 'index.html'))) {
    throw "Angular build output was not found at $browserOutput"
}

if (Test-Path $wwwRoot) {
    $resolvedWwwRoot = (Resolve-Path $wwwRoot).Path
    if (-not $resolvedWwwRoot.StartsWith($apiRootPrefix, [StringComparison]::OrdinalIgnoreCase)) {
        throw "Refusing to clear unexpected static output path: $resolvedWwwRoot"
    }
    Remove-Item -LiteralPath $resolvedWwwRoot -Recurse -Force
}
New-Item -ItemType Directory -Path $wwwRoot -Force | Out-Null
Copy-Item -Path (Join-Path $browserOutput '*') -Destination $wwwRoot -Recurse -Force
Set-Content -LiteralPath (Join-Path $wwwRoot 'config.js') -Value "window.fiftyShekelConfig = { apiBaseUrl: '/api' };" -Encoding utf8

if (Test-Path $publishRoot) {
    $resolvedPublishRoot = (Resolve-Path $publishRoot).Path
    $artifactRootPrefix = $artifactRoot.TrimEnd('\') + '\'
    if (-not $resolvedPublishRoot.StartsWith($artifactRootPrefix, [StringComparison]::OrdinalIgnoreCase)) {
        throw "Refusing to clear unexpected publish path: $resolvedPublishRoot"
    }
    Remove-Item -LiteralPath $resolvedPublishRoot -Recurse -Force
}
New-Item -ItemType Directory -Path $artifactRoot -Force | Out-Null
dotnet publish (Join-Path $apiRoot 'Api.csproj') --configuration Release --output $publishRoot
if ($LASTEXITCODE -ne 0) { throw ".NET publish failed with exit code $LASTEXITCODE" }

if (-not (Test-Path $publishRoot)) {
    throw "API publish output was not found at $publishRoot"
}
if (Test-Path $zipPath) {
    Remove-Item -LiteralPath $zipPath -Force
}
Compress-Archive -Path (Join-Path $publishRoot '*') -DestinationPath $zipPath -CompressionLevel Optimal
Write-Host "Azure deployment package created: $zipPath"
