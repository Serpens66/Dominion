# Dominion XPACK Extractor

Extract files from the Steam edition of Dominion by Temple Gates Games. The tool supports KCPX version 7 and was tested with Dominion build 3315 (Steam build 17683350).

## Windows quick start

1. Extract the release ZIP. Keep `Unpack-Xpack.cmd` and `Unpack-Xpack.ps1` in the same folder.
2. In Steam, open Dominion's **Manage → Browse local files** to find `Dominion.xpack`.
3. Open a terminal in the tool folder and run the command below with your game's path. The second path is where the files will go. Choose a folder that does not exist yet.

```powershell
.\Unpack-Xpack.cmd "C:\Games\Dominion\Dominion.xpack" ".\Dominion-files"
```

The launcher uses Windows PowerShell, which comes with Windows 10 and 11. If you omit the output path, it creates `Dominion-unpacked` in the current folder.

## List or select resources

```powershell
# List archive paths.
.\Unpack-Xpack.cmd "C:\Games\Dominion\Dominion.xpack" -List

# Export sound effects as playable .ogg files.
.\Unpack-Xpack.cmd "C:\Games\Dominion\Dominion.xpack" ".\Dominion-sounds" -Prefix res/sound/ -Ogg

# Export music as .ogg files.
.\Unpack-Xpack.cmd "C:\Games\Dominion\Dominion.xpack" ".\Dominion-music" -Prefix res/music/ -Ogg
```

`-Prefix` matches the beginning of an archive path and is case-sensitive. Combine it with `-List` to preview a selection.

The default extraction copies the raw resource bytes using the paths in the archive. Some resources use internal formats and have no filename extension. The last index entry wins when names repeat. For Windows compatibility, trailing spaces and periods in path components are removed. A name collision after that conversion stops the extraction before files are written.

`-Ogg` copies the embedded Vorbis stream out of each matching audio resource. Effect definitions that reference clips are available through the raw extraction. The extractor reads the original package and supports extraction only.

## Deutsch

ZIP entpacken und beide Skriptdateien im selben Ordner lassen. In Steam bei Dominion **Verwalten → Lokale Dateien durchsuchen** öffnen und den Pfad zur `Dominion.xpack` in den Befehlen oben einsetzen. Der Zielordner muss neu sein. Windows PowerShell genügt. Mit `-List` listest du die Ressourcen auf, mit `-Ogg` exportierst du abspielbare Audiodateien. [Weitere Details zu den Soundressourcen](../Documentation/Sound_Assets.md).
