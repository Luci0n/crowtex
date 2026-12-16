# Procedural algorithms in CrowTex

[Script map](scripts.md) · [Architecture](architecture.md) · [Visual testing](testing.md)

A preset is a recipe. Its layout establishes the structure, its seed chooses variations and its parameters control the shapes and surface response. A generator can use several techniques at once. For example, a window combines geometric boundaries, a pane layout, patterns inside each pane and material channels for lighting.

## How to read a generator

```mermaid
flowchart TD
    Input["Recipe, seed and resolution"] --> Fields["Wrapped fields<br/>Continuous variation"]
    Input --> Shapes["Local coordinates<br/>Cells, borders and profiles"]
    Input --> Ink["Prepared masks<br/>Branches, cracks and paint"]
    Fields --> Sample["Sample the base material"]
    Shapes --> Sample
    Ink --> Sample
    Sample --> Layers["Apply layer masks and blends"]
    Layers --> Color["RGBA<br/>Color and coverage"]
    Layers --> Surface["Surface buffers<br/>Relief and material response"]
    Color --> FX["Palette and dithering"]
    Surface --> Maps["Height, normals and roughness"]
    FX --> Preview["Lit preview"]
    Maps --> Preview
```

This diagram follows a generated material with surface buffers enabled. Each branch is optional. Start at [makeProcedural](../src/engine/generate.js) to see which inputs a material actually uses. Some generators prepare an entire image before the pixel loop. Others evaluate a formula at each sample.

## Randomness, scale and seamless fields

**Coordinate hashing.** [hash2](../src/engine/math.js) mixes integer coordinates and a salt into a value between 0 and 1. Using a brick's column and row gives the whole brick a stable variation. Using pixel coordinates would produce grain. Different salts let the same brick choose its color and wear independently. Sampling a cell does not require generating all preceding cells.

**Periodic value noise.** [periodicField](../src/engine/math.js) fills a seeded grid with scalar values. It wraps the normalized coordinates, finds four neighboring samples, then interpolates along both axes with the cubic weight `t²(3 − 2t)`. The last cell interpolates back toward the first. This is value noise. There are no gradient vectors at the lattice points.

For example, evaluate this in the editor's developer console. The quarter-tile offsets below are exactly representable in binary.

```js
const field = periodicField(8241, 8, 4)
console.log(field(0.25, 0.5), field(1.25, 0.5), field(0.25, -0.5))
```

All three results should agree. A seamless field alone cannot guarantee a seamless material. Any additional distortion, cell lookup or mask must respect the same period. A framed door or cutout plant can intentionally have a boundary.

**Multiple scales and coordinate warping.** [generate.js](../src/engine/generate.js) creates fields at different frequencies. Broad fields vary tone across a surface. Finer fields add grain. Sampling a regular pattern at a displaced coordinate bends its lines. In [surfaces.js](../src/engine/surfaces.js), the sandstone branch perturbs the phase of repeated bands to form strata. Increasing the frequency adds bands, while stronger distortion makes them wander.

## Cells, distances and repeated structures

| Technique | Where to look | How it produces the visible detail |
| --- | --- | --- |
| Cell coordinates | [patternCell](../src/engine/surfaces.js) | Split a point into a cell ID and local position. Offset rows for staggered courses or change the local axes for herringbone. Use the ID for piece variation and the local position for joints. |
| Voronoi-style partition | [patternCell and advancedPixel](../src/engine/surfaces.js) | Search wrapped neighboring centers. The nearest owns the sample. When the runner-up is almost as close, the sample is near a joint. The distance difference estimates the seam width. |
| Rotated ellipse sampling | [makeAggregateSampler](../src/engine/generate.js) | Seed a center, radii, rotation, tone and rise in each grid cell. Evaluate the surrounding 3 × 3 cells so a stone can extend across its cell boundary without a square clipping edge. |
| Profile and overlap | [Roof branch](../src/engine/generate.js) | Sample an overlapping course and a cross-section along each column. A shingle's lower lip covers the next course. Recessing every edge equally would make it read as a tile. |
| Interlaced wires | [Fence branch](../src/engine/surfaces.js) | Evaluate staggered wire paths with rounded profiles. The strands exchange depth at bends. Expanded sheet uses solid bridges instead. |
| Wave interference | [Water branch](../src/engine/surfaces.js) | Combine two distorted waves at weights 0.56 and 0.44. Where their values nearly coincide, the caustic mask brightens. High crests can also collect foam. This is a procedural approximation of light patterns. |

**Try it.** Compare a random stone layout with exposed aggregate. The first divides the entire domain among neighbors. The second places individual inclusions in a continuous base. Check height as well as color to see the difference.

## Doors, windows and glass

[doorConfig, prepareDoor and doorPixel](../src/engine/doors.js) separate layout choices and prepared dimensions from individual samples. [windowConfig and windowPixel](../src/engine/windows.js) perform the corresponding work for windows. Distances to boundaries determine which region a sample belongs to and where its profile rises or falls. [architecture.js](../src/engine/architecture.js) supplies the wall, frame and glazing responses shared by both.

**Stained glass.** In [windows.js](../src/engine/windows.js), trace the decisions around `stainedFan`, `stainedSidelight` and `stainedPanel`. A fan uses the arch and its spokes. A sidelight has its own narrow bounds. The main panel gets its own width, height and anchor. If a flower looks squeezed on one layout, check the local bounds and bar positions before changing the shared flower shape.

**Fracture.** [makeGlassFracture](../src/engine/glass.js) builds separate arrays for crack lines, edge direction and facet variation. The selected model determines what happens between the lines.

```mermaid
flowchart LR
    Choice{"Glass layout"} --> Impact["Cracked"]
    Choice --> Hole["Broken"]
    Choice --> Temper["Tempered"]
    Impact --> Rays["Uneven radial paths<br/>and an impact core"]
    Hole --> Segments["Primary fractures<br/>then connecting breaks"]
    Segments --> Gap["Remove bounded pieces<br/>using a gap mask"]
    Temper --> Cells["Dense neighboring cells<br/>with facet variation"]
```

For an impact, the code divides a full turn using unequal seeded weights and varies ray length. For a broken pane, later fractures meet existing paths and released regions follow fracture boundaries. A missing piece needs coverage information as well as a dark line. Tempered glass uses a separate cellular model. These models reproduce visual cues and do not calculate physical stresses.

**Try it.** Keep the seed and nonzero impact strength fixed. Switch between the three layouts and inspect opacity, then rotate the environment in 3D. If a hole stays opaque, inspect the gap and alpha paths. If intact facets look uniformly lit, inspect normals and roughness. Baked highlights from `makeGlassBake` stay in the texture as the camera moves.

## Plants, fabric and fine detail

**Grass and leaf litter.** [makeGrassTerrain](../src/engine/plants.js) combines a ground field with individually placed blades. The generator accumulates canopy occlusion separately and blurs it twice with wrapping. This softens shadows while keeping blade edges sharp. [makeTerrainStamps](../src/engine/plants.js) uses leaf-local coordinates for the silhouette, fold, midrib and secondary veins.

**Upright plants.** [makeFoliageCard](../src/engine/plants.js) draws articulated parts on a transparent canvas. Some flower elements advance by the golden angle `π(3 − √5)`, approximately 137.5° per step. With a changing radius, successive elements fill gaps instead of lining up in spokes. The [plant contact pass](../src/engine/generate.js) compares nearby heights and ignores empty texels to avoid a shadow outline around the cutout.

**Weaving and lace.** The [basic fabric branch](../src/engine/surfaces.js) tracks crossing threads and combines multiple samples when a thread spans very few pixels. [fabricYarnCoverage](../src/engine/fabric.js) integrates coverage over a pixel footprint. This lets a fine sheer curtain retain partial opacity when a single point sample could miss a thread entirely.

**Persian carpets.** In [fabric.js](../src/engine/fabric.js), follow `carpetDeformation` and `persianCarpetPixel` for waves, borders, field and fringe. Follow `carpetFieldMotif`, `carpetLeaf` and `carpetRosette` for the shapes within the field. Change the motif to alter the drawing. Change the coordinate transform to alter its placement.

## Masks, marks and weathering

- [Road paint](../src/engine/roads.js) and [decals](../src/engine/decals.js) prepare coverage masks. The generator samples these masks when composing a pixel. Graffiti uses glyph data from [marker-font.js](../marker-font.js).
- [makeScratchMask](../src/engine/layers.js) draws segmented strokes with a heading, length, width and taper. Scattered scratches vary the heading. The taper reduces width toward both ends. Inspect the mask first if scratches look like parallel stripes.
- [geometryLayerSampler and structuralEdgeSampler](../src/engine/layers.js) use the bare material as a reference. Convex and cavity masks compare local relief. Structural wear looks for a lower neighbor from the raised side and rejects weak differences so ordinary grain does not become a worn edge.
- [Layer composition](../src/engine/generate.js) combines the selected pattern, mask and blend settings. A missing effect can come from a zero mask even if the pattern is visible elsewhere.

## From surface samples to shading

[makeSurfaceBuffers](../src/engine/math.js) allocates floating-point height and roughness plus byte arrays for metallic, emission, thickness and material ID. Color travels separately. That separation allows a palette change to preserve the original surface gradients.

| Result | Computation | What to inspect |
| --- | --- | --- |
| Normals | [createMaps](../src/engine/maps.js) uses a 3 × 3 Sobel gradient, scales the slopes and normalizes the vector. DirectX mode reverses the green component's direction. | A flat opaque region should be near RGB (128, 128, 255). Inspect a bevel to check the direction. |
| Roughness | The same function uses supplied roughness when available and otherwise estimates it from luminance and slope. Variation, bias and inversion adjust the result. | A reflection that looks blurry on a flat normal can come from roughness. |
| Occlusion map | [sampleScalar](../src/editor/maps.js) compares height with two blurred neighborhoods and combines cavity shading with available contact shadows. Transparent pixels receive white. | Check an inset frame. This map is separate from [mesh AO](../src/preview/lighting.js) in the preview. |
| Displacement | [Map calibration](../src/engine/maps.js) relates the encoded height range to material dimensions when available. [displaceMesh](../src/preview/geometry.js) samples relief on the mesh. | Compare the silhouette with the height field. Mesh resolution limits the smallest displaced features. |
| Color reduction | [process](../src/engine/processing.js) supports nearest palette matching, ordered thresholds such as Bayer and error diffusion such as Floyd–Steinberg and Atkinson. | Ordered thresholds repeat in a grid. Diffusion passes residual color error to later samples, so scan order matters. |

## Checking a change

Keep the seed and layout fixed. Change one parameter, compare at 512 and 2048 pixels, then view a 3 × 3 repetition for tiling materials. Compare the same physical region at both sizes. Fine fibers may average together at 512, but a main seam should stay in place. Use the [testing guide](testing.md) for browser checks and catalog review.
