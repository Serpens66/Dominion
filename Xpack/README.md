# Dominion XPACK Extractor

## So geht’s unter Windows

1. Das Release-ZIP herunterladen. Im Explorer mit der rechten Maustaste darauf klicken, **Alle extrahieren** wählen und den entpackten Ordner öffnen.
2. In Steam in der Bibliothek mit der rechten Maustaste auf **Dominion** klicken und **Verwalten → Lokale Dateien durchsuchen** wählen. Im geöffneten Spielordner **Strg+L** und dann **Strg+C** drücken. Damit kopierst du den Pfad zum Spielordner.
3. Im entpackten Download-Ordner auf **Unpack-Xpack.cmd** doppelklicken. Je nach Explorer-Einstellung heißt die Datei dort einfach **Unpack-Xpack**. Im schwarzen Fenster **Strg+V** und dann **Enter** drücken.
4. **1** für alle Dateien, **2** für Soundeffekte oder **3** für Musik eingeben und **Enter** drücken. Die Dateien landen im Download-Ordner neben dem Startskript in `Dominion-Files`, `Dominion-Sounds` oder `Dominion-Music`. Sound und Musik lassen sich als `.ogg` direkt abspielen.

Du brauchst Windows 10 oder 11. Eine zusätzliche Installation ist nicht nötig. Das Spielarchiv bleibt beim Entpacken unverändert.

## Windows quick start

1. Right-click the downloaded ZIP, choose **Extract All**, and open the extracted folder.
2. In your Steam Library, right-click **Dominion** and choose **Manage → Browse local files**. In the folder that opens, press **Ctrl+L**, then **Ctrl+C** to copy the game folder path.
3. In the extracted download folder, double-click **Unpack-Xpack.cmd**. Windows may show it as **Unpack-Xpack**. In the black window, press **Ctrl+V**, then **Enter**.
4. Enter **1** for all files, **2** for sound effects, or **3** for music, then press **Enter**. Find the results next to the launcher in `Dominion-Files`, `Dominion-Sounds`, or `Dominion-Music`.

The launcher uses Windows PowerShell, which comes with Windows 10 and 11. It supports KCPX version 7 and was tested with Dominion build 3315 (Steam build 17683350).

## Optional command-line use

Run this command in the tool folder with your game's path. Choose an output folder that does not exist yet.

```powershell
.\Unpack-Xpack.cmd "C:\Games\Dominion\Dominion.xpack" ".\Dominion-files"
```

If you omit the output path, the command creates `Dominion-unpacked` in the current folder.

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
