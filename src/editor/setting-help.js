// Labels are resolved after layout-specific names, so a shared slider can
// explain a different property when a layout changes.
const settingNames = {
  "Face relief":"Brick face depth", "Kiln variation":"Firing color variation",
  "Wire cuts":"Wire-cut grooves", "Cupping":"Board curvature", "Cathedral grain":"Arched grain",
  "Tie size":"Form tie holes", "Fissure density":"Crack density", "Fissure depth":"Crack depth",
  "Fissure width":"Crack width", "Course stagger":"Row offset", "Tile crown":"Tile curvature",
  "Spangle scale":"Zinc crystal size", "Passive density":"Small component density",
  "Active share":"Switches on", "Pane tilt":"Tilt per glass piece", "Muntin thickness":"Pane bar thickness",
  "Mullion width":"Vertical divider width", "Transom width":"Horizontal divider width",
  "Stile & rail width":"Door border width", "Waist":"Center width",
  "Satellite drops":"Small secondary drops", "Satellite droplets":"Small secondary drops",
  "Satellite pits":"Small surrounding pits", "Crevice bias":"Collect in recesses",
  "Patch falloff":"Patch edge softness", "Threshold":"Mask threshold", "Falloff":"Mask softness",
  "Radius":"Sampling radius", "Layer relief":"Layer depth", "Vertical grain":"Vertical brushing",
  "Impact horizontal":"Impact position X", "Impact vertical":"Impact position Y",
  "Patch horizontal":"Patch center X", "Patch vertical":"Patch center Y"
};
const settingNotes = {
  "Bond offset":"Slides alternating brick rows sideways to stagger the joints.",
  "Kiln variation":"Varies the color from brick to brick as if fired at different temperatures.",
  "Wire cuts":"Adds grooves left by the wire used to cut wet clay.",
  "Mortar recess":"Sets how far the mortar sits below the brick faces.",
  "Cupping":"Bends each board across its width so the edges and center sit at different heights.",
  "Cathedral grain":"Bends the growth rings into arch shapes along each board.",
  "Inset depth":"Sets how far the center sits behind the surrounding frame.",
  "Edge bevel":"Widens the sloped transition at each edge.",
  "Spangle scale":"Changes the size of the zinc crystals on galvanized metal.",
  "Roughness":"Low values give sharp reflections. Higher values spread the highlights.",
  "Metallic":"Changes how much the surface reflects light like a metal.",
  "Aggregate":"Controls how much stone shows through the cement.",
  "Tie size":"Sizes the impressions left by bolts in the concrete formwork.",
  "Pitting":"Adds small depressions to the surface.",
  "Patch variation":"Varies the appearance of repaired areas across the asphalt.",
  "Glaze variation":"Varies the finish from tile to tile.",
  "Mineral layers":"Brings out bands of different minerals in the stone.",
  "Damp patches":"Adds areas of darker, wet soil.",
  "Light transmission":"Controls how much light passes through thin foliage.",
  "Contact shadows":"Darkens the surface close to where raised details meet it.",
  "Fanning":"Spreads the stems outward from the base.",
  "Course stagger":"Shifts neighboring rows sideways so their seams do not line up.",
  "Overprint":"Changes how strongly overlapping ink colors show through.",
  "Embossing":"Raises the printed design above the paper.",
  "Ink sheen":"Changes how strongly the ink catches light against the paper.",
  "Trowel contrast":"Makes the marks left by the plastering tool more visible.",
  "Fullness":"Controls how much extra cloth gathers into the folds.",
  "Drape sweep":"Changes how far the hanging folds sweep sideways.",
  "Pile relief":"Gives the woven pattern depth by varying the height of the fibers.",
  "Bearing bar width":"Sizes the main load-bearing strips of the grating.",
  "Flaking":"Breaks up the outer bark into peeling patches.",
  "Layering":"Brings out stacked bands in the rock.",
  "Passive density":"Adds small resistors and capacitors around the main components.",
  "Trace width":"Sets the width of the copper paths between components.",
  "Major divisions":"Splits the gauge scale into large intervals between labeled ticks.",
  "Active share":"Sets the proportion of switches in the on position.",
  "Compaction":"Changes how tightly packed the snow appears.",
  "Inclusions":"Adds material trapped inside the crystal.",
  "Filament detail":"Adds fine strands to the moss cushions.",
  "Glow intensity":"Controls the light emitted by the exposed lava.",
  "Wind direction":"Rotates the main wave direction in degrees.",
  "Wave spread":"Widens the range of directions around the prevailing wind.",
  "Crest sharpness":"Narrows the tops of waves into sharper peaks.",
  "Caustic intensity":"Brightens the patterns of light focused through the water.",
  "Focus depth":"Changes where refracted light converges beneath the waves.",
  "Pane tilt":"Gives individual pieces slightly different angles so reflections vary across the glass.",
  "Crown":"Rounds the top of each woven strip.",
  "Gathering":"Pulls the covering into folds near tufted areas.",
  "Perforations":"Adds tiny punched holes to the leather.",
  "Tread depth":"Sets the height difference between the tread and its grooves.",
  "Mold detail":"Adds fine texture left by the mold.",
  "Fiber contrast":"Makes individual fibers stand out against the paper.",
  "Warping":"Bends the mineral veins away from their original paths.",
  "Structure scale":"Resizes the main organic forms without resizing the texture.",
  "Spandrel height":"Sets the height of opaque panels between floors.",
  "Ceramic frit":"Adds a fine printed pattern across the glass.",
  "Arch rise":"Sets how high the arch rises above its straight sides.",
  "Glass reflection":"Adjusts reflection strength. Glass roughness controls how sharp those reflections look.",
  "Grip metalness":"Changes the grip finish independently of its mounting hardware.",
  "Shutter closure":"Slides the protective covers across the power openings. Fully closed covers hide the contacts.",
  "Contact metal":"Reveals brass inside open power slots. Close the shutters to hide it.",
  "Opening bevel":"Widens the rounded lip around each power opening in the color and relief maps.",
  "Socket grime":"Collects fingerprints and dark residue close to the plug openings.",
  "Plug scratches":"Adds short scuffs around the openings where plug tips miss the slots.",
  "Plastic yellowing":"Warms aged plastic while keeping exposed metal neutral.",
  "Raised mark":"Controls the relief of the text, logo or bars on the lower rim. Zero hides the mark.",
  "Plate seam":"Controls the strength of the fine joint around the faceplate.",
  "Recess depth":"Moves the inset part farther behind the faceplate.",
  "Sipe width":"Sizes the fine cuts inside each raised tread block.",
  "Patchy transfer":"Leaves gaps where the print made incomplete contact.",
  "Surface absorption":"Changes how much liquid soaks into the surface.",
  "Stile & rail width":"Widens the vertical and horizontal pieces around the door panels.",
  "Hardware tarnish":"Adds discoloration to metal fittings.",
  "Crevice bias":"Favors low areas such as mortar joints and grooves over exposed faces.",
  "Follow joints":"Steers growth or cracks toward seams in the underlying height map.",
  "Frequency":"Higher values fit more, smaller features into the same area.",
  "Buildup":"Controls how strongly the layer gathers in low areas.",
  "Coverage":"Controls how much of the surface receives the effect.",
  "Opacity":"Blends the selected layer with the material underneath.",
  "Layer relief":"Adjusts the depth added or cut by this layer.",
  "Threshold":"Sets the cutoff for which parts of the geometry receive the layer.",
  "Falloff":"Softens the transition around the geometry cutoff.",
  "Radius":"Sets how far to look around each point when detecting surface features.",
  "Patch falloff":"Fades the layer gradually toward the patch boundary.",
  "Edge chipping":"Breaks flakes away along the sides of each crack.",
  "Run length":"Sets how far moving drops can travel. At zero, all drops stay where they landed.",
  "Surface drag":"Higher drag holds small drops in place and slows the larger ones.",
  "Trail breakup":"Breaks older sections of a wet trail into separate beads. Lower values keep the trail continuous.",
  "Trail width":"Sets how much water a moving drop leaves behind. Wider trails drain the drop faster.",
  "Follow grooves":"Steers moving drops toward recesses in the base material, such as mortar joints. Flat surfaces have no grooves.",
  "Flow direction":"Sets the downhill direction. 0° points down, 90° right, 180° up and 270° left.",
  "Drop frequency":"More cells produce more, smaller drops. Drop density controls how many cells receive water.",
  "Outside reach":"Limits how far this layer extends from the nearest solid part of the base, including into holes. Measured as a percentage of texture width. Try 2-5% for a close fit, 0% to stay on the surface or 100% for no limit.",
  "Main vines":"Sets how many primary stems can sprout smaller branches.",
  "Main cracks":"Sets how many fractures start before branching.",
  "Water level":"Fills deeper hollows first, then spreads over higher areas.",
  "Seed density":"Changes how many points start growing ice crystals.",
  "Edge width":"Sets how far wear extends from exposed edges.",
  "Oxide spread":"Widens the discolored area around each pit.",
  "Height (mm)":"Raises the object above the surface or sinks it below the surface.",
  "Weathering":"Adds signs of age and exposure to the base material.",
  "Surface grain":"Controls fine surface texture within the larger shapes."
};

const waterNotes={
  "Caustic intensity":"Brightens the light patterns projected by the waves. This affects color only, leaving the height and normal maps unchanged.",
  "Wave frequency":"Fits more waves into the tile. Higher values bring the crests closer together.",
  "Wave height":"Raises crests and deepens troughs. The height map drives displacement and normals. Taller waves also form more whitecaps when foam is enabled.",
  "Distortion":"Bends the paths of waves so adjacent crests change direction and spacing.",
  "Foam":"Lowers the breaking threshold so more crests turn white and reflect light diffusely. Zero removes foam.",
  "Foam breakup":"Opens gaps in the foam and scatters smaller flecks around breaking waves. Requires foam.",
  "Depth contrast":"Increases the color difference between crests and troughs without changing their height.",
  "Depth variation":"Varies the mix of shallow and deep colors in broad patches, independently of the wave heights.",
  "Fine ripples":"Adds short waves on top of the swell, breaking up reflections in the normal map.",
  "Drop density":"Adds more rain impacts per tile so their ripples overlap.",
  "Ring radius":"Changes how far ripples travel from each raindrop before fading.",
  "Impact strength":"Increases the height and contrast of rain ripples relative to the underlying waves.",
  "Current strength":"Intensifies the surge and breaking foam where waves cross shallow areas.",
  "Swirl":"Turns the waves around the center of the tile, winding them into a tighter spiral."
};

// Group controls that have the same effect across several generators.
const sharedSettingNotes=[
  ["Impact strength","Extends fractures outward from the point of impact."],
  ["Diameter|Dot size","Enlarges each circular shape around its center."],
  ["Ring radius","Moves the stain outward from the center without widening the ring itself."],
  ["Drop density","Scatters more individual beads of water over the surface."],
  ["Grease grain","Adds small variations in the greasy residue."],
  ["Length variation","Staggers plank ends by varying individual board lengths."],
  ["Dashes per tile","Adds shorter, more closely spaced lane markings."],
  ["Stripe coverage","Widens the painted part of each repeat, narrowing the gaps."],
  ["Stripe length","Extends the crosswalk stripes in the direction of traffic."],
  ["Line spacing","Adjusts the gap between parallel markings."],
  ["Parking spaces","Divides the available frontage into more parking bays."],
  ["Bay depth","Extends each parking line farther into the bay."],
  ["Marking size","Scales the painted symbol relative to the road."],
  ["Lanes","Divides the road into more lanes within the same width."],
  ["Stop setback","Moves the stop line farther from the crossing or junction."],
  ["Leaf spacing|Twig spacing|Cap spacing","Separates neighboring growths within each cluster."],
  ["Bloom stage","Opens the petals from a closed bud toward a full flower."],
  ["Age spread|Age variation","Mixes younger and older forms within each group."],
  ["Crown density","Fills out the upper branches with more growth."],
  ["Crown spread","Spreads the branches farther from the trunk."],
  ["Crookedness|Stem bend","Bends the stems away from a straight growth path."],
  ["Bark variation|Cap variation","Varies the color and markings of individual specimens."],
  ["Trunk count|Cluster count","Adds separate groups of growth across the texture."],
  ["Growth variation","Varies the shape and reach of neighboring branches."],
  ["Bark aging","Adds weathering to the surface of the branches."],
  ["Buds & bark","Strengthens small buds and bark texture along the branches."],
  ["Crown droop","Bends the outer branches downward."],
  ["Mushroom count","Sets how many mushrooms grow together. Choose one for a single stem."],
  ["Faded caps","Lightens areas where mushroom caps have lost their color."],
  ["Gills & texture","Brings out ridges under the cap and detail on its surface."],
  ["Rim irregularity","Breaks up the smooth outline of each mushroom cap."],
  ["Cap curvature","Changes how strongly the cap arches over the stem."],
  ["Leaf rotation","Turns leaves to face different directions around the stem."],
  ["Leaf twist","Rolls each leaf along its midrib so its tip faces a different direction."],
  ["Stamp size","Scales the printed ornament within each repeat."],
  ["Stamp across|Stamp down|Panel repeats","Fits more copies of the design along this axis."],
  ["Cloth opacity","Reduces how much shows through the fabric."],
  ["Wave spacing","Changes the distance between adjacent folds."],
  ["Crease rotation","Turns the crease across the cloth."],
  ["Crease position","Slides the crease across the fabric."],
  ["Warmth","Shifts the glow from cool light toward warm amber."],
  ["Light reach","Extends the glow farther from the illuminated area."],
  ["Light variation","Varies the brightness between individual lit sections."],
  ["Lit panes","Controls how many panes appear illuminated."],
  ["Medallion size","Resizes the central ornament within the glass."],
  ["Lobe count|Sun rays|Chevron count","Adds more repeated segments within the design."],
  ["Stem curve","Bends the decorative stems between flowers."],
  ["Foliage","Changes the amount of leaf decoration around the flowers."],
  ["Reflection strength","Changes the brightness of the reflection baked into the color map."],
  ["Reflection rotation","Turns the baked highlight across the glass."],
  ["Reflection size","Widens the baked highlight on the glass."],
  ["Reflection position","Slides the baked highlight across the pane."],
  ["Wall scale|Slab cover scale","Resizes the pattern on the surrounding material independently of the openings."],
  ["Wall relief|Slab cover relief","Adjusts the depth of the surrounding surface independently of the frame."],
  ["Columns|Repeats across|Cells across|Sections across","Fits more sections across the tile, making each one narrower."],
  ["Rows|Repeats down","Fits more rows vertically, reducing the height of each row."],
  ["Joint width","Widens the gaps between adjacent pieces without changing their count."],
  ["Motif width|Motif height","Resizes the printed motif on this axis without resizing the underlying weave."],
  ["Horizontal position|Horizontal shift|Horizontal offset|Patch center X|Horizontal","Moves the design left or right. The midpoint centers it on this axis."],
  ["Vertical position|Vertical shift|Vertical offset|Patch center Y|Vertical","Moves the design up or down. The midpoint centers it on this axis."],
  ["Chipped edges|Edge chips|Chipping|Edge damage","Breaks small pieces away along exposed edges and corners."],
  ["Clay pores|Pore detail","Adds fine pits to the face of the material."],
  ["Corner rounding|Stone roundness|Corner radius","Softens square corners into progressively wider curves."],
  ["Brick face depth|Surface relief|Material relief|Relief|Depth","Increases the height difference between raised and recessed areas."],
  ["Lime deposits","Adds pale mineral deposits over the fired clay."],
  ["Plank count|Segments","Divides the surface into more boards or shorter sections."],
  ["Grain density|Thread density","Packs finer lines closer together within each repeat."],
  ["Knots","Adds growth centers that bend the grain around them."],
  ["Splits","Opens narrow cracks along the wood grain."],
  ["Growth rings","Makes alternating bands of early and late growth more visible."],
  ["Width variation","Varies individual widths while keeping the same overall repeat."],
  ["Board color variation|Panel variation|Tile variation|Color variation|Strand variation|Part variation","Increases differences between individual pieces so neighboring repeats look less alike."],
  ["Nail heads|Fasteners|Mounting holes","Adds visible fixing points where the pieces would be attached."],
  ["Saw marks","Adds fine tool marks across the grain."],
  ["Oil finish|Finish gloss|Metal polish|Polish","Makes highlights sharper as the surface becomes smoother."],
  ["Pore depth|Crack depth|Fracture depth|Groove depth|Seam depth","Deepens narrow recesses in the height map, strengthening their edges in the normals."],
  ["End wear","Concentrates wear near the cut ends of each board."],
  ["Edge profile|Bevel|Molding bevel","Changes the slope from the flat face to its edge, altering the highlight along the rim."],
  ["Paint wear|Edge wear|Wear","Reveals more of the underlying finish where the surface has worn away."],
  ["Border width|Frame width|Frame thickness|Surround width","Widens the border around the opening, leaving less space inside."],
  ["Wood grain|Brush texture|Paper grain|Surface grit|Micro grain|Micro detail|Texture detail","Strengthens fine surface marks while keeping the main shapes intact."],
  ["Fastener size|Bolt size","Resizes the heads of the fittings independently of their spacing."],
  ["Corrosion","Spreads oxidized patches across the metal."],
  ["Dents","Introduces uneven depressions that bend reflections."],
  ["Brush density|Groove density|Fiber density","Packs more fine strands or grooves into the same distance."],
  ["Profile depth|Panel relief|Slat depth|Bar relief|Strand relief|Wire relief|Weave relief|Blade relief|Aggregate relief","Raises the main shapes farther above the gaps between them."],
  ["Fastener density|Collar density","Adds more fittings along each section, bringing them closer together."],
  ["Scratches|Scratch count","Adds more thin cuts to the finish."],
  ["Edge polish","Smooths exposed edges so they catch more distinct highlights."],
  ["Vertical brushing","Shifts the brushed grain toward the vertical direction."],
  ["Paint coverage|Paint remaining","Keeps more of the top coat intact, exposing less of the material below."],
  ["Flute shape","Changes the cross section of the repeated metal ridges."],
  ["Dimple scale","Resizes the stamped depressions in the metal."],
  ["Weld ripples","Makes individual overlapping beads along the weld more distinct."],
  ["Hole diameter|Opening size|Hole size","Widens each opening within the repeating pattern."],
  ["Hairline cracks|Cracking|Fractures","Adds fine breaks that interrupt the surface."],
  ["Water stains|Stains|Dirt|Glass grime|Surface dirt","Increases visible discoloration and residue on the surface."],
  ["Stone coverage|Aggregate density","Exposes more individual stone fragments in the binder."],
  ["Stone size|Gravel size|Grain size","Changes the size of individual particles without resizing the whole tile."],
  ["Repeat count|Repeats","Fits more copies of the design into one tile."],
  ["Dash length","Changes how far each painted segment extends before a gap."],
  ["Irregularity|Block irregularity|Edge irregularity|Contour variation","Distorts the outlines so edges and corners vary from piece to piece."],
  ["Moss in joints|Grout dirt|Seam grime|Edge buildup","Concentrates deposits along borders and recessed seams."],
  ["Soil clumps","Groups fine soil into larger uneven lumps."],
  ["Tuft density|Plant density|Clump count","Adds more groups of plants within the same area."],
  ["Blade spread|Spread|Fanning","Separates the tips while keeping their bases close together."],
  ["Bare earth","Opens gaps in the grass to expose the soil beneath."],
  ["Lean|Bend|Tip droop","Curves the growth away from upright, especially near the tips."],
  ["Blade detail|Vein detail|Veins & texture","Strengthens fine ridges and veins on the foliage."],
  ["Leaf density","Puts more leaves along each stem."],
  ["Leaf size","Resizes individual leaves independently of stem length."],
  ["Curl & edge wear","Curls the leaf margins and breaks up their outlines."],
  ["Height","Changes how far the main forms extend vertically."],
  ["Height variation","Varies the height of individual stems within each group."],
  ["Dry foliage","Mixes dry, faded leaves into the fresh growth."],
  ["Base thickness","Widens the stems near their roots."],
  ["Tiles per course|Courses","Changes how many tiles fit across a row or how many rows fit down the roof."],
  ["Overlap","Extends each row over the next, hiding more of the tiles below."],
  ["Weathered tiles","Varies the amount of aging from one tile to the next."],
  ["Tail rounding","Curves the exposed lower ends of the roof tiles."],
  ["Tile curvature","Raises the center of each tile relative to its sides."],
  ["Cloud contrast|Contrast|Pattern contrast|Weave contrast|Fiber contrast","Separates light and dark areas so the pattern stands out from the background."],
  ["Mottling|Glass mottling","Adds cloudy variations in color across otherwise uniform areas."],
  ["Band count|Line count|Stripe count|Ray count|Rib count|Petal count|Points|Lobes|Ripples","Divides each motif into more repeated elements, narrowing the gap between them."],
  ["Vein frequency","Adds more veins within the same area."],
  ["Patch size|Colony size","Resizes individual patches independently of their placement."],
  ["Stretch|Width stretch","Elongates the pattern horizontally relative to its height."],
  ["Breakup","Splits large color patches into smaller irregular fragments."],
  ["Dark coverage","Changes how much of the print is occupied by its darkest ink."],
  ["Line weight|Outline / stroke","Thickens the drawn lines, reducing the open space inside the design."],
  ["Fading","Lets more of the background show through the print."],
  ["Vine bend|Curve tension|Bend height","Changes how far the curved lines bow between their endpoints."],
  ["Jewel size|Bloom size|Flower size|Star size|Satellite size|Centerpiece size","Resizes the ornament inside its repeat while keeping the spacing of repeats fixed."],
  ["Fan height|Wave height","Raises the top of each arch above its base."],
  ["Inner arc","Changes the curve inside each fan, adjusting the gap to the outer arc."],
  ["Rail spacing|Border spacing|Twin line spacing|Chip spacing|Lug spacing|Pass spacing|Bar spacing","Changes the gap between adjacent elements in the pattern."],
  ["Center width","Opens or narrows the pinched middle of each motif."],
  ["Petal depth|Star depth","Changes how deeply the outline dips between neighboring points."],
  ["Ray length","Extends the rays farther from the center."],
  ["Ink overlap","Changes how far one ink extends into adjacent printed areas."],
  ["Texture scale|Pattern scale|Formation scale|Drift scale|Fracture scale|Cushion scale|Plate scale|Vein scale|Pore scale","Resizes the repeating features. Larger features occupy more of the tile."],
  ["Damage|Surface damage","Breaks up the outer finish and exposes worn areas."],
  ["Plaster thickness","Raises intact plaster farther above the exposed backing."],
  ["Mortar depth","Sets how far the joints sit behind exposed brick faces."],
  ["Thread thickness|Lace thread coverage","Widens the threads and closes the spaces between them."],
  ["Fuzz","Adds loose fibers around the woven threads."],
  ["Folds across|Folds per side","Fits more folds across each curtain panel."],
  ["Fold depth|Crease height","Increases the height difference between the ridges and valleys of the cloth."],
  ["Fold variation","Makes adjacent folds less alike in size and spacing."],
  ["Center opening","Pulls the two curtain panels apart to leave a gap in the middle."],
  ["Tie height","Moves the point where the curtain gathers up or down."],
  ["Pattern density","Packs more motifs into the cloth."],
  ["Top fringe|Bottom fringe","Changes how far the loose threads extend past this edge."],
  ["Ornament detail","Adds smaller decorative marks within the main motif."],
  ["Crack density|Crack count|Impact count","Adds more starting points for damage across the surface."],
  ["Plate size","Resizes the outer plate relative to the texture."],
  ["Slats|Fins|Vanes|Vent slots|Vent slats|Cables|Switches|Harness cables|Shutter panels","Fits more parts into the available space, adjusting their spacing."],
  ["Pins per side","Changes how many contacts run along each side of the chip."],
  ["Indicator power","Changes the brightness of the indicator lights."],
  ["Trace density","Adds more copper paths between components."],
  ["Package size","Resizes the component body relative to its board area."],
  ["Edge size","Changes the space occupied by the outer rim."],
  ["Tooth depth|Tooth pairs","Changes how far the gear teeth extend or how many pairs fit around the gear."],
  ["Rotation|Orientation|Direction|Stripe angle","Turns the design around its center. Values are measured in degrees."],
  ["Reading","Moves the needle between the selected minimum and maximum."],
  ["Active switches","Changes the share of switches in the on position."],
  ["Ripple frequency","Fits more ridges in the same area, bringing their crests closer."],
  ["Ripple height|Drift height","Raises the ridges above the hollows between them."],
  ["Unevenness","Breaks the regular spacing and shape of the ridges."],
  ["Crystals|Bubbles|Mineral flecks","Adds small scattered details within the material."],
  ["Frost|Surface haze","Clouds the surface, diffusing sharp reflections."],
  ["Crust texture","Roughens the cooled plates between glowing channels."],
  ["Glass opacity","Controls how much of the background shows through the glass."],
  ["Runoff streaks|Paint streaks|Reflection streaks","Strengthens elongated marks that interrupt the surface."],
  ["Impact position X|Impact position Y","Moves the origin of the radiating cracks across the pane."],
  ["Missing glass","Opens holes around the impact. Enable transparent areas to see through them."],
  ["Shattering","Breaks the glass into more fragments around the impact."],
  ["Fiber grooves","Deepens fine channels along each strand."],
  ["Padding","Raises the padded areas between the seams."],
  ["Button size","Resizes each button without moving the tufting points."],
  ["Stitching","Makes individual stitches along the seams more visible."],
  ["Creases|Wrinkles","Adds smaller folds that catch light across the surface."],
  ["Gloss variation","Varies the sharpness of reflections across the material."],
  ["Age","Adds discoloration associated with aging paper."],
  ["Crystal size","Resizes the individual crystals within each cluster."],
  ["Facet depth","Increases the difference in height between neighboring crystal faces."],
  ["Windows across|Doors across|Bays across|Panes across","Fits more openings side by side within the same width."],
  ["Windows down|Doors down|Floors down|Panes down|Lancet rows","Stacks more rows within the same height."],
  ["Opening width|Opening height","Resizes the opening relative to the surrounding wall."],
  ["Sill projection","Extends the ledge beneath the window."],
  ["Slat density","Packs more slats into the same opening."],
  ["Radial spokes|Fracture rays|Blast rays","Adds more lines radiating from the center."],
  ["Color strength","Increases the intensity of the stained glass colors."],
  ["Lead width","Thickens the metal strips separating pieces of glass."],
  ["Glass recess|Balcony recess","Moves the inset surface farther behind the facade."],
  ["Pane variation","Varies the look of neighboring panes so they reflect differently."],
  ["Lit interiors|Interior blinds|Glazed awning vents","Changes the fraction of windows with this feature."],
  ["Brightness","Changes how much light appears to come from the interior."],
  ["Slab band height","Widens the solid strip separating adjacent floors."],
  ["Size|Hardware scale","Resizes the whole object while keeping its center in place."],
  ["Length","Extends the part along its long axis."],
  ["Droplet count|Runoff count|Granule count|Streak count|Soot particles|Flow count|Drip count|Particle count|Scratch count|Chip count|Droplets","Adds more individual marks within the same area."],
  ["Droplet elongation","Stretches round drops along their direction of travel."],
  ["Droplet size|Drop size","Resizes each drop independently of the number of drops."],
  ["Abrasion softness|Wear softness|Edge softness|Shore softness|Softness","Blends the boundary more gradually into the material beneath."],
  ["Small secondary drops|Small surrounding pits","Adds smaller marks around the larger ones."],
  ["Drying","Changes the stain from fresh and wet to a dried residue."],
  ["Overspray spread","Extends the spray farther beyond the painted outline."],
  ["Letter height|Text size|Label height","Resizes the lettering within the decal."],
  ["Run length|Flow length|Crack length|Vine length","Extends each path farther from its starting point."],
  ["Paint buildup","Adds more paint where strokes overlap."],
  ["Overspray amount","Adds more stray paint particles outside the main stroke."],
  ["Letter irregularity","Varies the shape and alignment of individual letters."],
  ["Branch density|Branch count|Branching","Adds smaller offshoots along the main paths."],
  ["Streak detail|Runoff detail|Particle detail|Rust detail|Scratch detail|Chip detail|Fine detail","Adds small variations within the larger marks."],
  ["Stain coverage|Edge coverage","Spreads the effect across more of the available area."],
  ["Black stripe ratio","Widens the black bands at the expense of the alternating color."],
  ["Band height|Bar height","Changes how far the bands extend vertically."],
  ["Head length","Extends the arrowhead along the shaft."],
  ["Contact pressure","Increases the area that leaves a visible print."],
  ["Finger spread","Changes the angle between neighboring fingers."],
  ["Skin creases","Strengthens fine gaps left by folds in the skin."],
  ["Lug rows|Tread rows|Tread columns","Changes how many blocks fit along this axis of the tread."],
  ["Lug depth","Increases the relief of each raised tread block."],
  ["Sipes","Adds narrow cuts inside the tread blocks."],
  ["Roller passes","Adds more overlapping strokes from the roller."],
  ["Deposits","Builds up visible residue along the marks."],
  ["Sun radius","Changes the size of the central disc."],
  ["Bar density","Packs more bars into the available width."],
  ["Hardware height","Moves the handle assembly up or down the door."],
  ["Threshold depth|Backing depth","Changes how far the supporting surface sits from the front face."],
  ["Kick plate height","Extends the protective plate up from the bottom of the door."],
  ["Glass width|Glass height","Resizes the glazed area within the door leaf."],
  ["Crevice wear","Concentrates damage in low areas of the underlying material."],
  ["Colony density","Adds more clusters across the surface."],
  ["Pit size","Widens individual depressions in the corroded material."],
  ["Snow grain","Makes the fine grains in the snow more pronounced."],
  ["Color bands","Increases the visible bands of color in the oil film."],
  ["Lobes & specks","Adds smaller rounded growths around each colony."],
  ["Undercoat exposure","Reveals more of the paint underneath the top coat."],
  ["Jaggedness","Adds sharper, less regular turns to the crack paths."],
  ["Tip transparency","Fades the ends of the ice branches into the background."],
  ["Seed density","Changes how many points start growing ice crystals."],
  ["Growth","Extends the ice outward from its starting points."],
  ["Ice thickness","Raises the frost above the underlying material."],
  ["Water roughness","Spreads reflections on the water while leaving dry areas unchanged."],
  ["Scratch length","Changes how far individual scratches run across the surface."],
  ["Mark size","Resizes each mark independently of how many marks are scattered."],
  ["AC coverage","Changes how many bays contain air conditioners."],
  ["AC projection","Sets how far each unit protrudes from the wall."],
  ["AC size","Scales each air conditioner within its bay."]
];
for (const [names,note] of sharedSettingNotes)
  for (const name of names.split("|")) settingNotes[name] ??= note;

function settingExplanation(name,scope) {
  if (scope!=="layer" && gen.type==="water" && waterNotes[name]) return waterNotes[name];
  if (name.startsWith("Base reading")) return settingNotes.Reading;
  if (settingNotes[name]) return settingNotes[name];
  if (/roughness/i.test(name)) return settingNotes.Roughness;
  const match=/^(.+) (width|diameter|thickness)$/i.exec(name);
  if (match) return "Widens each "+match[1].toLowerCase()+" without scaling the whole design.";
  return "";
}

function bindSettingHelp(input, label, scope) {
  const current=label.textContent.trim();
  const name=label.dataset.alias===current ? label.dataset.original : current;
  label.dataset.original=name;
  const detail=scope==="detail";
  const metallic=detail && +input.id.slice(14)>=patternMetalSlots[gen.type] && name!=="Metal roughness";
  const help=metallic ? "Changes only the metal finish of this part. Use Metal roughness to soften its reflections." :
    (detail && input.dataset.help) || settingExplanation(name,scope) || settingExplanation(settingNames[name] || "",scope);
  if (metallic) label.textContent=name+" metalness";
  else if (settingNames[name] && !(detail && input.dataset.help)) label.textContent=settingNames[name];
  label.dataset.alias=label.textContent;
  input.dataset.exampleScope=scope;
  input.dataset.help=help;
  input.setAttribute("aria-label",label.textContent);
  if (help) input.setAttribute("aria-description",help);
  else input.removeAttribute("aria-description");
  if (metallic || name==="Metallic" || /metalness/i.test(name)) input.dataset.exampleMap="metallic";
  else if (/roughness/i.test(name)) input.dataset.exampleMap="roughness";
  else if (detail && gen.type==="water" && name==="Wave height") input.dataset.exampleMap="height";
  else if (!detail || !input.dataset.exampleMap)
    input.dataset.exampleMap=/relief|recess depth|height \(mm\)|mortar recess|embossing/i.test(name) ? "height" : "";
  label.dataset.examples="";
  label.title=(help ? help+" " : "")+"Click to compare examples.";
  label.onclick=event=>{
    const menu=input.parentElement.querySelector(".value-menu");
    if (menu) { event.preventDefault(); menu.click(); }
  };
}
function syncSettingHelp(scope) {
  const selector=scope==="surface" ?
    '[id^="roadControl-"],[id^="gen"],#wallScale,#wallRelief,#balconyRecess,#facadeACCoverage,#facadeACProjection,#facadeACSize,#fabricMotifWidth,#fabricMotifHeight,#fabricOffsetX,#fabricOffsetY' :
    '[id^="placement-"],[id^="layer"]';
  for (const input of document.querySelectorAll('#panel-generate .range-set input[type=range]:is('+selector+')')) {
    const label=input.labels[0];
    if (!label) continue;
    if (scope==="layer" && !input.id.startsWith("placement-") &&
        !/^layer(Opacity|Scale|MarkSize|MarkWidth|Detail|DarkCoverage|PaintMetallic|PaintRoughness|Buildup|Relief|Contact|Coverage|Softness|PositionX|PositionY|PatchSize|PatchFalloff|MaskThreshold|MaskFalloff|MaskRadius|Angle)$/.test(input.id)) continue;
    bindSettingHelp(input,label,scope);
  }
}

// Compare the same seed twice. Omit layers above the selected one so a
// later paint coat cannot obscure the setting being demonstrated.
function settingExample(input,value) {
  const {id}=input, scope=input.dataset.exampleScope;
  const recipe=structuredClone({...gen,layers:scope==="layer"?gen.layers.slice(0,selectedLayer+1):[]});
  if (scope==="detail") recipe.detail[+id.slice(14)]=storedSliderValue(input,value);
  else if (scope==="surface") {
    const key=id.startsWith("roadControl-") ? roadControlDefs[id.slice(12)].key : id.replace(/^gen/,"");
    recipe[key]=value;
  } else {
    const layer=recipe.layers[selectedLayer];
    layer.enabled=true;
    if (id.startsWith("placement-")) {
      const key=id.slice(10);
      (key==="opacity"?layer:layer.link)[key]=value;
    } else {
      if (id.startsWith("layerPaint")) {
        const channel=id.slice(10);
        for (const slot of ["alt","joint","camo4","camo5","camo6"])
          layer[slot+channel] ??= layer["paint"+channel];
      }
      const key=id.startsWith("layerPaint") ? $("layerFinish").value+id.slice(10) : id[5].toLowerCase()+id.slice(6);
      layer[key]=value;
    }
  }
  return recipe;
}
