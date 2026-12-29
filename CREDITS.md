# Asset sources and redistribution

The 3D Studio includes 90 fictional adult women. Each has a separate facial preset, proportions, pigmentation, clothing and hair on a common MakeHuman-derived mesh. The project uses asset data from the collections below. It does not package the MakeHuman application, the raw collections or upstream program code.

## Original face textures

The fifteen adult project-original texture atlases portraits.webp, cinnamon.webp, jasmine.webp, nelum.webp, araliya.webp, lotus.webp, ceylon.webp, manel.webp, olu.webp, sepalika.webp, nilosa.webp, nelia.webp, sayura.webp, suhana.webp and malini.webp each contain six fictional adult portrait textures. All thumbnails in public/previews are renders from the 3D studio.

## Character and wardrobe data

The per-file record in [licenses/sources.json](licenses/sources.json) contains the author, original asset name, collection, source URL, collection page and license for the 54 GLBs and 34 WebP maps, including the original atlases. The project asset inventory in [ASSETS.json](ASSETS.json) also identifies the actual mesh, optional construction, shape names and checksums. The upstream 3D assets and textures listed below were marked CC0. [CC0 1.0 Universal](licenses/CC0.md) permits modification, inclusion in a web app and redistribution of the assets, including commercial use. This does not imply endorsement by an author or a grant of trademark rights.

| Collection | Author or credit | Material used |
| --- | --- | --- |
| [MakeHuman asset data](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data) | MakeHuman project, including Manuel Bastioni, Data Collection AB, Joel Palmius and Jonas Hauquier | HM08 mesh, target offsets, rest skeleton and skin weights |
| [System assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) | MakeHuman team | High-poly eyes, iris textures, lashes, optional reference brow cards, skin maps, ponytail, bob, braid, afro, long hair and shoes05 |
| [Hair 01](https://static.makehumancommunity.org/assets/assetpacks/hair01.html) | Cortu and Margaret Toigo | Strawberry Cloud and curled-under bob |
| [Skins 01](https://static.makehumancommunity.org/assets/assetpacks/skins01.html) | Margaret Toigo | Light skin with natural makeup, color graded for Anika |
| [Dresses 01](https://static.makehumancommunity.org/assets/assetpacks/dress01.html) | Margaret Toigo | Six source cuts, including the shift used as a base for two draped outfits |
| [Shirts 01](https://static.makehumancommunity.org/assets/assetpacks/shirts01.html) | Margaret Toigo | Four tops |
| [Pants 01](https://static.makehumancommunity.org/assets/assetpacks/pants01.html) | Margaret Toigo and Cortu | Wool trousers and denim shorts |
| [Skirts 01](https://static.makehumancommunity.org/assets/assetpacks/skirts01.html) | Margaret Toigo | Two skirts |
| [Suits 01](https://static.makehumancommunity.org/assets/assetpacks/suits01.html) | Margaret Toigo | Three tailored jackets extracted from suits |
| [Shoes 01](https://static.makehumancommunity.org/assets/assetpacks/shoes01.html) | Margaret Toigo | Ballet flats and stiletto booties |

The pack indexes and individual asset headers were used to select the CC0 assets. The runtime uses newly transferred garment deformations, masks, a simplified skeleton, parameter-based animation and procedural components. The fitted textile inserts are derived from HM08 using separate garment coordinates. The four swimwear finishes, four lingerie finishes, four hosiery finishes and six sock finishes are implemented in the shader. The bun, cowl, sleeves, waist trim, belt, sari and osariya drapes and pleats, accessory meshes, sandal construction and slingback details are built into the project. The material generator creates the weave and skin microdetail maps locally. The studio environment is rendered with the Three.js RoomEnvironment and project lighting. Portraits and garment thumbnails were rendered in this studio.

## Fitting tools and additional assets

The crew shirt, resort shirt, Oxford, hooded sweatshirt, overshirt, field jacket, sports shorts and jeans use selected components of the MakeHuman casual suits. Namuhekam supplied the source polo. The tailored blazer, pleated trousers, tailored shorts, chinos and sarong adapt Margaret Toigo source pieces. The low sneakers, lace-ups and loafers use three system shoe meshes. Three short hairstyles use the system hair assets. The source record for each rendered asset is in licenses/sources.json. Additional trims, hood details, shoe laces, collar accessories and fitting adjustments are local project code.

The on-device landmark feature bundles the browser build of [@vladmandic/face-api](https://github.com/vladmandic/face-api), version 1.7.15, together with its tiny face detector and tiny 68-point landmark models. Files, manifests and weights are under src/detector. The build omits the external source map reference. Keep [the MIT notice](licenses/face-api.txt), upstream notices in the code and [the TensorFlow.js Apache 2.0 license](licenses/tensorflow-js.txt) with redistributions. The application loads only the two indicated networks. It uses no identity database, face search, age or gender classifier.

## Software and typefaces

Runtime notices are included in the licenses directory. Distribute the applicable notices with the site or portable copy.

- [Three.js](licenses/three.txt), [React](licenses/react.txt), [React DOM](licenses/react-dom.txt), [Scheduler](licenses/scheduler.txt) and [Zustand](licenses/zustand.txt) carry MIT notices.
- [Lucide React](licenses/lucide-react.txt) contains the icon project notices.
- [Cormorant Garamond](licenses/cormorant-garamond.txt) and [Manrope](licenses/manrope.txt) are bundled locally through Fontsource under SIL Open Font License 1.1.

Development dependencies and their versions appear in package-lock.json. The source licenses above concern the named third-party components. They do not assign a license to the user's project as a whole.
## Maison 7.0 changes

The 7.0 edition reuses the geometry, local surface maps and materials identified above. New code fits the existing hair shells and generated fibers, builds the adjustable pleated lower panels and waistband, adds accessory details, and drives the new poses. The preview images come from the included 3D assets and rig. The 39 additional thumbnails cover 33 poses and six Academy combinations. The existing character and wardrobe assets retain their source licenses. See ASSETS.json for the reviewed file inventory and licenses/ for the included notices.

## Maison 7.1 changes

Nelum and Araliya each contribute six original textures generated for this project using OpenAI image generation. These portraits depict fictional adult women. The new models use manually registered facial landmarks, individual face and body parameters, and the original shared rig. The model picker uses live-engine renders exported by the project’s preview tool. Version 7.1 also updates skin and eye shading, controls for viewing faces, and the footwear editor.

## Maison 7.2 changes

Lotus and Ceylon contain twelve original fictional adult portraits generated for this project with OpenAI image generation. Hand-placed landmarks register them to the shared 3D head mesh. The silhouettes, edited body proportions, hair guides, strand shading and garment fitting operate in the local renderer. The six nursing-inspired fashion looks and twelve hosiery combinations reuse editable mesh pieces. These are digital designs with approximate hair and clothing motion.

## Maison 7.3 changes

The 42 profiles continue to use the shared MakeHuman topology, rig and face maps credited above. The new anatomical sculpt, selective subdivision, iris, skin and hair shaders, layered grooming, fitted bodices, neckline contact and action curves are local code in this project. The 3D views and action thumbnails are direct renderer output. This release adds no external scan, motion capture or streaming dependency.

## Maison 7.4 changes

This edition retains the 42 existing fictional subjects, base mesh, eye maps, licensed wardrobe and local portrait atlases. Profile-specific surface offsets, iris and cornea shading, forehead guides, soft contact shadows and the relaxed wrist adjustment run locally in Three.js. The paired preview uses the two versions of the studio to render the same three profiles. No new third-party scans, identity photos or hosted model services were introduced.

## Maison 8.0 changes

The 42 fictional faces share the MakeHuman-derived base and skeleton credited above. The new geometry fields in `src/headProfiles.ts` use estimates from the project's existing portrait atlases. During authoring, the MediaPipe Face Mesh landmark model from the MediaPipe 0.10.21 Python distribution ran locally via LiteRT. Each tile was sampled at several scales. Predictions were ranked against the project's eye, lip and nose anchors, then registered to the shared face and filtered into a compact displacement field. These are inferred shapes. No 3D scan or biometric measurement was made. The MediaPipe and LiteRT models and runtimes are not shipped with the studio.

The eye treatment, mesh refinement, local shadow estimates, shaped hair ribbons, contact surfaces, fabric tension and neckline shaders run locally. Rebuilding the site only requires the Node dependencies in the lockfile. All preview frames in the release sheets come from MIRÉLLE's WebGL renderer.

## Maison 9.0 changes

The Cinnamon, Jasmine, Nelum, Araliya, Lotus and Ceylon atlases now contain 36 replacement portraits of fictional Sri Lankan adult women, created for this project with OpenAI image generation. The first six profiles in portraits.webp remain. The new facial contours and displacement fields were estimated during authoring from the project portraits using the same local MediaPipe Face Mesh and LiteRT process described above. The app uses the resulting tables. It does not need a hosted character service or the authoring model to run.

The Tokyo wardrobe uses the credited separates plus new procedural pleating presets, sailor collar, piping and scarf geometry. The directional hair guides, contact map, arm limits and lower garment contact code are included as editable TypeScript. The comparison uses 8.0 and 9.0 WebGL renders of the same profile slots. The preview sheets use Inter and Cormorant Garamond under the SIL Open Font License.

## Maison 10.0 changes

The silhouette presets, bind-space deformation, body editor, garment clearance changes and WebGL shading updates are original source changes in this release. The eight shape thumbnails use the existing model, garment and portrait assets rendered by the project. The lookbook uses captures from the studio and the same OFL fonts. Existing attribution and licensing for the base meshes and textures remain in effect.

## Maison 11.0

The per-profile adjustments in `src/faceRatios.ts` were fitted to landmark estimates on the project's existing fictional adult portrait artwork. The registered textures, base meshes and their credits remain as above. The garment projection, new shoulder correction, constrained hair motion and shader changes are project code. Portrait and silhouette thumbnails and the release preview sheets were rendered locally with the studio.

## Maison 12.0

Manel, Olu and Sepalika are three new atlases of six fictional adult Sri Lankan characters each. OpenAI image generation produced the original portrait artwork for this release. The 3D studio uses these as registered textures. No human scan or real person's identity was used for these additions.

Each of the 60 profiles has a fitted facial surface and eyebrow guides. The 468-point face landmark estimates were made during authoring using the same offline landmark workflow credited above. The numerical results are already in the project. The base mesh, skeleton and wardrobe retain their original credits. This edition adds surface detail to the limbs, an expression deformation, length-dependent motion for seven hairstyles, a fitted forehead shadow, and more densely sampled torso clearance. The example looks and preview sheets were made using the local studio.


## Maison 13.0

Nilosa contains six original portrait textures of fictional adult women generated for this project with OpenAI image generation. The current edition aligns these textures with the shared MakeHuman-derived surface using separate facial landmark fields, colour corrections, jaw and lip offsets, and eyebrow guides for each character. Names and backgrounds are fictional. All 66 Maison 13 picker portraits use the studio renderer. The frames in the two Maison 13 preview sheets are WebGL renders made with the camera settings in the matching examples. The boards add titles, labels and layout.

The character assets, archive of earlier example looks, grooming and clothing data retain the credits above. The registered face textures and fitted data are included for offline use. No external inference service is required to run the studio.

## Maison 14.0

Nelia, Sayura and Suhana are original OpenAI image generation atlases of 18 fictional adult women. Their names and appearances were created for this project. Each 512-pixel facial sample has its own registration, colour adjustment, fitted offsets and feature controls. Offline MediaPipe Face Mesh estimates informed the authoring of those fields. The finished offsets are included in the source. The optional personal portrait workflow uses the separately credited local detector.

The four-pose preview and portrait contact sheet show the project's 3D renderer. Additional table, mat and contact geometries are constructed in the source. The new presets continue to use the anatomical base and wardrobe credited above.

## Maison 15.0

The new exposure calibration, guide-based photo projection, material response, hair adjustments and garment deformation use the existing Maison 14 meshes, portrait art and local landmark networks. The sample upload in the comparison sheet is a crop from the project's own fictional adult portrait atlas. The 3D images are captured from the application. No user photograph or user-derived facial patch is bundled.

## Maison 16.0

The six fictional adult portraits in malini.webp were created for this project using OpenAI image generation. Their fitted coordinates, local shape fields, silhouettes and colour probes drive the existing 3D rig. The picker and comparison sheet use renders of the project in WebGL 2. The before views were rendered with Maison 15.0 at matching camera settings. No user reference photos or sample uploads are in this release. See licenses/sources.json for the individual asset credits.


## Maison 22.0

The six designs in the Ideas panel reuse the credited garment meshes above. Their surface layouts, repeating motifs, thread grid, fitted pleats and secondary motion are implemented in this source tree. The preview sheet and the silent motion preview were rendered with the local studio, using the same characters, garment data and motion controls as the app. The preview captions use Cormorant Garamond and DM Sans. No external motion clips or music are required.

## Maison 23.0

Sereni (sereni.webp) contains six newly generated fictional Sri Lankan women aged 26–32. The portraits were created with OpenAI image generation. Local authoring used face landmarks from MediaPipe Face Mesh to derive eye, lip, brow and silhouette coordinates and per-profile deformation fields. MediaPipe is not included or required at runtime. The new profiles share the existing credited body topology, hairstyles and wardrobe meshes. Kamakura, Sapporo, Kyoto, Kanazawa, Nara and Hakodate are original outfit combinations for adult models. The preview sheet shows renders from the project.
