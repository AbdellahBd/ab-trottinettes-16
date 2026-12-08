# Build the Windows installer using Node.js 24 (64-bit), and the .NET Framework C# compiler.
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$node=(Get-Command node.exe -ErrorAction Stop).Source
if ((& $node -p "Number(process.versions.node.split('.')[0])") -lt 24){throw 'Node.js 24+ requis'}
$csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path $csc)){throw 'Le compilateur C# .NET Framework 64 bits est absent'}
& $node build.mjs; if($LASTEXITCODE -ne 0){throw 'Build JavaScript impossible'}
& $node verification.mjs; if($LASTEXITCODE -ne 0){throw 'Tests en echec'}
$out=Join-Path $PSScriptRoot 'build'; New-Item -ItemType Directory -Force $out | Out-Null
$stage=Join-Path $out ('payload-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
New-Item -ItemType Directory -Path (Join-Path $stage 'runtime') | Out-Null
Copy-Item $node (Join-Path $stage 'runtime\node.exe')
Copy-Item 'installer\Node-LICENCE.txt' (Join-Path $stage 'runtime\Node-LICENCE.txt')
foreach($n in @('local.mjs','pro.mjs','online.mjs','storage.mjs','access.mjs','package.json','dist','drizzle')){Copy-Item -LiteralPath $n -Destination $stage -Recurse}
$launcher=Join-Path $stage 'AB-Gestion.exe'
& $csc /nologo /target:winexe /platform:x64 /optimize+ "/out:$launcher" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll installer\Desktop.cs installer\Login.cs
if($LASTEXITCODE -ne 0){throw 'Compilation du lanceur impossible'}
$payload=Join-Path $out ('payload-'+[guid]::NewGuid().ToString('N')+'.zip')
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $payload
$exe=Join-Path $out 'AB-Trottinettes-16-Installer.exe'
& $csc /nologo /target:winexe /platform:x64 /optimize+ "/out:$exe" "/resource:$payload,Payload" /reference:System.Windows.Forms.dll /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll /reference:Microsoft.CSharp.dll installer\Setup.cs
if($LASTEXITCODE -ne 0){throw 'Compilation de l installateur impossible'}
Write-Output $exe
