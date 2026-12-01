# SARA, DEMOSTRACIÓN: operaciones sobre PostgreSQL y Compose de la demo. Cargar después
# de _comun.ps1. psql corre DENTRO del contenedor, con sus propias variables: ningún
# script lee .env ni maneja claves. La única base de datos de trabajo posible es sara_demo.
$script:Raiz = (Resolve-Path "$PSScriptRoot/../..").Path
$script:ContenedorPg = 'sara-postgres-1'
# 127.0.0.1 y no «localhost»: PowerShell probaría antes IPv6 y el puerto solo está en IPv4.
$script:ApiDemo = 'http://127.0.0.1:8001'

function Invoke-PsqlDemo {
    param([Parameter(Mandatory)][ValidateSet('postgres', 'sara_demo')][string]$Base,
          [Parameter(Mandatory)][string]$Sql)
    $orden = 'psql -v ON_ERROR_STOP=1 -q -At -U "$POSTGRES_USER" -d ' + $Base
    $salida = ($Sql -replace "`r", '') | & docker exec -i $script:ContenedorPg sh -c $orden
    if ($LASTEXITCODE -ne 0) { throw "psql falló sobre la base $Base." }
    return $salida
}

function Assert-PostgresDeSara {
    if ((Get-EstadoContenedor $script:ContenedorPg).Proyecto -cne 'sara') {
        throw "$script:ContenedorPg no es el PostgreSQL del proyecto sara."
    }
}

# Crea sara_demo si no existe y la deja con el esquema al día y el catálogo sintético.
function Initialize-BaseDemo {
    $existe = Invoke-PsqlDemo -Base postgres -Sql "SELECT 1 FROM pg_database WHERE datname = 'sara_demo';"
    if (-not $existe) {
        Invoke-PsqlDemo -Base postgres -Sql 'CREATE DATABASE sara_demo;' | Out-Null
        Write-Output '  base sara_demo creada.'
    } else {
        Write-Output '  base sara_demo ya existe.'
    }
    $sql = Join-Path $script:Raiz 'backend/sql'
    $archivos = @(Join-Path $sql 'schema.sql') +
                @(Get-ChildItem (Join-Path $sql 'migraciones') -Filter *.sql | Sort-Object Name | ForEach-Object FullName) +
                @(Join-Path $sql 'seed_catalogo_anexo_c.sql')
    foreach ($archivo in $archivos) {
        # Los «ya existe, se omite» de PostgreSQL no se muestran.
        Invoke-PsqlDemo -Base sara_demo -Sql ("SET client_min_messages = warning;`n" + [IO.File]::ReadAllText($archivo)) | Out-Null
    }
    Write-Output "  esquema, migraciones y catálogo aplicados ($($archivos.Count) archivos)."
}

function Invoke-ComposeDemo([string[]]$Argumentos) {
    Push-Location $script:Raiz
    try {
        & docker compose --profile demo @Argumentos
        if ($LASTEXITCODE -ne 0) { throw "docker compose $($Argumentos -join ' ') falló." }
    } finally { Pop-Location }
}
