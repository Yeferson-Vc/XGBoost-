param(
  [Parameter(Mandatory = $true)][string]$Archivo,
  [string]$BaseUrl = 'http://localhost:3000',
  [string]$Usuario = 'admin'
)

$ruta = (Resolve-Path -LiteralPath $Archivo).Path
$extension = [IO.Path]::GetExtension($ruta).ToLowerInvariant()
if ($extension -notin '.csv', '.json') { throw 'El catálogo debe ser CSV o JSON.' }

$segura = Read-Host "Contraseña de $Usuario" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($segura)
try { $clave = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }

$sesion = [Microsoft.PowerShell.Commands.WebRequestSession]::new()
$login = @{ usuario = $Usuario; clave = $clave } | ConvertTo-Json -Compress
Invoke-RestMethod -Uri "$BaseUrl/api/auth/login" -Method Post -ContentType 'application/json' -Body $login -WebSession $sesion | Out-Null
$clave = $null

$contenido = Get-Content -Raw -LiteralPath $ruta
$body = @{
  archivo = [IO.Path]::GetFileName($ruta)
  formato = $extension.TrimStart('.')
  contenido = $contenido
} | ConvertTo-Json -Compress

$resultado = Invoke-RestMethod -Uri "$BaseUrl/api/admin/umbrales/importar" -Method Post -ContentType 'application/json' -Body $body -WebSession $sesion
$resultado | ConvertTo-Json -Depth 8
