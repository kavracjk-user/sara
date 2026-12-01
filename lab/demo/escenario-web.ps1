# Escenario C (DEMOSTRACIÓN): muchas peticiones HTTP desde un contenedor del laboratorio
# contra el servidor web de srv-web. Es un bucle de curl con límites FIJOS:
#   - como máximo 10 peticiones por segundo (pausa de 0,1 s entre una y otra);
#   - duración de 5 a 30 s (15 por defecto) y como máximo 10 x segundos peticiones;
#   - parada automática dentro del contenedor con «timeout» (duración + 5 s).
# Objetivo único posible: http://10.10.0.11/ (srv-web), comprobado antes de empezar.
# Regla esperada: 100101 (nivel 10), a partir de 60 peticiones en 20 s desde la misma IP.
#
#   pwsh lab/demo/escenario-web.ps1 [-Origen pc-lab-01] [-Segundos 15] [-DryRun]
[CmdletBinding(PositionalBinding = $false)]
param(
    [string]$Origen = 'pc-lab-01',
    [ValidateRange(5, 30)][int]$Segundos = 15,
    [switch]$DryRun,
    [Parameter(ValueFromRemainingArguments)]$Resto
)
. "$PSScriptRoot/_comun.ps1"
$DryRun = Resolve-DryRun $DryRun $Resto

$POR_SEGUNDO = 10
$maximo = $POR_SEGUNDO * $Segundos
$ipObjetivo = Assert-ObjetivoLab -Servicio 'srv-web' -Permitidos 'srv-web'
$ipOrigen = Assert-ObjetivoLab -Servicio $Origen -Permitidos 'pc-lab-01', 'pc-analista', 'pc-nuevo'
$url = "http://$ipObjetivo/"

# Sin proxy, sin seguir redirecciones: la petición no puede salir del objetivo.
$curl = "curl -s -o /dev/null -m 2 --noproxy '*' --max-redirs 0 $url"
$bucle = "fin=`$((`$(date +%s) + $Segundos)); n=0; " +
         "while [ `$(date +%s) -lt `$fin ] && [ `$n -lt $maximo ]; do $curl || true; n=`$((n+1)); sleep 0.1; done; " +
         "echo `"  peticiones enviadas: `$n`""

Write-Output "ESCENARIO C: peticiones HTTP de $Origen ($ipOrigen) a $url"
Write-Output "  Como máximo $POR_SEGUNDO por segundo durante $Segundos s (tope $maximo). Se detiene solo."
Write-Output "  Regla esperada: 100101 (60 peticiones en 20 s desde la misma IP); una por minuto."
if ($DryRun) {
    Write-Output "[dry-run] En $(Get-NombreContenedor $Origen): timeout $($Segundos + 5) sh -c '$bucle'"
    return
}
Invoke-EnLab -Servicio $Origen -Script "curl -sf -o /dev/null -m 3 --noproxy '*' $url" |
    Out-Null   # falla aquí si el servidor web no responde (falta el servicio web-demo)
Write-Output "INICIO $(Get-HoraUtc)"
& docker exec (Get-NombreContenedor $Origen) timeout ($Segundos + 5) sh -c $bucle
if ($LASTEXITCODE -ne 0) { throw "El generador de peticiones terminó con código $LASTEXITCODE." }
Write-Output "FIN    $(Get-HoraUtc)"
