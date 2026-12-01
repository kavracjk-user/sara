# Escenario VARIADO (DEMOSTRACIÓN): una alerta de cada tipo, cada una en un activo distinto,
# para ver sugerencias de prioridad diferentes. SARA decide la sugerencia: este script no
# la fija.
#   a) un único fallo de SSH en pc-lab-01 (activo «Baja»)         -> regla 5760
#   b) cambio de fecha de un archivo vigilado en pc-analista (Media) -> regla 550
#   c) alerta de red en pc-nuevo (agente 099, fuera del catálogo)  -> regla 86601
#   d) la inundación web contra srv-web (escenario-web.ps1)        -> regla 100101
# Para que no se «corroboren» entre sí, cada una va en un activo distinto y con una IP de
# origen distinta. Aun así, SARA cuenta como relacionada cualquier alerta del mismo activo
# o IP dentro de la ventana (±2 min en la demo): si repites antes, pueden subir un nivel.
# a) y c) son líneas SINTÉTICAS en el registro (no hay conexiones). Las IP de origen son de
# documentación (RFC 5737). b) hace «touch»: el contenido del archivo no cambia.
#
#   pwsh lab/demo/escenario-variado.ps1 [-SinWeb] [-Paso a|b|c] [-DryRun]
# -Paso lanza una sola de las tres primeras (lo usa demo-completa.ps1).
[CmdletBinding(PositionalBinding = $false)]
param(
    [switch]$SinWeb,
    [ValidateSet('a', 'b', 'c')][string]$Paso,
    [switch]$DryRun,
    [Parameter(ValueFromRemainingArguments)]$Resto
)
. "$PSScriptRoot/_comun.ps1"
$DryRun = Resolve-DryRun $DryRun $Resto

$PAUSA_S = 3                                   # fija
$ARCHIVO = '/etc/nginx/nginx.conf'             # vigilado en todos los agentes
$IP_SSH = '192.0.2.101'                        # documentación: no enrutable
$IP_RED = '192.0.2.103'
# d) sale de un contenedor que NINGÚN otro escenario usa como IP de origen: con pc-lab-01,
# las alertas SSH de otros activos contaban como relacionadas por compartir la IP.
$ORIGEN_WEB = 'pc-analista'

if ($Paso) { $SinWeb = $true }
$ipA = Assert-ObjetivoLab -Servicio 'pc-lab-01' -Permitidos 'pc-lab-01'
$ipB = Assert-ObjetivoLab -Servicio 'pc-analista' -Permitidos 'pc-analista'
$ipC = Assert-ObjetivoLab -Servicio 'pc-nuevo' -Permitidos 'pc-nuevo'
if (-not $SinWeb) { Assert-ObjetivoLab -Servicio 'srv-web' -Permitidos 'srv-web' | Out-Null }

$ahora = (Get-Date).ToUniversalTime()
$cultura = [Globalization.CultureInfo]::InvariantCulture
$fecha = '{0} {1,2} {2}' -f $ahora.ToString('MMM', $cultura), $ahora.Day, $ahora.ToString('HH:mm:ss', $cultura)
$lineaSsh = "$fecha pc-lab-01 sshd[4200]: Failed password for ana.lab from $IP_SSH port 50300 ssh2"
$lineaRed = [ordered]@{
    timestamp = $ahora.ToString("yyyy-MM-dd'T'HH:mm:ss.000000'+0000'", $cultura); event_type = 'alert'
    src_ip = $IP_RED; src_port = 40100; dest_ip = $ipC; dest_port = 8080; proto = 'TCP'
    alert = [ordered]@{ action = 'allowed'; gid = 1; signature_id = 9000001; rev = 1
        signature = 'SARA DEMO conexion de prueba sintetica'; category = 'Misc activity'; severity = 3 }
} | ConvertTo-Json -Compress -Depth 4

$pasos = @(
    @{ Que = "a) 1 fallo de SSH en pc-lab-01 ($ipA), origen $IP_SSH  [5760]"
       Servicio = 'pc-lab-01'; Script = 'cat >> /var/log/lab/auth.log'; Entrada = "$lineaSsh`n" },
    @{ Que = "b) touch de $ARCHIVO en pc-analista ($ipB)            [550]"
       Servicio = 'pc-analista'; Script = "test -f $ARCHIVO && touch $ARCHIVO"; Entrada = $null },
    @{ Que = "c) 1 alerta de red en pc-nuevo ($ipC), origen $IP_RED   [86601]"
       Servicio = 'pc-nuevo'; Script = 'cat >> /var/log/lab/eve.json'; Entrada = "$lineaRed`n" }
)

if ($Paso) {
    $pasos = @($pasos | Where-Object { $_.Que.StartsWith("$Paso)") })
    $PAUSA_S = 0
}

$duracion = 3 * $PAUSA_S + $(if ($SinWeb) { 0 } else { 16 })
if ($Paso) { Write-Output "ESCENARIO VARIADO, solo el paso $Paso." }
else { Write-Output "ESCENARIO VARIADO: 3 alertas sueltas$(if (-not $SinWeb) { ' y la inundación web' }). Dura unos $duracion s." }
Write-Output "  Reglas esperadas: $(if ($Paso) { @{a='5760';b='550';c='86601'}[$Paso] } else { '5760, 550, 86601' })$(if (-not $SinWeb) { ' y 100101' }). La prioridad la sugiere SARA."
Write-Output "  Repetirlo dentro de la ventana de relacionadas puede subir prioridades."
if ($DryRun) {
    foreach ($p in $pasos) {
        Write-Output "[dry-run] $($p.Que)"
        Write-Output "    sh -c '$($p.Script)'$(if ($p.Entrada) { "  < $($p.Entrada.Trim())" })"
    }
    if (-not $SinWeb) { Write-Output "[dry-run] d) escenario-web.ps1:"; & "$PSScriptRoot/escenario-web.ps1" -Origen $ORIGEN_WEB -DryRun }
    return
}

Write-Output "INICIO $(Get-HoraUtc)"
foreach ($p in $pasos) {
    Write-Output "  $($p.Que) $(Get-HoraUtc)"
    if ($p.Entrada) { Invoke-EnLab -Servicio $p.Servicio -Script $p.Script -Entrada $p.Entrada }
    else { Invoke-EnLab -Servicio $p.Servicio -Script $p.Script }
    Start-Sleep -Seconds $PAUSA_S
}
if (-not $SinWeb) {
    Write-Output '  d) inundación web [100101]'
    & "$PSScriptRoot/escenario-web.ps1" -Origen $ORIGEN_WEB
}
Write-Output "FIN    $(Get-HoraUtc)"
