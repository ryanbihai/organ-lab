# Modeling brief template · 建模提示词模板

Copy this into the PR / issue description before coding a new organ (or a major rework). Fill in
numbers, not adjectives — the brief is the contract the code is reviewed against.

```markdown
# <Organ name> · <organ id> — modeling brief

## 1. References
- Public-domain plates: <Gray's Anatomy plate numbers / Wikimedia links>
- Modern reference photos / diagrams: <links>
- Key anatomical facts this model must get right: <bullets>

## 2. Shape breakdown (SDF masses, organ-local coordinates, +X = viewer right, +Y = up, +Z = front)

| Part | Primitive | Center | Radii / endpoints | Blend k | Colour |
|---|---|---|---|---|---|
| Main body | ellipsoid | (0, 0, 0) | (0.50, 0.80, 0.44) | — | #f28e7a |
| Upper pole | round cone | (0.0, 0.4, 0) → (0.05, 0.9, 0) | r 0.40 → 0.20 | 0.18 | #f6a08c |
| Groove | subtract ellipsoid | … | … | 0.08 | — |

## 3. Swept tubes (Catmull-Rom, radii refined later in the brief)

| Name | Control points (x,y,z) | Radii | Bump / folds | Cut ends | Colour |
|---|---|---|---|---|---|
| main duct | (…), (…), (…) | 0.06 → 0.03 | none | end cap | #f6d6a8 |
| vessel | … | … | wallBump | start+end | #ee6a56 |

## 4. Surface detail
- Surface noise / folds: e.g. `0.02 * (fbm(x*3, y*3, z*3) − 0.5)` (keep amplitude < 0.4 × voxel size)
- Projected details (vessels / fat / ligaments): control points + radii
- Cut-face rings: rim colour / lumen colour

## 5. Palette (hex) and colour function notes
- Body top → bottom gradient: #… → #…
- Cavity darkening: …

## 6. Bounding box & voxel size
- min (−1.0, −0.8, −0.5), max (1.0, 0.9, 0.5), voxel step 0.030 → target ≈ 120 k triangles, build < 2 s

## 7. Anchors (organ-local, snapped to nearest front-facing surface vertex)
| id | name | p | n (optional) |
|---|---|---|---|
| head | 胰头 | (−0.9, −0.2, 0.1) | — |
| body | 胰体 | (0.0, 0.1, 0.15) | — |
| tail | 胰尾 | (1.0, 0.25, 0.1) | — |

## 8. Optional: mechanism effect & portrait hero
- Effect: none / flow / beat / supply / smoke / scanSweep / new: …
- Portrait hero direction: e.g. `[0.0, 0.12, 1.0]`

## 9. Acceptance checklist
- [ ] front / back / left34 / right34 / top / close render without artefacts or holes
- [ ] cut ends show wall ring + dark lumen
- [ ] palette and matte soft-vinyl look match neighbouring organs
- [ ] anchors land on the intended structures (`?anchors=1&labels=1`)
- [ ] `npm run prebake` + `npm run build` pass, 0 console errors
- [ ] triangles ≤ 250 k, Node build time ≤ 2 s
```