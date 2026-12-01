# REINICIA la demostración: BORRA todos los casos de sara_demo, reinicia la numeración y la
# marca de ingesta (la ingesta vuelve a empezar «desde ahora»). Pide confirmación y solo
# puede actuar sobre sara_demo (se comprueba en la propia base antes de borrar).
#   pwsh lab/demo/reiniciar-demo.ps1 [-Confirmar sara_demo] [-DryRun]
[CmdletBinding(PositionalBinding = $false)]
param(
    [string]$Confirmar,
    [switch]$DryRun,
    [Parameter(ValueFromRemainingArguments)]$Resto
)
. "$PSScriptRoot/_comun.ps1"
. "$PSScriptRoot/_base_demo.ps1"
$DryRun = Resolve-DryRun $DryRun $Resto

Assert-PostgresDeSara
Write-Output 'Se BORRARÁN todos los casos y decisiones de la base sara_demo (solo esa).'
if ($DryRun) { Write-Output '[dry-run] No se cambió nada.'; return }
if (-not $PSBoundParameters.ContainsKey('Confirmar')) {
    $Confirmar = Read-Host 'Escribe sara_demo para confirmar'
}
if ($Confirmar -cne 'sara_demo') { throw 'Sin confirmación: no se borró nada.' }

Invoke-ComposeDemo @('stop', 'ingesta-demo')
# El borrado lo hace el backend: vuelve a comprobar el nombre de la base, en Python y SQL.
Invoke-ComposeDemo @('run', '--rm', '--no-deps', '-T', 'ingesta-demo',
    'python', '-m', 'sara.interfaces.reiniciar_demo', '--confirmar', 'sara_demo')
Invoke-ComposeDemo @('up', '-d', '--force-recreate', '--no-deps', 'ingesta-demo')
Write-Output 'Demo reiniciada. La ingesta vuelve a leer solo las alertas nuevas.'
