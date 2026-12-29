# Maison 23.0 | Release checks

The studio was exercised on Linux using Node.js 24 and Chromium. The images in [the preview](previews/MIRELLE-Maison-23.0-Preview.jpg) were rendered from the studio's actual 3D geometry. The first two frames compare versions 22 and 23 with the same mirrored Mat stretch, model, dress, heels and camera.

## Checks completed

- The asset validator found 96 studio profiles, 64 pieces, 54 GLB files, 39 textures and 314 previews. TypeScript and the production build passed. The offline builder embedded 407 assets with the runtime, fonts and notices.
- All 95 automated tests had a passing result across the main and focused runs. After updating the expected profile list and preserving old uniform colour IDs, the 13-test studio rerun passed, including the two previously failing cases. A separate 23-test run covered portrait fit, dresses and the new seated-pose checks.
- Three end-to-end browser flows passed against the offline HTML in Chromium compatibility mode. They cover the wardrobe, an independent Outfit Lab draft, returning to the same model, selecting Senali, a single Sri Lankan school card, 12 Tokyo cards, Mat stretch, Mirror, Table edge, Stand up and importing the Kyoto example.
- Separate WebGL renders used Chromium with software graphics acceleration. The in-app previews include all 16 revised table and floor poses, the six new adult profiles and the six new uniform sets.

## What the pose checks cover

The tests exercise all eight table and eight floor poses in both directions on the reference profile. Four more profiles repeat five poses in both directions. These 72 cases cover heels, loafers, trainers, sandals and bare feet. They check limb lengths, ankle separation, hand direction and hand or shoe clearance where that limb supports the pose. A return to standing checks the shoulder reset. The free wrist on selected table poses is tested against an expected position over the lap.

The contact system samples fitted meshes. The garment solver follows the thighs and knees and allows fabric to bridge them. These checks do not exhaust all body edits, cloth layers or camera angles. Very extreme combinations can still produce minor intersections. Rendering speed depends on the device. The Windows command file invokes the tested Node launcher, but Windows itself was not used for this verification.

## Repeat the checks

Run `npm ci`, `npm run validate`, `npm run build` and `npm test` in the extracted project. Use `npm run offline` to regenerate the portable build after edits. For browser setup and the development workflow see [README.md](README.md).

To inspect the original problem, open **Poses → Floor → Mat stretch** and select **Mirror**. Rotate to a side view to see the palm and heel. Switch to **Table → Table turn** to inspect the hand resting on the thigh. Choose **Stand up** to return to the original fitting view.

