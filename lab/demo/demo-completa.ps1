# DEMOSTRACIÓN completa: los escenarios uno tras otro, separados por MÁS que la ventana de
# relacionadas de la demo (±2 min), para que las alertas de un paso no se cuenten como
# relacionadas de otro:
#   a) un fallo de SSH en pc-lab-01        b) cambio de archivo en pc-analista
#   c) alerta de red en pc-nuevo           d) inundación web sobre srv-web
#   e) ataque SSH (fallos y un acceso correcto) sobre srv-bd
# Además cada uno va en un activo distinto y con una IP de origen distinta. Las alertas de
# UN MISMO ataque (e) sí se relacionan entre sí: eso es correlación, no se evita.
# No mide ni fija prioridades: las sugiere SARA. Usa los otros scripts, con sus mismas
# validaciones (solo el laboratorio) y límites de tasa y duración.
# Antes de empezar, deja al menos 3 minutos sin lanzar nada en el laboratorio.
#
#   pwsh lab/demo/demo-completa.ps1 [-Espera 150] [-DryRun]
[CmdletBinding(PositionalBinding = $false)]
param(
    # Segundos entre pasos. El mínimo supera la ventana de la demo.
    [ValidateRange(130, 600)][int]$Espera = 150,
    [switch]$DryRun,
    [Parameter(ValueFromRemainingArguments)]$Resto
)
. "$PSScriptRoot/_comun.ps1"
$DryRun = Resolve-DryRun $DryRun $Resto

$VENTANA_DEMO_S = 120   # SARA_VENTANA_RELACIONADAS=2m (docker-compose.yml)

# Se comprueban TODOS los objetivos antes de lanzar el primero.
foreach ($s in 'pc-lab-01', 'pc-analista', 'pc-nuevo', 'srv-web', 'srv-bd') {
    Assert-ObjetivoLab -Servicio $s -Permitidos $s | Out-Null
}

$pasos = @(
    @{ Nombre = 'a) un fallo de SSH en pc-lab-01'; Script = 'escenario-variado.ps1'; Args = @{ Paso = 'a' } },
    @{ Nombre = 'b) cambio de archivo en pc-analista'; Script = 'escenario-variado.ps1'; Args = @{ Paso = 'b' } },
    @{ Nombre = 'c) alerta de red en pc-nuevo'; Script = 'escenario-variado.ps1'; Args = @{ Paso = 'c' } },
    @{ Nombre = 'd) inundación web sobre srv-web'; Script = 'escenario-web.ps1'; Args = @{ Origen = 'pc-analista' } },
    @{ Nombre = 'e) ataque SSH sobre srv-bd'; Script = 'escenario-ssh.ps1'; Args = @{ Objetivo = 'srv-bd'; Origen = 'pc-lab-01' } }
)

function Wait-ConCuentaRegresiva([int]$Segundos, [string]$Siguiente) {
    $fin = [DateTime]::UtcNow.AddSeconds($Segundos)
    while (($quedan = [int][Math]::Ceiling(($fin - [DateTime]::UtcNow).TotalSeconds)) -gt 0) {
        Write-Host -NoNewline ("`r  Siguiente en {0}:{1:00}  ->  {2}   " -f [Math]::Floor($quedan / 60), ($quedan % 60), $Siguiente)
        Start-Sleep -Seconds 1
    }
    Write-Host ("`r  Siguiente en 0:00  ->  {0}   " -f $Siguiente)
}

$total = ($pasos.Count - 1) * $Espera + 45
Write-Output ("DEMOSTRACIÓN COMPLETA: {0} pasos con {1} s entre ellos (ventana de relacionadas: {2} s)." -f $pasos.Count, $Espera, $VENTANA_DEMO_S)
Write-Output ("  Dura unos {0} min. Ctrl+C la detiene; no deja procesos en marcha." -f [Math]::Round($total / 60))

for ($i = 0; $i -lt $pasos.Count; $i++) {
    $p = $pasos[$i]
    if ($i -gt 0) {
        if ($DryRun) { Write-Output "[dry-run] Espera de $Espera s (cuenta regresiva) antes de $($p.Nombre)" }
        else { Wait-ConCuentaRegresiva $Espera $p.Nombre }
    }
    Write-Output "=== PASO $($i + 1)/$($pasos.Count): $($p.Nombre)  $(Get-HoraUtc)"
    $argumentos = $p.Args.Clone()
    if ($DryRun) { $argumentos['DryRun'] = $true }
    & (Join-Path $PSScriptRoot $p.Script) @argumentos
}
Write-Output "DEMOSTRACIÓN COMPLETA TERMINADA $(Get-HoraUtc)"
