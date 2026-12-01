# Escenario B (DEMOSTRACIÓN): cambio de archivos en una carpeta vigilada (FIM en tiempo real).
# Crea, modifica y borra /etc/nginx/sara-demo.conf en el objetivo. Es un archivo propio de
# la demo: no toca los archivos del guion y no deja nada al terminar.
# Reglas esperadas: 554 (creado, nivel 5), 550 (modificado, nivel 7), 553 (borrado, nivel 7).
#
#   pwsh lab/demo/escenario-archivos.ps1 [-Objetivo srv-bd|srv-web] [-DryRun]
[CmdletBinding(PositionalBinding = $false)]
param(
    [string]$Objetivo = 'srv-bd',
    [switch]$DryRun,
    [Parameter(ValueFromRemainingArguments)]$Resto
)
. "$PSScriptRoot/_comun.ps1"
$DryRun = Resolve-DryRun $DryRun $Resto

$ARCHIVO = '/etc/nginx/sara-demo.conf'   # fijo
$PAUSA_S = 8                             # fija: para que el FIM vea cada cambio
$ip = Assert-ObjetivoLab -Servicio $Objetivo -Permitidos 'srv-bd', 'srv-web'
$pasos = @(
    @{ Que = 'crear (554)'; Script = "printf 'demo sintetica\n' > $ARCHIVO" },
    @{ Que = 'modificar (550)'; Script = "printf 'cambio de la demo\n' >> $ARCHIVO" },
    @{ Que = 'borrar (553)'; Script = "rm -f $ARCHIVO" }
)

Write-Output "ESCENARIO B: crear, modificar y borrar $ARCHIVO en $Objetivo ($ip)."
Write-Output "  Reglas esperadas: 554, 550 y 553. Dura unos $(2 * $PAUSA_S + 2) s."
if ($DryRun) {
    $pasos | ForEach-Object { Write-Output "[dry-run] $($_.Que): $($_.Script)" }
    return
}
Write-Output "INICIO $(Get-HoraUtc)"
try {
    for ($i = 0; $i -lt $pasos.Count; $i++) {
        if ($i -gt 0) { Start-Sleep -Seconds $PAUSA_S }
        Write-Output "  $($pasos[$i].Que) $(Get-HoraUtc)"
        Invoke-EnLab -Servicio $Objetivo -Script $pasos[$i].Script
    }
} finally {
    # Si se interrumpe a medias, el archivo de la demo no queda.
    Invoke-EnLab -Servicio $Objetivo -Script "rm -f $ARCHIVO"
}
Write-Output "FIN    $(Get-HoraUtc)"
