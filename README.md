# Sunflower bouquet — 3D particle edition

A dome-shaped bouquet of **34 sunflowers** (29 that bloom and 5 tucked-in buds) grows from tiny buds into full bloom over 30 seconds. It is built from about **690,000 tiny round particles**: about 13,500 per flower, plus about 100,000 for leaves, stems and thorns and about 135,000 for the gift wrap and bow. There are no meshes, images or text glyphs. Portrait **1080 × 1920**.

## Run
**No install:** double-click `sunflower-bouquet-standalone.html` to open it in Chrome or Edge.

**In VS Code:** open this folder, open the terminal (Ctrl + `), then:
```bash
npm install
npm run dev      # then Ctrl+click the localhost link
```
Nothing is drawn on screen except the bouquet. Controls are hidden on the keyboard:

| Key | Action |
|---|---|
| **E** | Export **1080×1920 MP4, 30 fps, 30 s**: every frame is rendered exactly, then it downloads. A thin red line shows progress |
| **Shift+E** | Same at 60 fps |
| **M** | Music on/off (first click or key press starts it) |
| **R** | Restart · **Space** pause · **F** fullscreen |

Music: your 16 s hook clip is embedded (`src/hook.js`) and locked to the animation clock. It enters at 14 s (bow pops, flowers burst into bloom) and runs to the end of the 30 s film, then loops while the final frame holds. A small panel (top-right) has play/pause and mute buttons; **M** mutes, **H** hides the panel. Change the entry point with `?hook=10` (seconds). Use a different song with `?song=name.mp3` (mp3 beside the HTML). The MP4 export has no audio; add the song in a video editor.

URL options: `?t=21` freezes the frame at 21 s, and `?q=0.5` halves the particle count for slower machines.
After 30 s the wind keeps blowing and the camera keeps a slow orbit, so you can record longer if you want.

## How it works
- **Each sunflower** is 26 ray petals in two interleaved rings of 13 (long pointed petals), 18 green bracts behind the head, and a domed **seed disc** in the centre. A particle stores only *which part and where on it* (u, v). The vertex shader rebuilds the surface every frame, so blooming and wind move whole petals and the shape never scatters.
- **Blooming:** the rays start folded up around the disc inside the green bracts, then open flat (back ring first, front ring next) while the bracts curl back. Flowers sit in rings on the dome (1 + 6 + 10 + 12); the centre blooms first, then each ring outward. Five stay buds and some stay half-open.
- **Colour:** burnt orange at the petal base through amber and gold to sunflower yellow, fine veins along each ray, lighting from each petal's real surface normal. The disc is dark brown with an olive centre and golden outer florets, shaded with the 34/21 Fibonacci spiral pattern.
- **Gift wrap + bow:** a kraft-tan paper cone with a flared, wavy rim and a cream sheet layered over the front, gathered at the neck by a satin golden-yellow ribbon: band, knot, four loops and two swallow-tail ends. The paper unfurls from the bottom around 7–10 s; the bow ties itself and pops open around 14–16 s. Geometry lives at the end of `layout.js` (WRAP_*, BOW_S, `coneR`) and in `buildFoliage` in `particles.js`.
- **Wind:** layered sine waves give each flower its own phase, with gusts, swaying heads and fluttering petal tips.
- **Rendering:** three `THREE.Points` draw calls (flowers, foliage, pollen dust) with custom GLSL. GSAP drives the master 30 s timeline and the camera.

```
src/bouquet/layout.js      composition: RINGS = flower rings on the dome (edit to change the count), leaves, stems, timing
src/bouquet/particles.js   particle generation (typed arrays)
src/shaders/bouquetShaders.js  petal surfaces, bloom, wind, colour, round dots
src/timeline.js            GSAP 30 s story + camera moves
src/exporter.js            WebCodecs H.264 -> MP4 (MediaRecorder fallback)
```
