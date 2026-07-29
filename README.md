## SAMESAME

A simple HTML and JS game about drawing identical pictures. The game works like this:

* A random topic is drawn from a number of different wordlists
* 2 keywords are chosen from an adjective and noun list: for example, a spiky lion, floating cube or loud skyscraper
* There are two rectangular drawing areas side by side
* The player has 1 minute to draw identical pictures
* The player is scored based on the complexity of the drawing, multiplied by how close they are together
* Complexity uses the weaker of the two drawings: voids + skeleton junctions + skeleton length + thinness (perimeter/√area) — solid blobs score low
* Similarity is the average of Chamfer matching and blurred IoU (after crop/center/scale)
* Finishing early adds a bonus multiplier (up to ×1.75)

The game is a score attack with a **local daily leaderboard** (this browser only). Each saved run stores the prompt and ASCII text versions of both drawings.

# tech stack

Uses SolidJS for reactivity, and canvas for drawing.

Styling is in a handdrawn style using rough textures and a monospace font. Styling should be minimal.

# Deployment

Static site — build with `npm run build`, host the `dist` folder (e.g. Cloudflare Pages, GitHub Pages, or any static host).

The app is a **PWA**: installable offline cache, version footer (`package.json` → build), and an **update available** banner when a new deploy is waiting (tap reload).

## Cloudflare Pages

In **Settings → Builds & deployments**:

| Setting | Value |
|--------|--------|
| Root directory | *(leave empty / `/`)* — **not** `dist` |
| Build command | `npm run build` |
| Build output directory | `dist` |

`dist` is created by the build; it is not in the git repo. Setting **Root directory** to `dist` makes Cloudflare fail with “root directory not found”.

