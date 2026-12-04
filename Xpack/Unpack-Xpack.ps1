[CmdletBinding()]
param(
    [Parameter(Mandatory, Position = 0)]
    [string] $Package,
    [Parameter(Position = 1)]
    [string] $Output,
    [string] $Prefix,
    [switch] $List,
    [switch] $Ogg
)

$ErrorActionPreference = 'Stop'

try {
    $packagePath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Package)
    if (-not $Output) {
        $Output = [IO.Path]::GetFileNameWithoutExtension($packagePath) + '-unpacked'
    }
    $outputPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
    $stream = [IO.File]::OpenRead($packagePath)
    try {
        $reader = [IO.BinaryReader]::new($stream)
        $utf8 = [Text.UTF8Encoding]::new($false, $true)
        if ($stream.Length -lt 12 -or
            [Text.Encoding]::ASCII.GetString($reader.ReadBytes(4)) -cne 'KCPX' -or
            $reader.ReadUInt32() -ne 7) {
            throw 'Expected a KCPX version 7 package.'
        }
        $count = $reader.ReadUInt32()
        $indexEnd = 12L + 168L * $count
        if ($indexEnd -gt $stream.Length) {
            throw 'The package index is truncated.'
        }

        $entries = [Collections.Generic.Dictionary[string, object]]::new([StringComparer]::Ordinal)
        for ($i = 0; $i -lt $count; $i++) {
            $row = $reader.ReadBytes(168)
            $offset = [long][BitConverter]::ToUInt32($row, 12)
            $size = [long][BitConverter]::ToUInt32($row, 16)
            $nameEnd = [Array]::IndexOf($row, [byte]0, 40)
            if ($nameEnd -lt 0 -or $offset -lt $indexEnd -or $offset + $size -gt $stream.Length) {
                throw "Invalid package index entry $i."
            }
            $name = $utf8.GetString($row, 40, $nameEnd - 40)
            # Match the existing project readers: the last entry wins.
            $entries[$name] = @{ Offset = $offset; Size = $size }
        }

        $files = [Collections.Generic.Dictionary[string, object]]::new([StringComparer]::OrdinalIgnoreCase)
        foreach ($name in $entries.Keys) {
            if ($Prefix -and -not $name.StartsWith($Prefix, [StringComparison]::Ordinal)) {
                continue
            }
            $entry = $entries[$name]
            $relativePath = $name
            if ($Ogg) {
                if ($entry.Size -lt 131) {
                    continue
                }
                $stream.Position = $entry.Offset + 96
                $header = $reader.ReadBytes(35)
                if ([Text.Encoding]::ASCII.GetString($header, 0, 4) -cne 'OggS' -or
                    $header[28] -ne 1 -or [Text.Encoding]::ASCII.GetString($header, 29, 6) -cne 'vorbis') {
                    continue
                }
                $entry = @{ Offset = $entry.Offset + 96; Size = $entry.Size - 96 }
                $relativePath += '.ogg'
            }

            $parts = foreach ($part in $relativePath.Split('/')) {
                $normalized = $part.TrimEnd(' ', '.')
                if (-not $normalized -or $normalized -match '[<>:"\\|?*\x00-\x1f]' -or
                    $normalized -match '^(CON|PRN|AUX|NUL|COM[1-9\u00b9\u00b2\u00b3]|LPT[1-9\u00b9\u00b2\u00b3]) *(\.|$)') {
                    throw "Invalid output path in package: $relativePath"
                }
                $normalized
            }
            $relativePath = $parts -join '/'
            if ($files.ContainsKey($relativePath)) {
                throw "Conflicting output path in package: $relativePath"
            }
            $files.Add($relativePath, $entry)
        }

        if ($files.Count -eq 0) {
            throw 'No matching resources found.'
        }
        if ($List) {
            $files.Keys | Sort-Object
            return
        }

        foreach ($name in $files.Keys) {
            $parent = [IO.Path]::GetDirectoryName($name)
            while ($parent) {
                if ($files.ContainsKey($parent.Replace('\', '/'))) {
                    throw "Output path is both a file and a directory: $parent"
                }
                $parent = [IO.Path]::GetDirectoryName($parent)
            }
        }
        $null = New-Item -ItemType Directory -Path $outputPath
        $buffer = [byte[]]::new(1MB)
        foreach ($name in $files.Keys) {
            $target = [IO.Path]::Combine($outputPath, $name)
            $null = [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target))
            $entry = $files[$name]
            $stream.Position = $entry.Offset
            $remaining = $entry.Size
            $destination = [IO.File]::Open($target, [IO.FileMode]::CreateNew)
            try {
                while ($remaining -gt 0) {
                    $read = $stream.Read($buffer, 0, [int][Math]::Min($buffer.Length, $remaining))
                    if ($read -eq 0) {
                        throw "Unexpected end of package while reading $name."
                    }
                    $destination.Write($buffer, 0, $read)
                    $remaining -= $read
                }
            } finally {
                $destination.Dispose()
            }
        }
        Write-Output "Extracted $($files.Count) files to $outputPath"
    } finally {
        $stream.Dispose()
    }
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
