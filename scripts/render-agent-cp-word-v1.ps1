# Native Word export of a checked personal CP master body. No service access,
# signature, seal, registry or private runtime credentials. Run only on the
# authorized Windows renderer with installed licensed Office and Arial Narrow.
param([Parameter(Mandatory=$true)][string]$MasterPath,
      [Parameter(Mandatory=$true)][ValidatePattern('^[a-f0-9]{64}$')][string]$MasterSha256,
      [Parameter(Mandatory=$true)][string]$BodyGzipBase64,
      [Parameter(Mandatory=$true)][ValidatePattern('^[a-f0-9]{64}$')][string]$BodySha256,
      [Parameter(Mandatory=$true)][string]$NewOutputDirectory)
$ErrorActionPreference='Stop'
$absolute=(Resolve-Path -LiteralPath $MasterPath).Path
if((Get-FileHash -LiteralPath $absolute -Algorithm SHA256).Hash.ToLowerInvariant() -ne $MasterSha256){throw 'CP_MASTER_HASH'}
if(Test-Path -LiteralPath $NewOutputDirectory){throw 'CP_OUTPUT_DIRECTORY_EXISTS'}
if(-not (Test-Path -LiteralPath 'C:\Windows\Fonts\ARIALN.TTF') -or -not (Test-Path -LiteralPath 'C:\Windows\Fonts\ARIALNB.TTF')){throw 'CP_CANONICAL_FONT_MISSING'}
New-Item -ItemType Directory -Path $NewOutputDirectory | Out-Null
$root=(Resolve-Path -LiteralPath $NewOutputDirectory).Path
$docx=Join-Path $root 'offer.docx';$pdf=Join-Path $root 'offer.pdf'
$bytes=[Convert]::FromBase64String($BodyGzipBase64);$src=New-Object IO.MemoryStream(,$bytes)
$gz=New-Object IO.Compression.GZipStream($src,[IO.Compression.CompressionMode]::Decompress)
$mem=New-Object IO.MemoryStream
try{$gz.CopyTo($mem);$raw=$mem.ToArray()}finally{$gz.Dispose();$mem.Dispose()}
$sha=[Security.Cryptography.SHA256]::Create()
if(([BitConverter]::ToString($sha.ComputeHash($raw)).Replace('-','').ToLowerInvariant()) -ne $BodySha256){throw 'CP_BODY_HASH'}
Copy-Item -LiteralPath $absolute -Destination $docx
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z=[IO.Compression.ZipFile]::Open($docx,[IO.Compression.ZipArchiveMode]::Update)
try{$entry=$z.GetEntry('word/document.xml');$entry.Delete();$new=$z.CreateEntry('word/document.xml');$stream=$new.Open();try{$stream.Write($raw,0,$raw.Length)}finally{$stream.Close()}}finally{$z.Dispose()}
$word=New-Object -ComObject Word.Application
try{$word.Visible=$false;$word.DisplayAlerts=0;$word.AutomationSecurity=3
$d=$word.Documents.Open($docx,$false,$true,$false)
try{$d.ExportAsFixedFormat($pdf,17);$pages=$d.ComputeStatistics(2);if($pages -ne 1){throw 'CP_NATIVE_ONE_PAGE_REQUIRED'}}finally{$d.Close(0)}}finally{$word.Quit()}
[ordered]@{renderer='NATIVE_WORD';pageCount=$pages;masterSha256=$MasterSha256;bodySha256=$BodySha256;pdfBytes=(Get-Item -LiteralPath $pdf).Length;pdfSha256=(Get-FileHash -LiteralPath $pdf -Algorithm SHA256).Hash.ToLowerInvariant();docxSha256=(Get-FileHash -LiteralPath $docx -Algorithm SHA256).Hash.ToLowerInvariant()} | ConvertTo-Json -Compress
