# Local Windows voice for each scene (System.Speech). Usage: pwsh artifacts/video/scripts/tts-windows.ps1 [voiceName]
param([string]$Voice = "Microsoft Zira Desktop")
Add-Type -AssemblyName System.Speech
$lines = node -e "import('./artifacts/video/scripts/vo-lines.mjs').then(m=>console.log(JSON.stringify(m.VO)))" | ConvertFrom-Json
$slug = ($Voice -replace '[^A-Za-z]', '')
$out = "artifacts/video/raw/vo-windows-$slug"
New-Item -ItemType Directory -Force $out | Out-Null
foreach ($p in $lines.PSObject.Properties) {
  $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $s.SelectVoice($Voice)
  $s.Rate = -1
  $fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(24000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
  $s.SetOutputToWaveFile((Resolve-Path $out).Path + "\" + $p.Name + ".wav", $fmt)
  $s.Speak($p.Value)
  $s.Dispose()
  Write-Output $p.Name
}
