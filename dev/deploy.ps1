# Copia o plugin desta pasta para a pasta de plugins do Ulanzi Studio.
# Uso: powershell -ExecutionPolicy Bypass -File dev\deploy.ps1
# Feche/reinicie o Ulanzi Studio depois para carregar a versão nova.

$ErrorActionPreference = 'Stop'
$src  = Split-Path -Parent $PSScriptRoot
$dest = Join-Path $env:APPDATA 'Ulanzi\UlanziDeck\Plugins\com.ulanzi.medal.ulanziPlugin'

New-Item -ItemType Directory -Force $dest | Out-Null

# /E copia subpastas; não apaga nada no destino (log e node_modules de lá ficam).
robocopy $src $dest /E /XD .git node_modules /XF medal-plugin.log /NFL /NDL /NJH /NP
if ($LASTEXITCODE -ge 8) { throw "robocopy falhou (código $LASTEXITCODE)" }

if (-not (Test-Path (Join-Path $dest 'node_modules\ws'))) {
    Push-Location $dest
    try { npm install --omit=dev } finally { Pop-Location }
}

Write-Host "Plugin enviado para $dest"
