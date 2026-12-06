$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
function Pause-Exit($m) { Write-Host ''; Write-Host $m -ForegroundColor Yellow; Read-Host 'Πάτα Enter για κλείσιμο'; exit }

$cur = (Get-Content package.json -Raw | ConvertFrom-Json).version
Write-Host "Τρέχουσα έκδοση: $cur" -ForegroundColor Cyan
$new = Read-Host 'Νέα έκδοση (π.χ. 1.0.1)'
if ($new -notmatch '^\d+\.\d+\.\d+$') { Pause-Exit 'Η έκδοση πρέπει να έχει μορφή 1.0.1' }
$txt = Get-Content package.json -Raw
$txt = [regex]::Replace($txt, '"version":\s*"[^"]+"', "`"version`": `"$new`"", 1)
[System.IO.File]::WriteAllText((Join-Path (Get-Location) 'package.json'), $txt, (New-Object System.Text.UTF8Encoding($false)))
git add -A
git commit -m "Έκδοση $new" | Out-Null
git push origin main
git tag "v$new"
git push origin "v$new"
$url = (git remote get-url origin) -replace '\.git$',''
Start-Process "$url/actions"
Pause-Exit "Στάλθηκε η έκδοση $new. Σε 5-8 λεπτά θα βρίσκεται στα Releases: $url/releases"
