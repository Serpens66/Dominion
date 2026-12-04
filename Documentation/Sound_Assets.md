# Soundeffekte aus Dominion exportieren

Lokal geprüft anhand des Paketindex und der Ogg-Seiten für Spielbuild **3315**, Steam-Build **17683350**.

Die Steam-Installation unter `E:\ProgrammeE\Steam\steamapps\common\Dominion` enthält die Audiodaten in `Dominion.xpack` (KCPX, Version 7). Unter `res/sound/source_bought/` und `res/sound/source_unbought/` liegen 922 eingebettete Ogg-Vorbis-Clips. Die Einträge unter anderem in `res/sound/sound_cards/`, `res/sound/sound_load_game/` und `res/sound/sound_load_always/` definieren Effekte und verweisen auf die eigentlichen Clips. Beispielsweise verweist `fx_gameover_victory` auf `res/sound/source_bought/8748226_sound_tricks_-_victory.sound`. Unter `res/music/` gibt es zusätzlich zehn Musikstreams und fünf Einträge ohne eingebetteten Ogg-Stream.

## Soundeffekte exportieren

Der [XPACK-Entpacker](../Xpack/README.md) läuft mit dem in Windows enthaltenen PowerShell. Diesen Befehl im Projektordner ausführen und einen neuen Ausgabeordner angeben.

```powershell
.\Xpack\Unpack-Xpack.cmd "E:\ProgrammeE\Steam\steamapps\common\Dominion\Dominion.xpack" ".\Dominion-Sounds" -Prefix res/sound/ -Ogg
```

Für Musik den Filter `res/music/` und einen eigenen Ausgabeordner angeben. Ohne `-Ogg` exportiert das Werkzeug die Rohressourcen einschließlich der Effektdefinitionen.
