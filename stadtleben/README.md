# STADTLEBEN LIVE

> Eine interaktive Stadt-Simulation für TikTok LIVE – komplett auf Deutsch, mit eigener Moderatorenstimme.

Die Zuschauer bauen mit ihren Kommentaren eine kleine, animierte Stadt. Jedes Gebäude hat Folgen: Arbeitsplätze, Verkehr, Strom, Grünflächen, Zufriedenheit. Die Stimme „Stadtfunk“ kommentiert wichtige Ereignisse, beantwortet Fragen mit den echten Zahlen der Stadt und übernimmt automatisch, wenn 2 Sekunden lang niemand etwas schreibt.

**Online:** https://kiadjeurosvel-tech.github.io/petitbourg/stadtleben/ (nach dem Veröffentlichen)

Kostenlos: keine bezahlte API, kein Abo, kein Server. Geschenke sind nie nötig.

---

## LIVE starten (Kurzfassung)

1. Seite in **Microsoft Edge** (empfohlen, natürlichste kostenlose deutsche Stimmen) oder Google Chrome am PC öffnen.
2. TikTok-Namen und **Euler-Stream-Schlüssel** eintragen. Es ist derselbe Schlüssel wie bei Petitbourg LIVE; er wird auf derselben Domain automatisch übernommen.
3. Stimme auswählen und **🔊 Stimme testen** klicken. Im OBS-Audiomixer muss der Ausschlag zu sehen sein (siehe unten).
4. **▶ LIVE starten** klicken. Das Fenster nicht minimieren (sonst bremst der Browser die Animation).
5. Admin: Taste **A**, 3× in die Ecke oben links tippen, oder ein zweites Fenster mit `?admin=1` öffnen (gleicher Browser).

Zum Üben ohne TikTok: **🧪 Testmodus**. Der Testmodus hat einen eigenen Spielstand, die echte Stadt bleibt unberührt. Im Admin gibt es „Test-Zuschauer“ (z. B. 20 Personen, 60 Kommentare/min).

## Ton im Stream: OBS-Einstellungen (wichtig)

Die Browser-Sprachausgabe (`speechSynthesis`) ist **nicht** in einer OBS-*Browserquelle* hörbar. Das ist eine bekannte Einschränkung von OBS ([OBS-Forum](https://obsproject.com/forum/threads/browser-plugin-doesnt-support-speech-synthesis.92228/), [VDO.Ninja-Anleitung](https://docs.vdo.ninja/guides/windows-tts-audio-capture-methods-for-obs)). Deshalb:

**Bild:** Spiel in Edge/Chrome öffnen (F11 für Vollbild) → in OBS **Fensteraufnahme** (Window Capture) auf dieses Fenster. Format 16:9, 1920×1080.

**Ton, Variante A (am einfachsten):** In OBS unter *Einstellungen → Audio* ist **Desktop-Audio** auf dein Ausgabegerät gesetzt. Dann ist alles hörbar, was der PC abspielt. Nachteil: auch Systemtöne und andere Programme.

**Ton, Variante B (sauber getrennt):** Kostenloses virtuelles Audiokabel (z. B. VB-CABLE) installieren. In Windows 11 unter *Einstellungen → System → Sound → Lautstärkemixer* die Ausgabe von Edge/Chrome auf das virtuelle Kabel stellen. In OBS eine **Audioeingabeaufnahme** mit dem Kabel als Gerät hinzufügen und bei Bedarf „Nur überwachen“ einstellen, damit du die Stimme selbst hörst.

**Ton, Variante C:** OBS-Quelle **Anwendungsaudioaufnahme** für `msedge.exe`/`chrome.exe`. Nicht für alle Stimmen garantiert: Lokale Windows-Stimmen werden je nach System vom Sprachdienst abgespielt und nicht vom Browser. Vor dem ersten LIVE mit **Stimme testen** prüfen.

**TikTok LIVE Studio:** Spielfenster als Fenster-/Spielquelle hinzufügen und die Systemaudio-Aufnahme aktivieren. Ebenfalls vorher mit **Stimme testen** prüfen.

**Test vor jedem LIVE:** „Stimme testen“ klicken und auf den Pegel im Audiomixer achten. Eine Probeaufnahme (OBS „Aufnahme starten“) zeigt sicher, ob die Stimme im Stream ankommt.

## Was Zuschauer schreiben können

| Kommentar (Beispiele) | Wirkung |
|---|---|
| Supermarkt · Laden · Rewe · Einkaufen | Supermarkt: +8 Jobs, Versorgung, mehr Lieferverkehr |
| Wohnungen · Haus · Wohnraum | Wohnhaus (+6 Plätze); ist alles voll, wird ein Haus aufgestockt |
| Hochhaus · Wohnblock | +24 Plätze, mehr Verkehr |
| Park · Grün · Bäume | mehr Grün und Erholung |
| Bus · ÖPNV · Buslinie | weniger Stau |
| Straße · Kreuzung | mehr Kapazität, weniger Grün; erschließt ein neues Viertel, wenn kein Bauland mehr frei ist |
| Krankenhaus · Arzt · Klinik | Gesundheit, +14 Jobs, viel Strom |
| Schule · Kita | Bildungsplätze |
| Arbeitsplätze · Firma · Büro / Fabrik | Jobs und Steuern; die Fabrik kostet Grün und Zufriedenheit |
| Strom · Solar · Windrad | Solarpark |
| Kino · Restaurant · Bäckerei · Polizei · Feuerwehr · Bahnhof · Spielplatz | jeweils eigene Werte |
| Licht an / Licht aus | Straßenbeleuchtung (Stromverbrauch) |
| Party · Fest · Feuerwerk | Stadtfest (höchstens alle 3 min) |
| Sturm · Stromausfall | Probleme verursachen (höchstens alle 4 min) |
| „Reiß die Fabrik ab“ | Abriss (nicht das letzte Krankenhaus, die letzte Schule usw.) |
| „keine Fabrik“ | wird als Meinung gezählt, nicht gebaut |
| Fragen: „Wie viele Einwohner haben wir?“, „Warum ist hier so viel Verkehr?“, „Was bringt ein Park?“, „Was kostet ein Kino?“, „Was passiert, wenn wir eine Fabrik bauen?“, „Was fehlt der Stadt?“, „Wer bist du?“ … | Antwort der Stimme mit den echten Werten. Unbekannte Fragen werden ehrlich mit „weiß ich nicht“ beantwortet. |

**Likes** füllen die Stadtkasse (0,5 Münzen pro Like) und lösen bei 100 Likes einen Aktivitätsschub (doppeltes Tempo, 20 s), bei 1000 Likes ein Stadtfest aus. Die Schwellen sind im Admin einstellbar.
**Neue Follower** ziehen sichtbar als Einwohner mit Namen ein und werden begrüßt.
**Geschenke** sind optional: Feuerwerk und +20 Münzen.

Spam-Schutz: 8 s Cooldown pro Zuschauer für Bauaktionen (einstellbar), gleiche Nachricht innerhalb von 60 s wird ignoriert, höchstens 5 Aktionen pro Sekunde, Bauliste maximal 8 Aufträge. Gleiche Wünsche werden gebündelt („3 von euch wünschen sich eine Schule“) und haben dann Vorrang.

## Die Moderatorenstimme

- Zentrale Steuerung über `VoiceManager` (`speak`, `stop`, `pause`, `resume`, `enqueue`, `setVoice`, `setVolume`, `setRate`, `setPitch`). Es spricht immer nur ein Satz; danach kommt der nächste aus einer Warteschlange mit Prioritäten.
- Priorität (Standard, im Admin änderbar): Antworten auf Fragen > Probleme > Meilensteine/fertige Gebäude > Ereignisse/Follower > Baubeginn/Likes > Begrüßungen > Unverstandenes > Auto-Moderation.
- **Inaktivität:** Nach exakt 2 s ohne relevante Interaktion (Bauwunsch, Frage, Gruß, Follower; „lol“ und Likes zählen nicht) und wenn gerade niemand spricht, plant die Stimme eine Moderation. Eine neue Interaktion verwirft sie. Laufende Sätze werden nie unterbrochen. Während einer Antwort startet keine Moderation. Zwischen zwei Auto-Moderationen liegt ein Sprach-Cooldown (Standard 7 s, im Admin einstellbar). Derselbe Satz kommt nie zweimal hintereinander.
- Die Auto-Moderation richtet sich nach der Stadt: Sie schlägt vor, was am meisten fehlt, nennt aktuelle Zahlen, lobt fleißige Planer und stellt Quizfragen.
- Findet der Browser keine deutsche Stimme, erscheint eine Meldung und die Moderation läuft als Untertitel weiter.
- Kaputte Stimmeneinträge (Edge 150 liefert teils „Microsoft undefined Online (Natural)“) werden ignoriert.

## Speicherung

Automatisch alle 10 s, nach jedem fertigen Gebäude und beim Schließen (localStorage). Die Stadt wächst über viele LIVEs weiter. Im Admin: **Exportieren** (JSON-Datei), **Importieren**, **Zurücksetzen** (doppelte Sicherheitsabfrage). **Nach jedem LIVE exportieren**: Wenn der Browser-Cache gelöscht wird, ist die Stadt sonst weg. Der Spielstand gilt pro Browser; Edge und Chrome haben getrennte Städte.

## Admin-Funktionen

Start/Pause, Tempo, Gebäude gratis setzen, Ereignisse und Probleme testen, +200 Münzen, Kommentare/Likes/Follower/Geschenke simulieren, Test-Zuschauer (1–60), Stimme an/aus, Stimmenauswahl, Lautstärke, Tempo, Tonhöhe, eigener Satz, Auto-Moderation an/aus, Inaktivitätsintervall, Sprach-Cooldown, Ereignisprioritäten, Cooldown je Zuschauer, Like-Schwellen, Chat neu verbinden/trennen, Chat-Inhalte ausblenden (Notfall, auch Taste **H**), Stadtname, Export/Import/Reset. Die Leertaste pausiert die Simulation.

## Technik

```
index.html, css/style.css, css/animations.css
js/main.js             Zusammenbau, Chat-Verarbeitung, HUD, Test-Zuschauer, Admin-Befehle
js/city-engine.js      Zustand, Kennzahlen, Zufriedenheit, Finanzen, Uhr (ohne DOM, testbar)
js/building-engine.js  Grundstücke, Bauaufträge, Baustellen, Aufstockung, Abriss, neue Viertel
js/citizen-engine.js   Zuzug, Wegzug, Follower als Einwohner
js/traffic-engine.js   Busse, Autos, Straßen, Verkehrsbelastung
js/event-engine.js     Probleme, Zufallsereignisse, Like-Schwellen, ausgelöste Ereignisse
js/comment-parser.js   deutsche Erkennung (Synonyme, Verneinung, Fragen) + Spam-Schutz
js/question-engine.js  Frageerkennung und Antworten aus dem Spielzustand
js/voice-manager.js    Sprachausgabe, Warteschlange, Watchdog, Textmodus
js/voice-moderator.js  Persönlichkeit, Prioritäten, 2-s-Inaktivitätslogik
js/euler-connector.js  WebSocket wss://ws.eulerstream.com (gleiche Integration wie Petitbourg LIVE)
js/visual-engine.js    Canvas-Stadt: Gebäude, Baustellen, Autos, Busse, Menschen, Tag/Nacht, Wetter
js/save-system.js      localStorage, Export/Import, Migration
data/*.json            Gebäude, Ereignisse, Sätze, Fragen (ohne Code anpassbar)
```

Hinweis: Das Spiel lädt JSON-Dateien und muss deshalb über GitHub Pages oder einen lokalen Server laufen (`npx http-server`), nicht per Doppelklick auf die Datei.

## Tests

```
node tests/engine.test.mjs                     # 15 Tests: Simulation, Erkennung, Fragen, 2-s-Logik, Warteschlange, Speichern, Euler-Format
npx http-server -p 8123 . &  node tests/browser.test.mjs   # 10 Tests im echten Chrome (Playwright)
```

## Bekannte Grenzen (ehrlich)

- **Nicht getestet mit einem echten TikTok-LIVE.** Die Euler-Verbindung ist Zeile für Zeile die von Petitbourg LIVE/ARCHIVE 27, aber in der Testumgebung war `ws.eulerstream.com` gesperrt. Beim ersten LIVE die „Verbindungsdiagnose“ einschalten.
- **Follow-Erkennung** ist eine Heuristik aus ARCHIVE 27 (Petitbourg hat Follows nie ausgewertet). Im ersten LIVE prüfen, ob neue Follower ankommen.
- **Ton im Stream** wurde nur mit simulierter Sprachausgabe getestet. Ob die Stimme auf deinem PC im Stream ankommt, zeigt nur der Test mit OBS bzw. LIVE Studio (siehe oben).
- **16:9 auf dem Handy:** Zuschauer im Hochformat sehen das Bild klein. Alle Texte sind groß gesetzt (mindestens etwa 22 px bei 1080p), Details der Stadt bleiben auf kleinen Bildschirmen trotzdem klein.
- **Maximale Stadtgröße:** 6 Viertel mit zusammen 60 Grundstücken. Danach werden nur noch Wohnhäuser aufgestockt (bis 3 Stockwerke), Busse, Straßen und Autos gehen weiter. Im 5-Minuten-Dauertest mit 30 Test-Zuschauern bei 4-fachem Tempo war die Stadt voll; bei normalem Tempo dauert das viele LIVEs. Abreißen schafft wieder Platz.
