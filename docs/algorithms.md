# Procedural algorithms in CrowTex

[Script map](scripts.md) Â· [Architecture](architecture.md) Â· [Visual testing](testing.md)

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

**Periodic value noise.** [periodicField](../src/engine/math.js) fills a seeded grid with scalar values. It wraps the normalized coordinates, finds four neighboring samples, then interpolates along both axes with the cubic weight `tÂ²(3 âˆ’ 2t)`. The last cell interpolates back toward the first. This is value noise. There are no gradient vectors at the lattice points.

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
| Brick courses | [clayBrick](../src/engine/surfaces.js) | Measure joint widths relative to the short side of each brick. Round corners before adding chips. Mortar recess shapes the height map, while clay pores and wire cuts add detail to the normals. |
| Sawn timber | [Wood branch](../src/engine/generate.js) | Vary the distance to the heart of the log along the board to draw nested growth rings. Knots bend the nearby grain. Cupping changes the plank profile and oil changes roughness. |
| Wall joinery | [panelProfile](../src/engine/surfaces.js) | Use distance from the panel edge to shape the frame, bead and center. Grain follows the rails. Fasteners have a recessed slot and a metallic mask. |
| Voronoi-style partition | [patternCell and advancedPixel](../src/engine/surfaces.js) | Search wrapped neighboring centers. The nearest owns the sample. When the runner-up is almost as close, the sample is near a joint. The distance difference estimates the seam width. |
| Rotated ellipse sampling | [makeAggregateSampler](../src/engine/generate.js) | Seed a center, radii, rotation, tone and rise in each grid cell. Evaluate the surrounding 3 Ã— 3 cells so a stone can extend across its cell boundary without a square clipping edge. |
| Profile and overlap | [Roof branch](../src/engine/generate.js) | Sample an overlapping course and a cross-section along each column. A shingle's lower lip covers the next course. Recessing every edge equally would make it read as a tile. |
| Interlaced wires | [Fence branch](../src/engine/surfaces.js) | Evaluate staggered wire paths with rounded profiles. The strands exchange depth at bends. Expanded sheet uses solid bridges instead. |
| Directional wave spectrum | [Water sampler](../src/engine/surfaces.js) | Two inverse FFTs turn seeded wave amplitudes and phases into a periodic height field and horizontal compression. Integer spatial frequencies tile seamlessly, and integer time harmonics close the animation loop. Compression helps place whitecaps. Rain and caustics can be enabled together on any layout. Rain adds expanding impact waves to the underlying swell, with a quieter swell on the rain layout. Shallow caustics use an extra inverse FFT to project light from the low-frequency slopes of the same waves. The projected light changes color only. |

**Try it.** Compare a random stone layout with exposed aggregate. The first divides the entire domain among neighbors. The second places individual inclusions in a continuous base. Check height as well as color to see the difference.

## Concrete, plaster and stucco

[The mineral sampler](../src/engine/generate.js) combines periodic fields at several scales. Broad fields control staining and where the finish releases. Finer fields break up the exposed edges, add pores and roughen the substrate. The last sand layer fades in above 384 pixels. The Surface relief slider scales the height of the finish before layers are applied, so adjusting it leaves the color unchanged.

- Concrete panel joints follow the repeat counts. Four recessed ties sit inside each panel. Board formwork transfers grain and knots from individual boards. Honed stone stays nearly flush while exposed aggregate rises above the binder.
- Venetian plaster and limewash accumulate overlapping curved trowel strokes. Skip trowel flattens the high spots. Dragged stucco uses elongated grooves.
- Peeling paint reveals a primer rim and an undercoat. Exposed brick uses the brick face as its reference height. Plaster thickness raises the intact coat and mortar depth lowers the joints independently. The loss mask blends between them. Cracks subdivide a seeded path into irregular segments. Smaller branches share a vertex with their parent. The renderer interpolates crack width between vertices and filters both edges to retain hairlines in a reduced preview. The sampler bins strokes and cracks across tile boundaries so workers can reconstruct them independently.

## Wallpaper

[wallpaperInk](../src/engine/surfaces.js) returns separate ink and accent masks in repeating print coordinates. Curved stems and tapered leaves form the botanical designs. Staggered rows overlap in the Deco fan. The print mask controls embossing and sheen independently of the paper fibers, seams, fading and damp stains. The three shape sliders use a shared 0 to 100 scale so switching layouts preserves their relative values. For discrete shapes the editor converts that scale into counts such as petals and rays. Print offsets move the design independently of the paper seams.

The optional Motif overprint has its own position and size. The sampler wraps the distance to the stamp center in both axes before drawing the silhouette, so a stamp at the corner joins across four tiles. Try a pearl at the center of Ogee trellis or a leaf cluster at the corners. Plain stripes only need a horizontal repeat. Adding an overprint enables vertical repeats as well.

## Mechanical surfaces

[makeMechanicalSampler](../src/engine/mechanical.js) measures each part in units of the shorter side of a module. A circular dial keeps its proportions on a rectangular panel. Repeated angular sectors form gear teeth and swept vanes. Cable sleeves use two crossing waves whose contrast fades when the weave is too fine to resolve.

Each part has a signed distance to its edge. The sampler uses that distance to blend the part into the housing over roughly one pixel. The same coverage drives color, relief, metalness and roughness. Broad profiles drive displacement while small grooves add normal detail. Grille, honeycomb and turbine openings can also write transparency.

**Try it.** Choose Marine instrument and adjust Reading under Parts. Switch to Boiler pressure dials and raise Part variation under Grid to vary the needles across the panel. On Emergency switchboard, Active share sets the probability that each switch is on. Indicator power changes emission without moving the switches.

### Circuit boards

Choose **Mechanical surfaces â†’ Presets â†’ Circuit boards**. Start from a device preset or select **PCB Â· Blank circuit board** in Layout. Open **Arrange board** to split, resize, merge or swap regions. The **Component** tab assigns a footprint to the selected region. For example, replace a slot bank with two relays, or turn a header and change its pin count. Bare board leaves room for traces. Layout edits and per-part overrides travel with the project.

[The PCB generator](../src/engine/circuit.js) draws the entire board in one coordinate system. Each region sizes a package or bank of parts. The generator reserves the occupied footprints, then fills clear spaces with small transistor packages and banks of resistors and capacitors. Passive density controls how many placements it tries. Each lead registers its solder pad position and outward direction. The router pairs nearby facing pads, leaves each pad perpendicularly and uses 45-degree bends to align the ends. Unpaired leads fan out to plated vias. Trace density controls how far the router searches and how far the vias extend. The seed varies component placement and markings. A spatial grid limits pixel sampling to nearby shapes. The same shapes supply color, relief, metalness, roughness and contact shading. Use 1024 or 2048 pixels to inspect the silkscreen and fine pins.

Choose **Design > Advanced > Parts > QR link** to set a destination for chips and RF shields. Custom HTTP and HTTPS addresses can contain up to 256 characters after URL encoding. The [local encoder](../src/engine/qr.js) uses medium error correction and leaves four blank modules around the symbol. Longer links need more modules, so use short URLs and check the finished export with a scanner. Projects store the link and anyone with the image can scan it.

At 2048 pixels, check the socket hinge and retention lever, the paired contacts in a memory slot, and the steps from a chip lead to its solder pad. The generator derives their bevels from the edge of each rotated footprint. Package markings use thin strokes that preserve the height and metalness beneath them. Grain on the molded plastic and brushing on metal affect color and roughness only.

The presets are visual approximations for game art. Traces may cross and have no electrical connectivity model. The layouts cannot be used for manufacturing.

### Control panels

The instrument console, power cabinet and drive assembly divide each repeated panel into unequal bays. Each bay passes local coordinates and its aspect ratio to a component sampler. The seed and Part variation control which side holds the main instrument, the mix of secondary equipment and offsets between needles. Cables follow a smooth bend through a dedicated channel with clamps and end fittings.

Choose **Mechanical surfaces â†’ Control panels â†’ Compressor station**. Under Parts, change Harness cables, Switches or Vent slats to edit a single section. Reading moves the needles. Active switches sets the probability that a switch is on, while Indicator power sets the strength of its glow.

**Arrange panel** opens the first repeat as a working copy. Pick a region to replace its component. Split creates a new blank section. Merge absorbs a neighbor if their union is rectangular. Swap exchanges parts while keeping their dimensions fixed. Moving an edge resizes the connected neighbors and keeps each side at least 12% of the panel. The editor supports up to 32 regions.

Apply layout repeats the chosen arrangement across the material. The seed still varies finishes and readings. Restore automatic and apply to return layout choices to the generator. Closing the editor discards unconfirmed edits.

**Component** edits the selected region. A gauge reading spans the dial from 0% to 100%. A manual reading locks that needle across repeated panels. For a switch bank, choose a switch number from left to right to set its lever color and state. Auto follows the seeded active share. Bank color applies to switches without a local color. Select a vent to change its slat count and width.

Each setting follows its part during a swap. Untouched settings follow the shared panel controls. Reset component clears only the selected regionâ€™s overrides. Apply layout saves the edits to the material and its exported maps.

Under Layout, **Rearrange** moves complete components between occupied regions, carrying their settings and leaving blank plates in place. **New parts** replaces the components and their local overrides within the same boundaries. **New panel** recursively splits larger regions into five to ten bays, then selects hardware based on aspect ratio and variety. **Undo shuffle** restores the previous draft. Apply layout stores the resulting rectangles and parts in the project.

**Color bands** sets three optional printed arcs. Choose Three colors for a green, yellow and red starting point, then set each swatch and its Start and End in dial units. Gaps leave the scale uncolored. Later rows cover earlier rows where bands overlap. Clear hides all bands. Reset returns to the panel colors or the original red arc. Changing the scale preserves the bandsâ€™ relative positions.

The gauge uses a 270-degree sweep. **Parts â†’ Dial label** sets the unit for a standalone dial or the panel default. Auto uses BAR for a standalone gauge, V for power cabinets, RPM for drive assemblies, and a mix of BAR, Â°C and PSI for instrument consoles. Under **Arrange panel â†’ Component**, each gauge can inherit that setting, use a different label or omit it with None. Choose **Custom** to keep the current scale and print up to 12 characters (Aâ€“Z, aâ€“z, digits, spaces and Â° % + . / _ -). An empty custom label reads UNIT. Choose None for an unmarked dial. Selecting a built-in unit loads its default scale. The ranges are 0â€“10 BAR, 0â€“160 PSI, 0â€“6,000 RPM, âˆ’20â€“120 Â°C, 0â€“250 Â°F, 0â€“300 V, 0â€“50 A, 0â€“100% and 0â€“1,000 kPa. None uses 0â€“100 without a unit. Minimum and Maximum accept up to two decimal places. Reset restores the inherited or default range. Changing units preserves the needle position on the sweep. Divisions controls the tick density independently of the endpoints. The needle, printed scale and unit label sit below a smooth lens, so changing the reading leaves the normal and roughness maps stable.

Under Component, **Part settings** shuffles the selected region's detail settings, including switch states. **Colors** chooses a coordinated housing and accents for the selection while preserving its geometry and switch states. Close without applying to discard the draft.

## Ceiling systems

`makeCeilingSampler` in [surfaces.js](../src/engine/surfaces.js) measures distances in units of the shorter side of a grid bay. This keeps downlights round and rail widths consistent when the grid has more rows than columns. Bevel widths account for the pixel footprint.

For modular fixtures the sampler places lights first, then fills the remaining bays with vents. Each new fixture goes into the largest available gap measured across the repeating tile, with seeded tie breaks. Light frequency is a fraction of all bays. Vent frequency is a fraction of unlit bays. A nonzero frequency places at least one fixture if space allows. Manual placement stores a 16 Ã— 16 row-major grid. Each character selects an empty bay (0), the current light (1) or the current vent (2). Changing the grid dimensions keeps the existing bay coordinates. Auto returns to frequency-based placement.

The sampler models recesses, lips, perforations and cavities through surface maps. Dark openings retain a backing surface. Only lamp lenses emit light. The Lights & vents surface uses the same profiles on a single transparent sheet for standalone export.

### Light and vent profiles

Choose a light and vent in **Ceiling systems â†’ Fixtures**, or use **Lights & vents** for an isolated cutout. In Advanced mode, each selected profile exposes its own controls.

- **Tubes** divides a fluorescent housing into reflector channels. Each tube has a cylindrical profile, dark collars and sockets. Crossbars cover the tubes in the height and emission maps. Frost spreads the light across the lens.
- **Optics** adjusts a downlight aperture and baffles, an LED panel grid or a segmented light bar. The prismatic lens pattern fades out below the pixel footprint.
- **Louvers** controls the spacing, angle, depth and openings of the vanes. Return grilles use parallel blades and cross braces. Diffusers follow the distance to the inner trim and leave a solid center.
- **Mount** controls orientation and screws. Ceiling lights and vents have separate trim and aspect controls. For standalone fixtures, use **Shape** for those dimensions.

The shared controls are appended to the original detail arrays to preserve older fan projects. Presets can use named overrides through `fixtureRecipe` in [presets.js](../src/library/presets.js).

### Extractor fans

In Advanced mode, select **Lights & vents â†’ Extractor fan** or choose **Extractor fan** as the ceiling vent. Both paths share the same controls.

- **Rotor** controls blade count, width, sweep, pitch, tip shape, clearance and rotation. Negative sweep reverses the curve. Rotation sets the resting angle.
- **Grille** controls spokes, rings, wire thickness and orientation. Set spokes to zero to remove the entire guard, or set rings to zero to keep only the spokes.
- **Hub** adjusts the center cap diameter, bolts, rim screws and rotor depth.

Each blade occupies part of one angular sector. The profile runs from the hub to the inside of the bezel, with the selected clearance reserved at the tip. The guard and hub replace the rotor in the color and material maps. Ceiling installations share the same fan settings across all fan bays.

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

**Upright plants.** [makeFoliageCard](../src/engine/plants.js) draws articulated parts on a transparent canvas. Some flower elements advance by the golden angle `Ï€(3 âˆ’ âˆš5)`, approximately 137.5Â° per step. With a changing radius, successive elements fill gaps instead of lining up in spokes. The [plant contact pass](../src/engine/generate.js) compares nearby heights and ignores empty texels to avoid a shadow outline around the cutout.

**Weaving and lace.** The [basic fabric branch](../src/engine/surfaces.js) tracks crossing threads and combines multiple samples when a thread spans very few pixels. [fabricYarnCoverage](../src/engine/fabric.js) integrates coverage over a pixel footprint. This lets a fine sheer curtain retain partial opacity when a single point sample could miss a thread entirely.

**Curtains.** In [makeCurtainSampler](../src/engine/fabric.js), the pleats, weave and embroidery share cloth coordinates. Increasing fullness packs more cloth into the folds. On drawn curtains the folds converge at the tieback. The height map carries the drape while the normal map adds fine yarn detail. Use seamless mode for repeated lengths of cloth and finished edges for a single hanging panel.

**Persian carpets.** In [fabric.js](../src/engine/fabric.js), follow `carpetDeformation` and `persianCarpetPixel` for waves, borders, field and fringe. Follow `carpetFieldMotif`, `carpetLeaf` and `carpetRosette` for the shapes within the field. Change the motif to alter the drawing. Change the coordinate transform to alter its placement.

## Masks, marks and weathering

- [Road paint](../src/engine/roads.js) and [decals](../src/engine/decals.js) prepare coverage masks. The generator samples these masks when composing a pixel. Graffiti uses glyph data from [marker-font.js](../marker-font.js).
- [makeScratchMask](../src/engine/layers.js) draws segmented strokes with a heading, length, width and taper. Scattered scratches vary the heading. The taper reduces width toward both ends. Inspect the mask first if scratches look like parallel stripes.
- [geometryLayerSampler and structuralEdgeSampler](../src/engine/layers.js) use the bare material as a reference. Convex and cavity masks compare local relief. Structural wear looks for a lower neighbor from the raised side and rejects weak differences so ordinary grain does not become a worn edge.
- [Cracks](../src/engine/generate.js) subdivide each fracture into irregular segments with a tapered opening. Branches share vertices with the parent split. Concrete favors long splits with small-scale deflections and sparse, acute forks. Plaster produces shorter, wider forks that can start along earlier splits and stop at existing openings. Brick walls default to branching fractures that can cross brick faces. The optional [Mortar staircase pattern](../src/engine/layers.js) checks each candidate step against the bond layout and turns at connected mortar joints. Between turns, **Jaggedness** varies the path within the joint width. **Edge chipping** can remove a wedge from the inside corner of a turn, with depth tied to the mortar recess. Lower **Follow joints** to allow fractures through brick faces. At zero, or when the joint width is zero, cracks propagate freely. Timber favors the board grain. These are procedural approximations. The direction control overrides the preferred main axis. **Follow joints** steers intermediate points toward cavities in the bare height map. **Directional splits** use the angle control. **Hairline cracks** narrow the same fracture paths. [Edge chipping](../src/engine/layers.js) scatters angular chips and small pits along the fracture banks. The material controls flake size, tint and grain direction. Mortar and local cavities influence how far the edges break away. At zero the original fracture remains intact.
Use **Make → Layers → Add layer** to browse by category or search for a specific pattern. Matching a pattern such as “melting snow” selects that variation directly. Each card renders the proposed layer over your current generator and layer stack. The picker reuses a worker checkpoint for the existing stack, locates the largest local change in color or finish and lights that crop from an angle. The full canvas uses the same layer seed and settings. Preview framing and lighting do not affect exported maps.

- **Snow** builds up in sheltered areas. Melting snow leaves a glossy fringe around the powder.
- **Windblown sand** combines warped periodic ridges with fine grains. Loose grit removes the ridges.
- **Corrosion pits** scatter seeded colonies with irregular recessed cores, oxide halos and raised lips. Pit size changes their radius without moving their centers. Deep cavities increase radius and depth.
- **Edge wear** combines joint distances with convex height features. Chipped mineral edges retain some substrate color, while worn metal exposes a smoother finish.
- **Metal leaf** masks a metallic coating with fine wrinkles, worn seams or scattered flakes.
- **Oil film** uses a simulated thickness field to tint the base color and reduce roughness. Its rainbow colors are baked into albedo and stay fixed as the camera moves. Dark grease uses the selected pigment instead.

- **Paint** applies a solid coat, geometric shapes or any wallpaper design using the same wear and roughness controls as camouflage. The wallpaper designs use just the ink and accent masks, leaving the original surface relief intact. Enable **Stencil only** to expose the original finish between shapes. Integer repeat counts and 45° direction steps keep the pattern continuous across tile boundaries. Diagonal patterns are denser at the same repeat count.
- **Finish for** selects a paint color to edit independently, including individual camouflage inks. For gold ornament on matte paint, try a dark ground with metallic 0 and roughness 85, then a warm gold ink with metallic 100 and roughness 25. Set the accent separately for two-tone designs. Wear and stencil gaps expose the original finish. Older projects start with their saved roughness on every color and metallic 0.
- **Camouflage paint** in Layers uses the same ten prints and material seed as the standalone surfaces. Select a print first, then adjust its inks and patch shapes. Paint roughness controls the finish. Edge wear uses convexity from the underlying material to expose raised edges. Coverage, opacity, placement and geometry masks control where the coating replaces metallic response. Height, microrelief and cutout alpha stay intact. For a fresh coat, set edge wear to zero and coverage to 100%.
- [Camouflage](../src/engine/surfaces.js) shares the same periodic ink sampler between Blank surface and Fabric. Woodland uses overlapping warped fields, tiger stripe stretches interlocking bands, and digital snaps the sampling coordinates to an integer grid. Flecktarn and desert chips scatter clusters into wrapping bins. The desert marks have offset shadows. The blank print uses only the selected inks before layers and effects. Fabric adds yarn height, weathering and grain independently of the print.
- [Woven cane](../src/engine/surfaces.js) compares the elevation of overlapping strips. Vienna cane uses paired rails and diagonal binding. Basket and twill repeat complete two- and three-strand cycles so odd repeat counts still tile. Disable transparent areas to fill gaps with the backing color.
- **Quilted leather** rotates a periodic lattice to form diamonds or folds the seam into chevrons. Chesterfield gathers radiate from recessed button centers. Parallel thread rows follow double diamonds, while the perforated layout excludes holes near seams. Padding drives displacement. Thread, pores and perforations contribute microrelief. Button metal uses a separate mask.
- **Tufted upholstery** uses distances to seams and button centers to form padded cells, gathered folds and recessed stitching. Diamond tufting rotates the lattice. Channel stitching removes the horizontal seam. The metallic mask follows the buttons independently of the stitch color intensity.
- **Frost** offers a white crust or branching ice. [Branching crystals](../src/engine/layers.js) nucleate preferentially in cavities. Tips advance on a wrapped 512 × 512 grid and compete for unoccupied cells. Glass favors long rays, metal straighter growth, wood vertical growth and stone shorter irregular branches. Growth controls elapsed steps. Branching controls secondary and tertiary forks. The renderer draws ridged strokes at output resolution, thinning the young tips and raising opacity over partially transparent glass. This is a procedural growth model without heat or humidity transport. **Soot** follows vertical smoke plumes or spreads into broad charred patches. **Copper patina** changes exposed metal into rough verdigris with optional runoff. **Mud** combines small clods with a smoother wet core.
- **Water reflections** use the exported roughness and normals. Droplet radius and the physical material span set dome height, capped at 14 mm at default relief. The tint is weaker than the physical coverage to keep the underlying material visible. Both preview renderers strengthen environment highlights on smooth nonmetallic surfaces as roughness falls below 0.21.
- [Lichen and rain](../src/engine/layers.js) use a wrapped spatial grid. A colony grows satellite patches and lobed edges. Rain beads use rounded height profiles and optional trails. Drop size and density are independent.
- **Mold, dampness and efflorescence** combine broad moisture patches with fine spores, capillary streaks or salt crystals. Crevice bias favors recessed areas. Seepage repeats in both directions. Rising damp has a dry top and a wet bottom, so use it on a single wall height.
- **Puddles** compare water level with the height in metres after earlier layers. For level water in the joints, place Flood low spots above cracks and keep relief at 50% and opacity at 100%. Scattered pools limit filling to irregular patches. Water reduces microrelief and roughness where it covers the substrate.
- **Layered peeling paint** uses nested thresholds to expose a topcoat, undercoat, primer and the original material. Splitting paint follows vertical streaks. The surviving lip adds a small ridge to the height map.
- [Ivy](../src/engine/layers.js) traces seeded shoots over the bare material. Each step weighs the vine's heading against nearby depressions. **Follow joints** controls that preference. Climbing shoots start near the bottom, trailing shoots near the top, and spreading shoots start throughout the tile. Side branches carry alternating leaves with tapered lobes and veins. Stems and leaves wrap across tile boundaries and contribute color, height and roughness. Masks and local placement clip the resulting growth.
- [Weathering](../src/engine/layers.js) combines a continuous field or individual marks with finer, repeating clumps and grain. **Crevice bias** favors joints and local depressions in the bare material. Moss grows in tufts, rust mixes scale with pits, peeling paint has a lip around a shallow cut, dust settles in a thin film and stains leave a darker drying edge.
- **Layer relief** scales the height contribution. At 0% the color and roughness remain, 50% uses the modeled depth and 100% doubles it. Stains only affect the surface finish.
- [Layer composition](../src/engine/generate.js) combines the selected pattern, mask and blend settings. A missing effect can come from a zero mask even if the pattern is visible elsewhere.

## From surface samples to shading

[makeSurfaceBuffers](../src/engine/math.js) allocates floating-point height and roughness plus byte arrays for metallic, emission, thickness and material ID. Color travels separately. That separation allows a palette change to preserve the original surface gradients.

| Result | Computation | What to inspect |
| --- | --- | --- |
| Normals | [createMaps](../src/engine/maps.js) uses a 3 Ã— 3 Sobel gradient, scales the slopes and normalizes the vector. DirectX mode reverses the green component's direction. | A flat opaque region should be near RGB (128, 128, 255). Inspect a bevel to check the direction. |
| Roughness | The same function uses supplied roughness when available and otherwise estimates it from luminance and slope. Variation, bias and inversion adjust the result. | A reflection that looks blurry on a flat normal can come from roughness. |
| Occlusion map | [sampleScalar](../src/editor/maps.js) compares height with two blurred neighborhoods and combines cavity shading with available contact shadows. Transparent pixels receive white. | Check an inset frame. This map is separate from [mesh AO](../src/preview/lighting.js) in the preview. |
| Displacement | [Map calibration](../src/engine/maps.js) relates the encoded height range to material dimensions when available. [displaceMesh](../src/preview/geometry.js) samples relief on the mesh. | Compare the silhouette with the height field. Mesh resolution limits the smallest displaced features. |
| Color reduction | [process](../src/engine/processing.js) supports nearest palette matching, ordered thresholds such as Bayer and error diffusion such as Floydâ€“Steinberg and Atkinson. | Ordered thresholds repeat in a grid. Diffusion passes residual color error to later samples, so scan order matters. |

## Checking a change

Keep the seed and layout fixed. Change one parameter, compare at 512 and 2048 pixels, then view a 3 Ã— 3 repetition for tiling materials. Compare the same physical region at both sizes. Fine fibers may average together at 512, but a main seam should stay in place. Use the [testing guide](testing.md) for browser checks and catalog review.

### Individual lights and fan relief

In Advanced mode, open Design â†’ Power. On a ceiling, select a lit bay in the grid to set its output. Fluorescent lights also have one slider per tube, ordered from top to bottom or left to right. Each level multiplies the fixture brightness. Zero disables emission while retaining the glass. Age lights generates a mixture of worn and failed lamps. Restore all clears all local overrides. Overrides follow grid coordinates when placement changes.

Fan displacement follows the bezel, recessed bowl, hub and broad blade curves. Rotor depth sets the depth of the bowl. Blade lift tapers with chord width and is limited under a grille to keep the rings smooth. Wire profiles and fine blade edges go into the normal map. The mesh, parallax preview and height exports share one depth field, so an orbit cannot reveal hidden parts of the blades behind the wires.

### Office LED tiles

Under Ceiling systems â†’ Design â†’ Fixtures, choose Full-tile LED to replace the field of each selected bay with one continuous diffuser. Its dimensions follow the bay and rail widths. Use Placement to choose bays and Power to dim each tile. Inset LED panel retains adjustable size, trim and subdivisions.

Full-tile fluorescent lights, return grilles and four-way diffusers use the same rail boundaries. Round diffusers and fans occupy a circular cutout in a full rectangular mounting plate. Full-tile fittings follow the bay dimensions automatically. Tube count, orientation, individual lamp power and vent controls still apply.

Fan roughness, metallic, contact occlusion and thickness use separate coverage for the cavity, pitched blades, guard and hub. The foremost visible part determines the finish at each pixel.
