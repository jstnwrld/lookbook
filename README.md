# Lookbook – digitaler Kleiderschrank mit „Meine Looks“

Lookbook ist eine Web-App (PWA) fürs Handy. Kern ist **Meine Looks** (Prinzip wie Zaras „My Looks“): Aus einem Gesichts- und einem Ganzkörperfoto entsteht ein Abbild von dir, und darauf ziehst du Teile aus deinem eigenen Schrank an. Dazu kommen Schrank mit automatischer Erkennung, 3D-Avatar, Stylist und Kalender.

**Kein eigener Server, kein Konto, kein API-Schlüssel nötig.** Alles läuft im Browser, alle Daten bleiben auf dem Gerät (IndexedDB). Die Bilder für Looks macht deine eigene ChatGPT-App: Lookbook übergibt Fotos und Auftrag über das Teilen-Menü, du schickst sie selbst ab.

Live: https://jstnwrld.github.io/lookbook/

## Benutzen

1. Link in **Safari** auf dem iPhone öffnen.
2. **Teilen → Zum Home-Bildschirm** wählen. Dann startet Lookbook wie eine App, und iOS speichert die Daten dauerhaft.
3. Unter **Looks** dein Abbild erstellen, dann im **Schrank** die ersten Teile fotografieren.

Die Daten liegen nur auf diesem Gerät. Unter **Profil → Deine Daten** kannst du eine Sicherung speichern und laden (JSON mit Bildern, auch Abbild und Looks), zum Beispiel für ein neues Handy.

## Meine Looks

1. **Abbild:** Gesichts- und Ganzkörperfoto wählen, „An ChatGPT schicken“. Das Teilen-Menü öffnet sich mit beiden Fotos, der Auftrag liegt zusätzlich in der Zwischenablage. In ChatGPT einsetzen und senden. Das fertige Studiobild in ChatGPT gedrückt halten, „Kopieren“ (oder „Zu Fotos hinzufügen“) und in Lookbook „Einfügen“ bzw. „Aus Fotos“.
2. **Neuer Look:** Teile aus dem Schrank wählen, „In ChatGPT anziehen lassen“. ChatGPT bekommt Abbild, Gesichtsfoto und die Teile auf Weiß und soll nur die Kleidung ändern.
3. **Zurück in Lookbook:** Bild einfügen. `src/lib/kopf.ts` setzt den Kopf aus dem Abbild wieder ein, weil ChatGPT das Gesicht bei jedem Bild leicht verändert. So bleibt das Gesicht in allen Looks gleich.

Solange ein Auftrag bei ChatGPT liegt, zeigt die Looks-Seite oben „Dein Look ist bei ChatGPT“ mit „Einfügen“ und „Verwerfen“.

## Funktionen

| Bereich | Was es kann |
|---|---|
| Looks | Abbild aus zwei Fotos, Looks mit Teilen aus dem eigenen Schrank über die ChatGPT-App, Kopf-Übernahme auf dem Gerät, Raster aller Looks |
| Schrank | Teile per Foto oder aus der Galerie hinzufügen. Der Hintergrund wird standardmäßig mit „KI genau“ entfernt („Schnell“ und „Original“ stehen zur Wahl). Mehrfarbige Teile heißen „bunt“ und haben im Filter eine eigene Farbe. Kategorie, Muster, Stil und Material werden auf dem Gerät erkannt, die Farben kommen aus dem Bild. Etikett-Scan: Barcode/QR (EAN) und Texterkennung für Material-Anteil, Größe und Pflege. Außerdem Shop-Link, Screenshot oder Eingabe von Hand. Filter nach Farbe, Saison, Stil und Marke, Sortierung, Favoriten, „Passt gut dazu“, Kosten pro Tragen |
| Avatar | Der Körper entsteht aus Profilkurven: Größe, Schultern, Brust, Taille, Hüfte, Beinlänge, Statur, fünf Körperformen, Haut, Frisur, Haar- und Augenfarbe. Die Proportionen lassen sich optional aus einem Ganzkörperfoto schätzen (MediaPipe Pose, auf dem Gerät) |
| Anprobe 3D | Teile nach Kategorie anziehen, Ansicht von vorne, seitlich oder hinten, drehen, als PNG speichern, Outfit merken, „Heute tragen“ |
| Anprobe Foto (KI) | Wie Zaras neue Try-On-Funktion: Die KI zieht die gewählten Teile auf ein Ganzkörperfoto der Person. Oberteile und Jacken laufen über IDM-VTON, Hosen, Röcke und Kleider über OOTDiffusion, ersatzweise Leffa (alles freie Hugging-Face-Spaces). Mehrere Teile werden nacheinander angezogen. Ergebnisse landen im Verlauf und lassen sich speichern oder löschen |
| Stylist | Anlass oder Stil, Wetter für heute oder morgen, gewünschte Wirkung als Text. Befehle wie „Tausche nur die Schuhe“, „eleganter“, „wärmer“ oder „mit Rot“. Lernt aus ♥ und ✕ |
| Entdecken | Produktlink übernehmen. Für Shops, die Abrufe von außen sperren (z. B. Zara), gibt es das Lesezeichen „Zu Lookbook“. Wunschteile lassen sich mit dem eigenen Schrank kombinieren |
| Kalender | Woche planen (mit Wetter, ohne Wiederholungen, wenn genug Teile da sind), Tage ansehen, als getragen markieren, Verlauf |

## Ehrliche Grenzen

- **Looks brauchen die ChatGPT-App.** Lookbook hat keinen eigenen Bildgenerator. Ob ChatGPT Bilder und Text aus dem Teilen-Menü übernimmt, hängt von der App-Version ab; deshalb liegt der Auftrag immer auch in der Zwischenablage. Die Kopf-Übernahme greift nur, wenn der Hintergrund um den Kopf zum Abbild passt (Abweichung höchstens 30; echte Looks lagen im Test bei 4–7, fremde Fotos bei 69–79). Sonst bleibt das Bild unverändert und Lookbook sagt es.
- **Die 3D-Anprobe ist eine vereinfachte Darstellung.** Sie zeigt Kategorie, Farbe, Muster und Schnitt, simuliert aber keinen Stoff.
- **Die KI-Anprobe auf dem Foto läuft nicht auf dem Gerät.** Personen- und Kleidungsfoto gehen an Hugging Face (IDM-VTON, OOTDiffusion, Leffa). Deshalb gibt es sie nur nach ausdrücklicher Zustimmung im Profil.
  - Ohne Konto gibt Hugging Face pro Internetanschluss ein kleines GPU-Tageskontingent (laut Doku etwa 2 Minuten). Das reicht für ein paar Oberteile.
  - Ein Teil verbraucht 60–90 Sekunden GPU-Zeit (IDM-VTON, OOTDiffusion). Leffa, der Ersatz für Hosen und Kleider, fordert 180 Sekunden an und klappt meist nur mit Schlüssel. Ein eigener kostenloser Hugging-Face-Schlüssel hebt das Kontingent an (etwa 5 Minuten am Tag). Der Schlüssel wird nur auf dem Gerät gespeichert und nicht in die Sicherung geschrieben. Er geht aber bei jedem Aufruf an den Space und ist für dessen Betreiber technisch sichtbar. Die App empfiehlt deshalb einen „Fine-grained“-Schlüssel ohne jede Berechtigung. Die drei Spaces sind fest eingetragen und stammen von den Autoren der Modelle (`yisol`, `levihsu`, `franciszzj`). Hosen und Kleider sind bis jetzt nicht mit einem echten Ergebnis getestet, weil das Kontingent beim Test aufgebraucht war.
  - Schuhe, Taschen und Accessoires kann die KI-Anprobe nicht.
  - Es entsteht ein Bild von vorne. Eine 360°-Ansicht oder eine laufende Figur gibt es nicht.
  - IDM-VTON und OOTDiffusion sind unter CC BY-NC-SA lizenziert, RMBG-1.4 nur für nicht-kommerzielle Nutzung. Das passt, solange Lookbook privat genutzt wird. Leffa steht unter MIT.
- **Shops:** Zara, Zalando und H&M sperren Abrufe von fremden Servern. Dafür gibt es das Lesezeichen „Zu Lookbook“: Es liest die Produktdaten im eigenen Browser und kopiert sie. In Lookbook fügt man sie unter „Entdecken“ mit „Einfügen“ ein. Das ist nötig, weil iOS die Daten von Safari und der Home-Bildschirm-App getrennt speichert. Ein Screenshot geht auch.
- **Barcodes:** Für Kleidung gibt es kaum offene EAN-Datenbanken, Open Products Facts findet selten etwas. Material, Größe und Pflege kommen deshalb aus der Texterkennung des Etiketts.
- **Daten pro Gerät:** Es gibt keine Synchronisation. Bei einem Gerätewechsel die Sicherung speichern und auf dem neuen Gerät laden. Das Foto für die KI-Anprobe und die KI-Bilder sind nicht in der Sicherung enthalten.
- **Erkennung:** Die Kategorie ist meist sicher (in Tests mit Produktfotos 94–97 %). Material und Länge übernimmt Lookbook nur, wenn das Modell sehr sicher ist. Alles bleibt änderbar.

## Technik

- Vite 8, React 19, TypeScript, zustand, idb-keyval. Statische PWA mit Hash-Routing und Service Worker.
- 3D: three.js, @react-three/fiber und drei. Der Körper wird prozedural erzeugt (LatheGeometry). Kleidung liegt als Schale mit etwas Abstand über dem Körper, Muster kommen als gekachelte Textur aus dem Foto.
- Erkennung: `@huggingface/transformers` in einem Web Worker mit **Marqo FashionSigLIP** (Apache-2.0). Geladen wird nur das Bildmodell (q4, ca. 61 MB, einmalig, danach aus dem Cache). Die Text-Embeddings der Labels sind vorberechnet (`src/lib/embeds.json`, erzeugt mit `scripts/build-embeds.mjs`).
- Freistellen: standardmäßig **RMBG-1.4** von BRIA (für private Nutzung frei) auf dem Gerät: WebGPU mit fp16 (88 MB, ca. 1–2 s), sonst WASM mit q8 (44 MB, ca. 9 s). Lädt beim ersten Mal einmalig. Klappt das nicht, greift das eigene Flood-Fill-Verfahren (schnell, ohne Download). BiRefNet lite brach in transformers.js 3.8.1 ab.
- Speichern von Bildern und Sicherungen: am iPhone über das Teilen-Menü (Bilder sichern / In Dateien), am Computer als Download.
- Shop-Import: Heißt das Produkt eindeutig (etwa „Wollmantel“), gilt diese Kategorie vor der Bilderkennung.
- Etikett: **ZXing** über `barcode-detector` (MIT) und **Tesseract.js** (Apache-2.0) für Deutsch und Englisch.
- Proportionen: **MediaPipe Pose Landmarker** (Apache-2.0).
- Kopf-Übernahme (`src/lib/kopf.ts`): **MediaPipe Face Landmarker** (Apache-2.0) findet die Gesichtspunkte in Abbild und Look, eine Ähnlichkeitstransformation (Umeyama) legt den Abbild-Kopf passgenau darüber, eine weiche Maske blendet ihn ein. Kragenschutz: Unterhalb des Kinns wird nur dort gemischt, wo altes und neues Bild ähnlich sind. Bei Ganzkörperbildern sucht es das Gesicht vergrößert im oberen Bildteil.
- Looks-Übergabe (`src/lib/looks.ts`): Auftrag als Text, Bilder als JPEG über `navigator.share`, Auftrag zusätzlich per `navigator.clipboard`. Rückweg über `navigator.clipboard.read` oder die Fotoauswahl.
- KI-Anprobe: `@gradio/client` (Apache-2.0) ruft die Hugging-Face-Spaces `yisol/IDM-VTON`, `levihsu/OOTDiffusion` und `franciszzj/Leffa` auf.
- Wetter: **Open-Meteo** (frei, ohne Schlüssel).
- Link-Import: Microlink und Jina Reader, übertragen wird nur die Produkt-URL. Bilder laufen über images.weserv.nl, wenn der Shop kein CORS erlaubt.

Bewusst **nicht** verwendet:

- Ready Player Me: Der Dienst wurde am 31.01.2026 eingestellt.
- SMPL: verlangt eine Registrierung und eigene Körperscans, für einen Browser-Avatar zu schwer.
- @imgly/background-removal: doppelt zu RMBG-1.4.
- Remotion: für Videos gedacht, hier nicht nötig.
- Blender: käme nur für einen realistischeren Basis-Körper infrage (MPFB, CC0), einmal erzeugt und als GLB eingebunden.

## Zara-Analyse (Dezember 2026, mit REA)

Untersucht wurden die öffentliche Website zara.com/de und der dort ausgelieferte 3D-Viewer. Ausgewertet wurden die Bundles `viewer-library-v3.17.0.js` und `launcher_v2.js` statisch mit REA, ohne Anmeldung und ohne Uploads.

- **3D-Erlebnis auf der Produktseite** (`catalog.pdp.3d-experiences-configuration`): drei Modi `VIEWER3D`, `AR` und `TRYON`, freigeschaltet nur für bestimmte Unterfamilien, vor allem Schuhe und Taschen. Allein in der Kategorie Schuhe hatten 133 Produkte ein 3D-Modell.
- **Technik:** eigener Viewer `tp-3d-viewer` auf Babylon.js (WebGL2/WebGPU), Modelle als GLB mit Draco und Meshopt, zusätzlich Gaussian Splats (`splat`, `ply`, `spz`, `sog`), Morph-Targets und Skelett-Animation. Die Szenenbeschreibung (`manifest.enc`) ist verschlüsselt und wurde bewusst nicht entschlüsselt.
- **Try-On für Schuhe und Taschen:** Kamera-AR des Dienstleisters WEARFITS (`inditex.wearfits.com/tryon/inditex-mobile`, `…-accessory`) mit Ereignissen wie `tryonUserHeightSelected` (Körpergröße).
- **Avatar-Anprobe für Kleidung** (Gesichts- und Ganzkörperfoto → Avatar): Ihr Code wird auf der Website nicht ausgeliefert, dort stehen nur Messpunkte (`TRY_ON_LOOK`, `TRY_ON_LOOK_DETAILS`). Die Funktion läuft in der App bzw. auf Zaras Servern und war ohne Konto nicht einsehbar. Lookbook baut das Prinzip deshalb nach: Abbild und Looks über die ChatGPT-App, Gesicht per Kopf-Übernahme auf dem Gerät.

| Funktion | Zara | Lookbook |
|---|---|---|
| Produktdaten | JSON-LD ProductGroup mit Varianten, Größen, Preis, Material | werden per Lesezeichen übernommen |
| „Vervollständige den Look“ | ja, aus dem Zara-Sortiment | Stylist mit dem eigenen Schrank, Wunschteile kombinierbar |
| Größenberatung | „What's my size“ (Fit Analytics) | Größe aus Etikett oder Shop-Variante, keine Maßempfehlung |
| 3D-Ansicht | Schuhe und Taschen als 3D-Scan (Babylon.js, GLB/Splats), AR | eigener 3D-Avatar mit allen Teilen aus dem Schrank, drehbar |
| Anprobe Kleidung | KI-Avatar aus Fotos, nur Zara-Teile, in der App | Meine Looks: Abbild aus Fotos, Teile aus dem eigenen Schrank über ChatGPT, gleiches Gesicht per Kopf-Übernahme; dazu KI-Anprobe auf dem eigenen Foto mit Teilen aus dem eigenen Schrank (IDM-VTON, OOTDiffusion, Leffa) |
| Anprobe Schuhe/Taschen | Kamera-AR (WEARFITS) | nicht vorhanden |
| Eigener Kleiderschrank | nein | ja, mit Kalender und Tragestatistik |

## Entwicklung

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # statische Dateien in dist/
npm run preview
```

Label-Embeddings neu erzeugen (nach Änderungen an Kategorien oder Stilen):

```bash
node scripts/build-embeds.mjs
```

Veröffentlichung: GitHub Actions baut bei jedem Push auf `main` und stellt `dist/` auf GitHub Pages (`.github/workflows/pages.yml`).

## Datenschutz

Fotos werden auf dem Gerät verarbeitet. Gespeichert wird das freigestellte Bild, das Originalfoto nur auf Wunsch. Nach außen gehen nur:

- Produkt-URLs beim Link-Import
- Barcode-Nummern an Open Products Facts
- der Ort (gerundet) an Open-Meteo
- der einmalige Download der Modelle und Sprachdaten von öffentlichen CDNs (Hugging Face, jsDelivr, Google Storage)
- bei Looks: nur was du selbst im Teilen-Menü an die ChatGPT-App schickst (Gesicht, Ganzkörper, Abbild, gewählte Teile)
- bei der KI-Anprobe, und nur nach Zustimmung: das Ganzkörperfoto und die Fotos der gewählten Teile an Hugging Face (IDM-VTON, OOTDiffusion, Leffa)
