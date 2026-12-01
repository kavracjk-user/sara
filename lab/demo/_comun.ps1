# SARA, DEMOSTRACIÓN: validación común. Todo script de lab/demo actúa SOLO sobre los
# contenedores del laboratorio (proyecto sara-lab-wazuh, red 10.10.0.0/24). Si algo no
# coincide exactamente, se detiene sin ejecutar nada.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false) } catch {}
$OutputEncoding = [Text.UTF8Encoding]::new($false)

$script:ProyectoLab = 'sara-lab-wazuh'
$script:RedLab = 'sara-lab-wazuh_default'
$script:SubredLab = '10.10.0.0/24'
# Servicio -> IP fija del laboratorio (lab/wazuh/docker-compose.yml, Anexo C).
$script:IpDelLab = @{
    'srv-web' = '10.10.0.11'; 'srv-bd' = '10.10.0.12'; 'pc-analista' = '10.10.0.13'
    'pc-lab-01' = '10.10.0.14'; 'pc-nuevo' = '10.10.0.99'
}

function Get-NombreContenedor([string]$Servicio) { "$script:ProyectoLab-$Servicio-1" }

function Invoke-DockerLectura([string[]]$Argumentos) {
    $salida = & docker @Argumentos 2>$null
    if ($LASTEXITCODE -ne 0) { throw "No se pudo consultar Docker (¿está levantado el laboratorio?)." }
    return ($salida -join "`n").Trim()
}

# Solo pide a «docker inspect» los campos necesarios: nunca el entorno (tiene claves).
function Get-EstadoContenedor([string]$Contenedor) {
    $formato = '{{index .Config.Labels "com.docker.compose.project"}}|{{.State.Running}}|{{range $k,$v := .NetworkSettings.Networks}}{{$k}}={{$v.IPAddress}};{{end}}'
    $partes = (Invoke-DockerLectura @('inspect', '--format', $formato, $Contenedor)) -split '\|'
    [pscustomobject]@{ Proyecto = $partes[0]; Activo = ($partes[1] -eq 'true'); Redes = @($partes[2] -split ';' | Where-Object { $_ }) }
}

function Assert-SubredDelLaboratorio {
    $subred = Invoke-DockerLectura @('network', 'inspect', '--format', '{{range .IPAM.Config}}{{.Subnet}}{{end}}', $script:RedLab)
    if ($subred -ne $script:SubredLab) {
        throw "La red $script:RedLab tiene la subred '$subred' y no $script:SubredLab. No se ejecuta nada."
    }
}

# Devuelve la IP del servicio solo si es, comprobadamente, un agente del laboratorio.
function Assert-ObjetivoLab {
    param([Parameter(Mandatory)][string]$Servicio, [Parameter(Mandatory)][string[]]$Permitidos)
    if ($Permitidos -cnotcontains $Servicio -or -not $script:IpDelLab.ContainsKey($Servicio)) {
        throw "'$Servicio' no es un objetivo permitido. Permitidos: $($Permitidos -join ', '). No se ejecuta nada."
    }
    $contenedor = Get-NombreContenedor $Servicio
    $estado = Get-EstadoContenedor $contenedor
    if ($estado.Proyecto -cne $script:ProyectoLab) { throw "$contenedor no pertenece al proyecto $script:ProyectoLab. No se ejecuta nada." }
    if (-not $estado.Activo) { throw "$contenedor no está en marcha." }
    $ip = $script:IpDelLab[$Servicio]
    if ($estado.Redes.Count -ne 1 -or $estado.Redes[0] -cne "$script:RedLab=$ip") {
        throw "$contenedor no está solo en $script:RedLab con la IP $ip. No se ejecuta nada."
    }
    Assert-SubredDelLaboratorio
    return $ip
}

# Ejecuta un script de shell dentro de un contenedor del laboratorio ya validado.
function Invoke-EnLab {
    param([Parameter(Mandatory)][string]$Servicio, [Parameter(Mandatory)][string]$Script, [string]$Entrada)
    $contenedor = Get-NombreContenedor $Servicio
    # Sin CR: dentro del contenedor es sh de Linux.
    $limpio = $Script -replace "`r", ''
    if ($PSBoundParameters.ContainsKey('Entrada')) {
        ($Entrada -replace "`r", '') | & docker exec -i $contenedor sh -c $limpio
    } else {
        & docker exec $contenedor sh -c $limpio
    }
    if ($LASTEXITCODE -ne 0) { throw "El comando falló dentro de $contenedor (código $LASTEXITCODE)." }
}

# Acepta -DryRun o --dry-run; cualquier otro argumento suelto es un error.
function Resolve-DryRun([bool]$Interruptor, $Resto) {
    foreach ($a in @($Resto | Where-Object { $_ })) {
        if ($a -cne '--dry-run') { throw "Argumento no reconocido: $a. No se ejecuta nada." }
        $Interruptor = $true
    }
    return $Interruptor
}

function Get-HoraUtc { (Get-Date).ToUniversalTime().ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'") }
