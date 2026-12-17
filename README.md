# Alma – digitaler Kleiderschrank mit 3D-Avatar und Stylist

Alma ist eine Web-App (PWA) fürs Handy. Du fotografierst deine Kleidung, Alma erkennt sie automatisch, und du kannst sie an einem eigenen 3D-Avatar anprobieren. Der Stylist stellt Outfits zusammen, und im Kalender planst du die Woche.

**Kein Server, kein Konto, kein API-Schlüssel.** Alles läuft im Browser. Alle Daten bleiben auf dem Gerät (IndexedDB).

## Benutzen

1. Link in **Safari** auf dem iPhone öffnen.
2. **Teilen → Zum Home-Bildschirm** wählen. Dann startet Alma wie eine App, und iOS speichert die Daten dauerhaft.
3. Im Profil Avatar und Ort einstellen, dann das erste Teil fotografieren.

Die Daten liegen nur auf diesem Gerät. Unter **Profil → Deine Daten** kannst du eine Sicherung speichern und laden (JSON mit Bildern), zum Beispiel für ein neues Handy.

## Funktionen

| Bereich | Was es kann |
|---|---|
| Schrank | Teile per Foto oder aus der Galerie hinzufügen. Den Hintergrund entfernen (schnell oder „KI genau“). Kategorie, Muster, Stil und Material werden auf dem Gerät erkannt, die Farben kommen aus dem Bild. Etikett-Scan: Barcode/QR (EAN) und Texterkennung für Material-Anteil, Größe und Pflege. Außerdem Shop-Link, Screenshot oder Eingabe von Hand. Filter nach Farbe, Saison, Stil und Marke, Sortierung, Favoriten, „Passt gut dazu“, Kosten pro Tragen |
| Avatar | Der Körper entsteht aus Profilkurven: Größe, Schultern, Brust, Taille, Hüfte, Beinlänge, Statur, fünf Körperformen, Haut, Frisur, Haar- und Augenfarbe. Die Proportionen lassen sich optional aus einem Ganzkörperfoto schätzen (MediaPipe Pose, auf dem Gerät) |
| Anprobe | Teile nach Kategorie anziehen, Ansicht von vorne, seitlich oder hinten, drehen, als PNG speichern, Outfit merken, „Heute tragen“ |
| Stylist | Anlass oder Stil, Wetter für heute oder morgen, gewünschte Wirkung als Text. Befehle wie „Tausche nur die Schuhe“, „eleganter“, „wärmer“ oder „mit Rot“. Lernt aus ♥ und ✕ |
| Entdecken | Produktlink übernehmen. Für Shops, die Abrufe von außen sperren (z. B. Zara), gibt es das Lesezeichen „Zu Alma“. Wunschteile lassen sich mit dem eigenen Schrank kombinieren |
| Kalender | Woche planen (mit Wetter, ohne Wiederholungen, wenn genug Teile da sind), Tage ansehen, als getragen markieren, Verlauf |

## Ehrliche Grenzen

- **Die Anprobe ist eine vereinfachte 3D-Darstellung.** Sie zeigt Kategorie, Farbe, Muster und Schnitt. Es gibt keine Stoffsimulation und kein Foto-Try-on. Das steht auch in der App.
- **KI-Foto-Try-on ist nicht eingebaut.** Gemeint ist, Kleidung realistisch auf ein Foto der Person zu setzen. Die guten offenen Modelle (IDM-VTON, CatVTON) sind nur für nicht-kommerzielle Nutzung lizenziert und brauchen eine GPU auf einem Server. Das passt nicht zu „kein Server, kein Schlüssel, Daten bleiben auf dem Gerät“.
- **Shops:** Zara, Zalando und H&M sperren Abrufe von fremden Servern. Dafür gibt es das Lesezeichen „Zu Alma“: Es liest die Produktdaten im eigenen Browser und kopiert sie. In Alma fügt man sie unter „Entdecken“ mit „Einfügen“ ein. Das ist nötig, weil iOS die Daten von Safari und der Home-Bildschirm-App getrennt speichert. Ein Screenshot geht auch.
- **Barcodes:** Für Kleidung gibt es kaum offene EAN-Datenbanken, Open Products Facts findet selten etwas. Material, Größe und Pflege kommen deshalb aus der Texterkennung des Etiketts.
- **Daten pro Gerät:** Es gibt keine Synchronisation. Bei einem Gerätewechsel die Sicherung speichern und auf dem neuen Gerät laden.
- **Erkennung:** Die Kategorie ist meist sicher (in Tests mit Produktfotos 94–97 %). Material und Länge übernimmt Alma nur, wenn das Modell sehr sicher ist. Alles bleibt änderbar.

## Technik

- Vite 8, React 19, TypeScript, zustand, idb-keyval. Statische PWA mit Hash-Routing und Service Worker.
- 3D: three.js, @react-three/fiber und drei. Der Körper wird prozedural erzeugt (LatheGeometry). Kleidung liegt als Schale mit etwas Abstand über dem Körper, Muster kommen als gekachelte Textur aus dem Foto.
- Erkennung: `@huggingface/transformers` in einem Web Worker mit **Marqo FashionSigLIP** (Apache-2.0). Geladen wird nur das Bildmodell (q4, ca. 61 MB, einmalig, danach aus dem Cache). Die Text-Embeddings der Labels sind vorberechnet (`src/lib/embeds.json`, erzeugt mit `scripts/build-embeds.mjs`).
- Freistellen: eigenes Flood-Fill-Verfahren (schnell, ohne Download). Optional **BiRefNet lite** (MIT) über WebGPU.
- Etikett: **ZXing** über `barcode-detector` (MIT) und **Tesseract.js** (Apache-2.0) für Deutsch und Englisch.
- Proportionen: **MediaPipe Pose Landmarker** (Apache-2.0).
- Wetter: **Open-Meteo** (frei, ohne Schlüssel).
- Link-Import: Microlink und Jina Reader, übertragen wird nur die Produkt-URL. Bilder laufen über images.weserv.nl, wenn der Shop kein CORS erlaubt.

Bewusst **nicht** verwendet:

- Ready Player Me: Der Dienst wurde am 31.01.2026 eingestellt.
- SMPL: nur für nicht-kommerzielle Nutzung lizenziert.
- RMBG-1.4/2.0 und @imgly/background-removal: Lizenzprobleme.
- Remotion: für Videos gedacht, hier nicht nötig.
- Blender: käme nur für einen realistischeren Basis-Körper infrage (MPFB, CC0), einmal erzeugt und als GLB eingebunden.

## Funktionsvergleich mit Zara (Referenz, Stand Dezember 2026)

| Funktion | Zara (Web/App) | Alma |
|---|---|---|
| Produktdaten | JSON-LD ProductGroup mit Varianten, Größen, Preis, Material | werden per Lesezeichen übernommen |
| „Vervollständige den Look“ | ja, aus dem Zara-Sortiment | Stylist mit dem eigenen Schrank, Wunschteile kombinierbar |
| Größenberatung | „What's my size“ (Fit Analytics) | Größe aus Etikett oder Shop-Variante, keine Maßempfehlung |
| Model-Info | „Größe des Models: 179 cm“ | eigener Avatar mit eigenen Maßen |
| Virtuelle Anprobe | im Web nicht vorhanden (Tests nur in der App) | vereinfachte 3D-Anprobe am eigenen Avatar |
| 3D-Ansicht | keine | ja, drehbar, von vorne, seitlich und hinten |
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

Fotos werden nur auf dem Gerät verarbeitet. Gespeichert wird das freigestellte Bild, das Originalfoto nur auf Wunsch. Nach außen gehen nur:

- Produkt-URLs beim Link-Import
- Barcode-Nummern an Open Products Facts
- der Ort (gerundet) an Open-Meteo
- der einmalige Download der Modelle und Sprachdaten von öffentlichen CDNs (Hugging Face, jsDelivr, Google Storage)
