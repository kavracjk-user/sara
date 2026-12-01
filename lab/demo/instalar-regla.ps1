# Instala la regla de la demostración (lab/wazuh/reglas/local_rules.xml) en el manager del
# laboratorio y lo reinicia. Idempotente. Si la configuración no valida, no reinicia y
# restaura el archivo anterior.
#   pwsh lab/demo/instalar-regla.ps1 [-DryRun]
param([switch]$DryRun)
. "$PSScriptRoot/_comun.ps1"

$manager = Get-NombreContenedor 'wazuh.manager'
$origen = Join-Path $PSScriptRoot '../wazuh/reglas/local_rules.xml' | Resolve-Path
$destino = '/var/ossec/etc/rules/local_rules.xml'

if ((Get-EstadoContenedor $manager).Proyecto -cne 'sara-lab-wazuh') { throw "$manager no es el manager del laboratorio." }
Assert-SubredDelLaboratorio

$huellaLab = ((& docker exec $manager sha256sum $destino) -split ' ')[0]
$bytes = [Text.Encoding]::UTF8.GetBytes(([IO.File]::ReadAllText($origen) -replace "`r", ''))
$huellaRepo = -join ([Security.Cryptography.SHA256]::HashData($bytes) | ForEach-Object { $_.ToString('x2') })
if ($huellaLab -ceq $huellaRepo) {
    Write-Output "La regla ya está instalada y es igual a la del repositorio. Nada que hacer."
    return
}
Write-Output "Se copiará $origen a ${manager}:$destino y se reiniciarán los procesos del manager (~30 s sin detección)."
if ($DryRun) { Write-Output '[dry-run] No se cambió nada.'; return }

& docker exec $manager cp $destino /tmp/local_rules.anterior.xml
& docker cp "$origen" "${manager}:$destino"
if ($LASTEXITCODE -ne 0) { throw 'No se pudo copiar la regla.' }
& docker exec $manager sh -c "sed -i 's/\r$//' $destino && chown wazuh:wazuh $destino && chmod 660 $destino"
& docker exec $manager /var/ossec/bin/wazuh-analysisd -t
if ($LASTEXITCODE -ne 0) {
    & docker exec $manager sh -c "cp /tmp/local_rules.anterior.xml $destino"
    throw 'La configuración no valida: se restauró el archivo anterior y no se reinició.'
}
& docker exec $manager /var/ossec/bin/wazuh-control restart | Select-Object -Last 1
Write-Output 'Regla instalada. Los agentes tardan unos segundos en volver a «Active».'
