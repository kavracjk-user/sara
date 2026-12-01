# Prepara y arranca la DEMOSTRACIÓN con el laboratorio ya levantado:
#   1. comprueba el laboratorio y PostgreSQL;  2. servidor web y regla de la demo;
#   3. base sara_demo (la crea si falta);  4. API de demo en 127.0.0.1:8001 e ingesta en
#   bucle desde ahora;  5. muestra los comandos de cada escenario y del frontend.
# No toca la base de evaluación ni la API de evaluación (puerto 8000). Idempotente.
#   pwsh lab/demo/ejecutar-demo.ps1 [-Cada 5] [-DryRun]
[CmdletBinding(PositionalBinding = $false)]
param(
    [ValidateRange(2, 60)][int]$Cada = 5,
    # Alertas que no se vuelven casos en la demo. '' = no omitir ninguna.
    [ValidatePattern('^(\d+(@\d{3}(\+\d{3})*)?(,\d+(@\d{3}(\+\d{3})*)?)*)?$')]
    [string]$Omitir = '5760@001+002',
    [switch]$DryRun,
    [Parameter(ValueFromRemainingArguments)]$Resto
)
. "$PSScriptRoot/_comun.ps1"
. "$PSScriptRoot/_base_demo.ps1"
$DryRun = Resolve-DryRun $DryRun $Resto
$env:SARA_DEMO_CADA = "$Cada"
# En PowerShell una variable vacía se borra: «ninguna» se pasa como una coma.
$env:SARA_DEMO_OMITIR_REGLAS = if ($Omitir) { $Omitir } else { ',' }

Write-Output '1/4 Comprobando el laboratorio y PostgreSQL'
foreach ($s in 'srv-web', 'srv-bd', 'pc-lab-01') { Assert-ObjetivoLab -Servicio $s -Permitidos $s | Out-Null }
foreach ($s in 'wazuh.manager', 'wazuh.indexer') {
    $e = Get-EstadoContenedor (Get-NombreContenedor $s)
    if ($e.Proyecto -cne 'sara-lab-wazuh' -or -not $e.Activo) { throw "$s no está en marcha." }
}
Assert-PostgresDeSara
if ($DryRun) {
    Write-Output '[dry-run] Laboratorio correcto. Se prepararía: web-demo, regla, sara_demo, api-demo (8001) e ingesta-demo.'
    return
}

Write-Output '2/4 Servidor web de la demo y regla'
$web = & docker ps --filter 'name=sara-lab-wazuh-web-demo-1' --filter 'status=running' --format '{{.Names}}'
if (-not $web) {
    Push-Location $script:Raiz
    try {
        & docker compose --env-file .env -f lab/wazuh/docker-compose.yml --profile demo up -d --no-deps srv-web web-demo
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo arrancar el servidor web de la demo.' }
    } finally { Pop-Location }
} else { Write-Output '  servidor web ya en marcha.' }
& "$PSScriptRoot/instalar-regla.ps1"

Write-Output '3/4 Base de la demo'
Initialize-BaseDemo

Write-Output "4/4 API de demo e ingesta en bucle (cada $Cada s, solo alertas nuevas)"
Invoke-ComposeDemo @('up', '-d', '--build', '--force-recreate', '--no-deps', 'api-demo', 'ingesta-demo')
$lista = $false
foreach ($intento in 1..60) {
    try { Invoke-WebRequest "$script:ApiDemo/openapi.json" -TimeoutSec 2 | Out-Null; $lista = $true; break }
    catch { Start-Sleep -Seconds 1 }
}
if (-not $lista) { throw "La API de demo no responde en $script:ApiDemo. Revisa: docker compose --profile demo logs api-demo" }

Write-Output @"

DEMOSTRACIÓN LISTA. API de demo: $script:ApiDemo (misma clave que API_KEY_SARA, salvo que
definas API_KEY_SARA_DEMO). La ingesta tarda unos segundos en quedar a la escucha.

Ver la ingesta (Ctrl+C solo cierra la vista):
    docker compose --profile demo logs -f ingesta-demo

Interfaz contra la API de demo (cierra antes cualquier otro servidor en el puerto 5173):
    `$env:VITE_API_URL="http://127.0.0.1:8001"; npm --prefix frontend run dev

Escenarios (uno a uno):
    pwsh lab/demo/escenario-ssh.ps1
    pwsh lab/demo/escenario-archivos.ps1
    pwsh lab/demo/escenario-web.ps1

Reiniciar la demo:   pwsh lab/demo/reiniciar-demo.ps1
Detenerla:           docker compose --profile demo stop api-demo ingesta-demo
"@
