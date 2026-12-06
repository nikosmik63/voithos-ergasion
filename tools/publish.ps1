$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
function Pause-Exit($m) { Write-Host ''; Write-Host $m -ForegroundColor Yellow; Read-Host 'Πάτα Enter για κλείσιμο'; exit }

Write-Host '=== Ανέβασμα του Βοηθού Εργασιών στο GitHub ===' -ForegroundColor Cyan
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host 'Δεν βρέθηκε το Git. Προσπαθώ να το εγκαταστήσω...'
  if (Get-Command winget -ErrorAction SilentlyContinue) { winget install --id Git.Git -e --source winget --accept-package-agreements --accept-source-agreements }
  Pause-Exit 'Αν η εγκατάσταση του Git ολοκληρώθηκε, κλείσε αυτό το παράθυρο και τρέξε ξανά το αρχείο. Αλλιώς κατέβασε το Git από https://git-scm.com/download/win'
}
$default = 'https://github.com/nikosmik63/voithos-ergasion.git'
$url = Read-Host "Διεύθυνση του αποθετηρίου (Enter για $default)"
if ([string]::IsNullOrWhiteSpace($url)) { $url = $default }

if (-not (Test-Path .git)) { git init -b main | Out-Null }
if (-not (git config user.name)) { git config user.name 'Nikos' }
if (-not (git config user.email)) { git config user.email 'noreply@users.noreply.github.com' }
git add -A
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) { git commit -m 'Βοηθός Εργασιών' | Out-Null }
git remote remove origin 2>$null
git remote add origin $url
git branch -M main
Write-Host 'Ανεβάζω τα αρχεία. Αν ανοίξει παράθυρο σύνδεσης στο GitHub, σύνδεσε τον λογαριασμό σου.' -ForegroundColor Cyan
git push -u origin main
if ($LASTEXITCODE -ne 0) { Pause-Exit 'Το ανέβασμα απέτυχε. Έλεγξε τη διεύθυνση του αποθετηρίου και ότι έχεις συνδεθεί στο GitHub.' }

$ver = (Get-Content package.json -Raw | ConvertFrom-Json).version
$tag = "v$ver"
git tag $tag 2>$null
git push origin $tag
Write-Host ''
Write-Host "Έτοιμο! Το GitHub φτιάχνει τώρα τον εγκαταστάτη (παίρνει περίπου 5-8 λεπτά)." -ForegroundColor Green
$base = $url -replace '\.git$',''
Start-Process "$base/actions"
Pause-Exit "Όταν ο κύκλος γίνει πράσινος ✓, το αρχείο θα βρίσκεται στο: $base/releases"
