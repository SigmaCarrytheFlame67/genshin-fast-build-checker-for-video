# Genshin Fast Build Checker for Video

A desktop Chrome or Edge extension that captures short menu sequences from YouTube and Bilibili. It also scans local videos and imports screenshots. Browse the kept frames at full resolution, run optional local English or Simplified Chinese OCR, correct mistakes, and export your selections.

## Install

1. Extract the ZIP to a permanent folder. If you already have the unzipped project, skip this step.
2. Visit `chrome://extensions` or `edge://extensions` in a desktop Chromium 116+ browser. Enable **Developer mode**.
3. Choose **Load unpacked** and select the **extension** folder containing manifest.json. Pin Genshin Fast Build Checker for Video from the browser's extensions menu.

## First capture

1. On a regular youtube.com/watch or bilibili.com/video page, seek just before the build menus. Maximize the available quality and hide comments, captions and overlays. Keep the full player visible. For very fast panels, try 0.5× playback.
2. Click Genshin Fast Build Checker for Video and choose **Start tab scan**. If the video is paused, start playback. A REC badge indicates scanning. Balanced requires a stable screen. Rapid also saves short screens and can retain transitions.
3. Press **Alt+Shift+S** to save the current frame manually, even if paused. Check the extension shortcuts page if the shortcut conflicts.
4. Open Genshin Fast Build Checker for Video again and click **Stop & review**. The gallery opens automatically. A scan also ends when the video finishes, the player leaves view, the tab navigates, two minutes elapse or 120 frames are kept.
5. Click an image for a larger view. Use **Read this frame** or run **Read text** for all visible frames. English mode can help on English videos. Review small digits against the screenshot. Edit the character, page, weapon, artifact set and notes as needed. Changes save locally.
6. Star your picks, choose **Starred**, then **Export ZIP** for the filtered images and builds.json. Export includes editable notes and original machine readings separately. Click **View source** to jump to the approximate second on the original site.

## Local files

Use **Open gallery & local files** from the popup, then **Open file** or drop a browser-playable video or PNG, JPEG or WebP screenshots. For videos the default range is the final minute. Mark start and end in seconds and choose **Scan section**. Keep the gallery visible during playback. Scan multiple sections if the menus occur between rooms. **Keep frame** works while paused. Screenshot imports are numbered in order rather than timed. A local file stays linked only while open.

## Boundaries and privacy

- Experimental. This is a frame picker with optional OCR. It does not verify a build or reliably count unlocked constellations. It may miss a very brief screen, retain a transition, or merge two visually similar pages. Correct OCR suggestions before relying on them. Review warnings are heuristic and cannot catch all errors.
- In tab mode the browser captures the selected tab without audio. Genshin Fast Build Checker for Video uses the player rectangle to crop frames before saving them. Visible overlays inside that area, including usernames and UIDs, may appear. Keep the player stationary and inspect exports before sharing. Protected content can appear black. Use only material you have permission to capture.
- No login, API keys, external OCR service, analytics or developer backend. Saved captures, source links and edits remain in the extension's IndexedDB in this browser profile. Use **Delete scan** to remove them. Exported files remain on disk. Removing the extension can erase its library.
- Permissions cover user-invoked access to the active tab, a video geometry and timestamp probe, tab capture and an offscreen document. There are no permanent website access grants.
- Live browser capture is experimental. The browser gallery was exercised on a local test sequence. The Chrome service worker and stream tests use stand-ins. Live tab capture on YouTube and Bilibili still needs a check on an installed browser.

## Development

The extension needs no build or network during use. Run `node --test` in the project folder with Node 20+. Reload the unpacked extension after edits.

- background.js checks the source and coordinates a user-started scan. capture.js handles the offscreen stream and capture lifecycle.
- core.js produces a weighted spatial map of bright text edges, detects changes by cosine similarity, selects a sharp representative and rejects recent near-duplicates. It also matches OCR labels and dictionary entries.
- store.js holds frame selection, JPEG encoding and local storage. gallery.js handles local videos, filters, editing, OCR and export.
- ocr.js prepares image contrast, runs a packaged WebAssembly worker and joins OCR fragments by vertical alignment. vendor contains dependencies and notices.

The test sequence was created for local QA using menu examples from [this HoYoLAB guide](https://www.hoyolab.com/article/7269771) and a synthetic Chinese panel. The source footage and screenshots are excluded from this distribution. Seven distinct screens were retained from a four-second clip with eight half-second panels including one repeat. This is a fixture result, not an accuracy estimate for live showcases.

Genshin Fast Build Checker for Video is an independent fan tool. Genshin Impact and its game content belong to their respective owners.

## Artifact estimates

Open a frame and expand **Artifact rolls**. Enter a printed roll count under **shown** to preserve it, including zero. For a missing count, verify the total and enter everything except substats under **other**. For example, 105.8% Energy Recharge with 100% from other sources gives an estimated one five-star roll. Use percentage points. Include weapon, ascension, sets, buffs and main stats. Separate flat bonuses from percentage bonuses before calculating HP, ATK or DEF.

The calculator checks combinations of four [five-star roll tiers](https://www.icy-veins.com/genshin-impact/artifacts/14001) with rounding tolerance. Counts include initial lines. They are independent ranges and can conflict across slots. For mixed rarities only use the calculator for isolated five-star contributions. The fallback budget assumes fully leveled equipment and cannot establish individual substats. The Instructor budget assumes four four-star pieces plus a five-star off-piece. JSON exports include the inputs and labeled results for each selected frame. A frame is not automatically linked to other frames of the same character.

Local video supports 1×, 2× and 4× scanning. Faster scans can skip brief panels. Tab capture stops on detected overlapping dialogs or login fields. Some overlays may still be recorded. Check your captures before sharing.
