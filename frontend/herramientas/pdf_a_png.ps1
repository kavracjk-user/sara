# Convierte cada página de un PDF en PNG con el lector de PDF de Windows (sin instalar nada).
# Uso (Windows PowerShell 5.1, desde la carpeta frontend):
#   powershell.exe -NoProfile -ExecutionPolicy Bypass -File herramientas\pdf_a_png.ps1
# Sin parámetros convierte todos los PDF de docs\diseno\capturas.
param(
    [string]$Carpeta = (Join-Path $PSScriptRoot "..\..\docs\diseno\capturas"),
    [int]$Ancho = 900
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$metodos = [System.WindowsRuntimeSystemExtensions].GetMethods()
$asTaskT = $metodos | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$asTaskA = $metodos | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
function Wait-Operacion($op, $tipo) { $t = $asTaskT.MakeGenericMethod($tipo).Invoke($null, @($op)); $t.Wait(); $t.Result }
function Wait-Accion($a) { $t = $asTaskA.Invoke($null, @($a)); $t.Wait() }

foreach ($pdf in Get-ChildItem -Path (Resolve-Path $Carpeta) -Filter *.pdf) {
    $archivo = Wait-Operacion ([Windows.Storage.StorageFile]::GetFileFromPathAsync($pdf.FullName)) ([Windows.Storage.StorageFile])
    $doc = Wait-Operacion ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($archivo)) ([Windows.Data.Pdf.PdfDocument])
    $base = Join-Path $pdf.DirectoryName $pdf.BaseName
    for ($i = 0; $i -lt $doc.PageCount; $i++) {
        $pagina = $doc.GetPage($i)
        $flujo = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
        $opciones = New-Object Windows.Data.Pdf.PdfPageRenderOptions
        $opciones.DestinationWidth = $Ancho
        Wait-Accion ($pagina.RenderToStreamAsync($flujo, $opciones))
        $lectura = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($flujo.GetInputStreamAt(0))
        $salida = [System.IO.File]::Create("$base-p$($i + 1).png")
        $lectura.CopyTo($salida)
        $salida.Close()
        $pagina.Dispose()
    }
    "$($pdf.Name): $($doc.PageCount) pagina(s)"
}
