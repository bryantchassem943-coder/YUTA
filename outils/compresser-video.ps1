# Compresse une video pour qu'elle fasse moins de 95 Mo (limite Lifetime : 100 Mo)
# Utilisation :  .\compresser-video.ps1 "C:\chemin\film.mp4"
# Il faut ffmpeg installe :  winget install ffmpeg   (puis fermer et rouvrir PowerShell)
param([Parameter(Mandatory=$true)][string]$Entree)
$sortie = [IO.Path]::Combine([IO.Path]::GetDirectoryName($Entree), [IO.Path]::GetFileNameWithoutExtension($Entree) + "_lifetime.mp4")
$duree = [double](& ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 $Entree)
if ($duree -le 0) { Write-Host "Impossible de lire la duree"; exit 1 }
$totalKbps = [math]::Floor(95 * 8 * 1024 / $duree)     # budget total pour 95 Mo
$audio = 64
$video = [math]::Max(150, $totalKbps - $audio)
$hauteur = if ($video -ge 900) { 720 } elseif ($video -ge 450) { 540 } else { 480 }
Write-Host ("Duree {0:N0} min | video {1} kb/s | hauteur {2}p" -f ($duree/60), $video, $hauteur)
& ffmpeg -y -i $Entree -vf "scale=-2:$hauteur" -c:v libx264 -preset slow -b:v "${video}k" -maxrate "$([int]($video*1.3))k" -bufsize "$($video*2)k" -c:a aac -b:a "${audio}k" -ac 1 -movflags +faststart $sortie
$mo = [math]::Round((Get-Item $sortie).Length / 1MB, 1)
Write-Host "Termine : $sortie ($mo Mo)"
