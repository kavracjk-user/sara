# Escenario A (DEMOSTRACIÓN): intentos de acceso SSH en serie y luego uno correcto.
#
# NO hay conexiones SSH reales (los contenedores del laboratorio no tienen sshd): igual que
# en la corrida real del guion, se escriben líneas con formato de sshd en
# /var/log/lab/auth.log del objetivo, con la IP de OTRO contenedor del laboratorio como
# origen. Wazuh las analiza como cualquier registro.
# Reglas esperadas: 5760 (nivel 5), 5763 (nivel 10) y 40112 (nivel 12).
#
#   pwsh lab/demo/escenario-ssh.ps1 [-Objetivo srv-bd|srv-web] [-Origen pc-lab-01] [-DryRun]
[CmdletBinding(PositionalBinding = $false)]
param(
    [string]$Objetivo = 'srv-bd',
    [string]$Origen = 'pc-lab-01',
    [switch]$DryRun,
    [Parameter(ValueFromRemainingArguments)]$Resto
)
. "$PSScriptRoot/_comun.ps1"
$DryRun = Resolve-DryRun $DryRun $Resto

$FALLOS = 10  # fijo: como el caso 02 de la corrida real
$ipObjetivo = Assert-ObjetivoLab -Servicio $Objetivo -Permitidos 'srv-bd', 'srv-web'
$ipOrigen = Assert-ObjetivoLab -Servicio $Origen -Permitidos 'pc-lab-01', 'pc-analista', 'pc-nuevo'

$ahora = (Get-Date).ToUniversalTime()
$cultura = [Globalization.CultureInfo]::InvariantCulture
$fecha = '{0} {1,2} {2}' -f $ahora.ToString('MMM', $cultura), $ahora.Day, $ahora.ToString('HH:mm:ss', $cultura)
$lineas = foreach ($i in 0..($FALLOS - 1)) {
    "$fecha $Objetivo sshd[4100]: Failed password for operador from $ipOrigen port $(50100 + $i) ssh2"
}
$lineas = @($lineas) + "$fecha $Objetivo sshd[4100]: Accepted password for operador from $ipOrigen port 50200 ssh2"

Write-Output "ESCENARIO A: $FALLOS fallos de SSH y 1 acceso correcto (líneas sintéticas, sin SSH real)."
Write-Output "  Objetivo: $Objetivo ($ipObjetivo). Origen declarado: $Origen ($ipOrigen)."
Write-Output "  Reglas esperadas: 5760, 5763 y 40112. Dura 1-2 s; la alerta tarda unos segundos más."
Write-Output "  Para repetirlo y que 5763 vuelva a salir, espera al menos 60 s."
if ($DryRun) {
    Write-Output "[dry-run] Se añadirían $($lineas.Count) líneas a /var/log/lab/auth.log de ${Objetivo}:"
    $lineas | ForEach-Object { Write-Output "    $_" }
    return
}
Write-Output "INICIO $(Get-HoraUtc)"
Invoke-EnLab -Servicio $Objetivo -Script 'cat >> /var/log/lab/auth.log' -Entrada (($lineas -join "`n") + "`n")
Write-Output "FIN    $(Get-HoraUtc)"
