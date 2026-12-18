$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$packages = @(Get-ChildItem dist-store -Filter '*.appx')
if ($packages.Count -ne 1) { throw 'Expected exactly one AppX package' }
$archive = [System.IO.Compression.ZipFile]::OpenRead($packages[0].FullName)
try {
    $entry = $archive.GetEntry('AppxManifest.xml')
    if ($null -eq $entry) { throw 'Missing AppX manifest' }
    $reader = [System.IO.StreamReader]::new($entry.Open())
    try { [xml]$manifest = $reader.ReadToEnd() } finally { $reader.Dispose() }
    $identity = $manifest.Package.Identity
    $properties = $manifest.Package.Properties
    if ($identity.Name -cne $env:STORE_IDENTITY -or $identity.Publisher -cne $env:STORE_PUBLISHER -or $identity.ProcessorArchitecture -cne 'x64' -or $identity.Version -cne "$($env:STORE_VERSION).0") { throw 'Store identity, architecture or version mismatch' }
    if ($properties.PublisherDisplayName -cne $env:STORE_PUBLISHER_DISPLAY_NAME -or $properties.DisplayName -cne $env:STORE_DISPLAY_NAME) { throw 'Store display name mismatch' }
    $capNames = @($manifest.Package.Capabilities.ChildNodes | Where-Object { $_.NodeType -eq 'Element' } | ForEach-Object { $_.GetAttribute('Name') })
    if ($capNames.Count -ne 1 -or $capNames[0] -cne 'runFullTrust') { throw 'Unexpected AppX capabilities' }
    if ($null -ne $archive.GetEntry('AppxSignature.p7x')) { throw 'Expected unsigned package for Store signing' }
    foreach ($path in @('assets/StoreLogo.png', 'assets/Square150x150Logo.png', 'assets/Square44x44Logo.png', 'assets/Wide310x150Logo.png', 'app/Enclave.exe', 'app/resources/app.asar')) {
        if (-not ($archive.Entries | Where-Object { $_.FullName.Replace('\','/') -ceq $path })) { throw "Missing $path" }
    }
    Write-Output "Verified AppX version $($identity.Version), x64, identity, assets and capabilities"
} finally { $archive.Dispose() }
