$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
foreach ($step in @('install', 'test', 'setup', 'integration', 'listings')) {
    if ($step -eq 'install') { npm.cmd install }
    else { npm.cmd run $step }
    if ($LASTEXITCODE -ne 0) { throw "npm $step failed" }
}
