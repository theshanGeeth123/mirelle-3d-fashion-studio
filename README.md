# MIRÉLLE Maison 23.0

[සිංහල උපදෙස්](START-HERE.md) · [Studio preview](previews/MIRELLE-Maison-23.0-Preview.jpg) · [Verification](VERIFICATION.md)

A desktop-first React and Three.js fitting studio with 96 fictional adult women, 12 hairstyles, 64 wardrobe pieces and 59 poses and actions. The studio and Outfit Lab use the same wardrobe and fitting system. All model assets and fonts are in this folder.

## Quick launch

Extract the complete ZIP. On Windows with Node.js 22.12+ or Node.js 24 installed, double-click **START-WINDOWS.cmd**. The launcher verifies the asset files, creates **portable/MIRELLE-Maison.html** and opens it in the default browser. Subsequent visits can open that HTML directly. No npm installation, sign-in or service is needed for this route.

On macOS or Linux, run the following command in the directory containing package.json and then open **portable/MIRELLE-Maison.html** in a browser.

```sh
node tools/quick-open.mjs
```

The view works best in a current desktop browser with WebGL 2 and hardware acceleration. Use **Auto** on a laptop or try **Detail** and **Ultra** for a closer view. The software renderer has simpler lighting and fabric shading. A reduced-motion device can start motion explicitly with **Poses → Play full body**.

## Try the new collection

1. Open **My Avatar → New** for Senali, Nelum, Manudi, Keshini, Ranuli and Thivya. Their individual portraits, 3D relief, hair and measurements are editable. The Sri Lanka filter now includes 90 profiles.
2. In **Collections → Sri Lanka → School**, choose **Maroon house**. Change the tie, cut, socks and shoes on the equipped pieces. The three previous colourways are kept as import IDs so saved work retains its original colours.
3. Open **Collections → Tokyo** for 12 Japanese school uniform designs for adult models. The six new cards come first. Use **Outfit Lab → Tokyo** to edit each piece separately. Choose **Replace outfit** to start from a full set. Use **Apply to model** to commit the draft to your active model.
4. Open **Poses → Floor → Mat stretch**, then try **Mirror**. Drag to inspect the palm and heel contacts from the side. **Stand up** returns to the standing editor.
5. Use **Import look JSON** to open the seven full examples in [examples/Maison-23](examples/Maison-23). The third file opens Manudi wearing Kyoto in the mirrored stretch.

## Make a dress

1. Choose a model, then select **Design a dress** in the header. The editor starts with the current supported dress or an editable gown and keeps compatible footwear and accessories. The studio state stays unchanged while the draft is open.
2. In **Ideas**, try Lotus dusk, Rosewood, After hours, Porcelain, Blue iris or Cinnamon. These load the complete recipe. In **Shape**, selecting a different cut carries the dyes and embroidery across to the new silhouette. Sleeve and neckline controls appear on compatible cuts.
3. Set the shape, length, asymmetric slope, flare, fold depth and fold count. Under **Fabric**, choose material, panel layout, base pattern, lustre, sash, edge and colours. The three colour chips open the exact colour selector. Use the name under a chip to assign the small palette to it.
4. In **Stitch**, select **Draw a motif**. Start a stroke on a blank cell to paint or on a filled one to erase. With **Mirror** active, each stroke also changes the opposite column. Keyboard users can focus a cell and press Space. Adjust placement, repeat count and thread opacity. A panel colour is visible when a split or gradient layout uses it.
5. Use **Piece** to inspect the dress alone, **Outfit** to arrange the outfit, or **Try on** to view it on the figure. The **Fitting** tab lets you preview a pose or another model. Return to **Edit** to continue. If a piece is locked, unlock it from **Contents** before replacing it.
6. **Save piece** saves the selected item for later use. **Save design** saves the whole outfit in this browser. **Apply to model** sends the assembled outfit to the active Studio model, independent of the model used to preview it. **Undo** in the main header reverts the application.

You can also start in **Outfit Lab → New outfit → Design a dress**. Add footwear, socks and accessories separately. The six files in [examples/Maison-22](examples/Maison-22) can be opened using the Lab's **Load outfit file** button. These are reusable outfit files, independent of the model. A separate **Save Look** in Studio records the complete look.

## Movement

**Poses → Body movement → Play full body** starts a 26-second sequence, with sides exchanged on the next pass. Movement can also be previewed individually with **Weight shift**, **Soft turn**, **Hands together** and **Small step**. Adjust strength to taste. **Still** preserves the current pose, while **Idle behaviour → Off** also disables the expression sequence. The default expression uses a relaxed gaze and a soft closed-mouth smile. **Laugh** requires explicit selection. Sitting, lying, fitting and action clips suppress incompatible standing gestures.

The floor and table poses use a second contact pass after the seat height is measured. It solves shoulder, elbow and wrist placement against the support plane and calibrates foot height from each shoe, including attached heels and sandal soles. The seated cloth pass samples the upper surface of both thighs and knees. The floor and table thumbnails were regenerated from the posed characters.

## Saving and compatibility

Designs are local to the browser and origin. Use **Download outfit** to move a design to another browser or to keep a backup before clearing storage. A new file path may have its own browser storage. The full project includes a local optional portrait fitting tool. Keep personal look backups private, as they may contain face data.

This edition uses the women’s collection. Older compatible women's profiles and outfits can be imported. Unsupported character identities are excluded. If the previously active private record is retired, the app resumes a compatible public session and leaves the retired private record in storage. Older expression choices that no longer exist fall back to Natural. Keep your original project for any archived material.

The dress editor works from six fitted 3D blocks. It does not generate arbitrary new meshes or production sewing patterns. The fabric model combines skinned geometry, body clearance, seated corrections, secondary motion and procedural materials. Very large simultaneous changes to measurements, pose, hem and accessories can still intersect. Check important fits from the front, side and back at full quality.

## Run or edit the React source

Use Node.js 22.12+ or 24. A fresh dependency installation needs access to the npm registry or a populated cache.

```sh
npm ci
npm run dev -- --open
```

```sh
npm run validate
npm test
npm run build
npm run offline
```

The build type-checks the application and tests and creates **dist**. The offline command also rebuilds the bundled runtime and expands the standalone HTML. If canonical assets intentionally change, review them and update the manifest with `npm run validate -- --write`.

Browser regression tests require an available Playwright Chromium install or a compatible executable specified by **CHROMIUM_PATH**. Run `npm run test:browser -- -g "Maison 23"` after building. Set **TEST_PORTABLE=1** to test the local HTML or **DIST_TEST=1** to route a test origin to dist. The tests run one browser worker per invocation. **SOFTWARE_GL=1** enables SwiftShader on a headless machine.

The dress controls, editable design schema and materials live in **src/DressDesigner.tsx**, **src/dress.ts** and **src/embroidery.ts**. Geometry and secondary motion are in **src/character.ts**, **src/support.ts**, **src/lap.ts** and **src/seatedCloth.ts**. Movement timing, pose targets and face performance are in **src/living.ts**, **src/rig.ts** and **src/behaviour.ts**. Software preview support is in **src/software.ts**.

See [CREDITS.md](CREDITS.md), [licenses](licenses) and [ASSETS.json](ASSETS.json) for the asset manifest and notices.

