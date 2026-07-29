$root = 'c:\Users\User\Downloads\Leviton-SPD-Selector'
$jsonPath = Join-Path $root 'modelos.json'
$imagesDir = Join-Path $root 'assets/images'
New-Item -ItemType Directory -Force -Path $imagesDir | Out-Null

$content = Get-Content -Path $jsonPath -Raw -Encoding utf8
$match = [regex]::Match($content, 'window\.LEVITON_MODELS\s*=\s*(\[[\s\S]*\])\s*;')
if (-not $match.Success) { throw 'No se pudo localizar la matriz de modelos en modelos.json' }

$items = $match.Groups[1].Value | ConvertFrom-Json

function Get-DriveId([string]$url) {
  if ([string]::IsNullOrWhiteSpace($url)) { return $null }
  try {
    $uri = [Uri]$url
    if ($uri.Host -eq 'drive.google.com' -or $uri.Host.EndsWith('drive.google.com')) {
      if ($uri.AbsolutePath -match '/file/d/([^/]+)') { return $matches[1] }
      $query = [System.Web.HttpUtility]::ParseQueryString($uri.Query)
      return $query['id']
    }
  } catch {}
  return $null
}

function Get-ViewUrl([string]$url) {
  $id = Get-DriveId $url
  if ($id) { return "https://drive.google.com/uc?export=view&id=$id" }
  return $url
}

function Get-SafeName([string]$value, [int]$id) {
  $slug = ([regex]::Replace($value.ToLowerInvariant(), '[^a-z0-9]+', '-')).Trim('-')
  if ([string]::IsNullOrWhiteSpace($slug)) { $slug = 'modelo' }
  return "$slug-$id"
}

foreach ($item in $items) {
  $img = [string]$item.imagen
  if ([string]::IsNullOrWhiteSpace($img)) { continue }
  if ($img.StartsWith('assets/images/')) { continue }

  $driveId = Get-DriveId $img
  if ($driveId) {
    $safeName = Get-SafeName ([string]$item.modelo) ([int]$item.id)
    $downloadUrl = "https://drive.google.com/uc?export=download&id=$driveId"
    $destPath = Join-Path $imagesDir "$safeName.jpg"
    try {
      Invoke-WebRequest -Uri $downloadUrl -OutFile $destPath -UseBasicParsing -ErrorAction Stop
      if (Test-Path $destPath) {
        $item.imagen = "assets/images/$([IO.Path]::GetFileName($destPath))"
      } else {
        $item.imagen = Get-ViewUrl $img
      }
    } catch {
      $item.imagen = Get-ViewUrl $img
    }
  } else {
    $item.imagen = $img
  }
}

$updated = "window.LEVITON_MODELS = " + ($items | ConvertTo-Json -Depth 100) + ';'
Set-Content -Path $jsonPath -Value $updated -Encoding utf8

Write-Host "Procesadas $($items.Count) entradas."
Write-Host "Archivos en $imagesDir"
Get-ChildItem -Path $imagesDir -File | Select-Object -ExpandProperty FullName
