# Contributing to Organ Lab

Thanks for helping make Organ Lab better! Whether you fix a typo, add an anchor, improve an
organ's anatomy or contribute a brand-new organ — every PR is welcome.

## Ways to contribute

| I want to… | Start here |
|---|---|
| Report a bug / visual glitch | Open an issue → **Bug report** template (include organ id, view, URL params, screenshot) |
| Request a new organ or improvement | Open an issue → **Organ request** template (references welcome!) |
| Add / fix an anchor or label | Edit the `anchors` array in `src/organ-lab/organs/<id>.js` |
| Improve an organ's shape | See [docs/ADDING_AN_ORGAN.md](docs/ADDING_AN_ORGAN.md) § Improving an existing organ |
| Add a new organ | See [docs/ADDING_AN_ORGAN.md](docs/ADDING_AN_ORGAN.md) |
| Improve an effect, camera or tooling | `src/organ-lab/effects.js`, `portrait.js`, `overlay.js`, `scripts/` |
| Translate docs / labels | `README*.md`, `docs/`, label names |

## Development setup

```bash
git clone https://github.com/ryanbihai/organ-lab.git
cd organ-lab
npm install
npm run prebake     # builds public/organ-lab/prebaked/organs.bin (git-ignored, ~20 s)
npm run dev         # http://127.0.0.1:5173/
npm run build       # verify production build
```

- Node 20+ (tested on Node 22), WebGL2 browser.
- Python 3.10+ with `playwright` (+ `pillow`) only needed for screenshot/export scripts.
- **Always run `npm run prebake` after editing anything under `src/organ-lab/organs/` or
  `heart/`** — otherwise the page keeps serving the old baked geometry (the file is not committed;
  clear it to test the fallback path: delete `public/organ-lab/prebaked/` and reload).

## Project conventions

- **Language**: ES modules, no TypeScript, no bundler-specific syntax. Comments may be Chinese or
  English; user-facing label names are Chinese (English translations welcome in `anchor.name` via a
  future i18n layer — don't break existing ids).
- **Organ module contract** (`src/organ-lab/organs/<id>.js` default export):
  ```js
  export default {
    id: 'stomach', name: '胃', en: 'STOMACH', detail: '…',
    anchors: [{ id: 'body', name: '胃体', p: [0.34, 0.30, 0.47] }, …], // optional n: [0,0,-1] for back-facing
    build() { const g = new THREE.Group(); /* addSweep / sdfMesh / … */ return g; },
  };
  ```
  Register new organs in `src/organ-lab/organs/index.js` (keep head-to-toe order).
- **Anchor coordinates** are in organ-local space and get snapped to the nearest surface vertex
  (optionally filtered by facing direction `n`, default front `+Z`). Put `p` near the intended
  surface point, then verify with `?anchors=1&labels=1&view=front` and `getAnchors()`.
- **Style A**: matte soft-vinyl look — rounded forms, coral/cream palette, vertex painting,
  cut ends closed with wall ring + dark lumen (`cutStart` / `cutEnd`). Match the visual density of
  neighbouring organs (see the triangle budgets in README; keep new organs ≤ ~250 k triangles).
- **Determinism**: animations must stay pure functions of `t` (no `Math.random()`, no wall-clock
  time). Particles use index-based phases.
- **No new dependencies** without discussion in an issue first.

## PR checklist

- [ ] `npm run prebake` succeeds; `npm run build` succeeds
- [ ] `npm run dev` opens the organ with **0 console / page errors**
- [ ] Screenshots attached (front, back, ¾ view, optional hero portrait) — use
      `python scripts/shot_organ.py --organs <id> --views front left34 back top --no-sheets`
- [ ] No `public/organ-lab/prebaked/`, `dist/`, `exports/`, `node_modules/` committed
- [ ] New organ registered in `organs/index.js`; README organ table updated (tris/anchors)
- [ ] If you added an effect or anchor, mention it in the PR description

## Reporting issues

Please include: organ id(s), URL parameters, browser / OS, what you expected vs. saw, and a
screenshot or `state()` output if relevant. For anatomical corrections, references (public-domain
plates, textbook names, sketches) are gold.

## Code of conduct

By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

By contributing you agree that your contributions are licensed under the MIT license (code) and
CC BY 4.0 (model content / documentation / images), as described in [LICENSE-ASSETS.md](LICENSE-ASSETS.md).