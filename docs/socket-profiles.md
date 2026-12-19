# Socket geometry

CrowTex uses millimetres within each plate. Plate size scales the entire assembly to fit the texture. Adding another module changes the framing while keeping contact spacing proportional across the plate.

The [socket sampler](../src/engine/electrical.js) uses the following nominal dimensions. Pitch means the distance between the two power contact centres. Earth offset is measured perpendicular to the line joining them.

| Layout | Pitch in mm | Earth or layout detail |
| --- | ---: | --- |
| A Japan | 12.7 | Two parallel slots |
| B US duplex and 20 A | 12.7 | 11.9 mm below, outward T on the 20 A neutral |
| C Europe | 19 | Two round holes |
| D India | 19.1 | 22.2 mm above |
| E France | 19 | Projecting 4.8 mm pin, 10 mm above |
| F Schuko | 19 | Spring contacts at top and bottom |
| G UK | 22.2 | 22.2 mm above, switched 86 mm plate |
| H Israel | 19 | 9.5 mm below, combined round and angled slots |
| I Australia and China | 13.72 | 30° slots, earth 14.27 mm from power line, inverted in China |
| A/I China | 12.7 and 13.72 | Upper pair also accepts round pins on 19 mm centres |
| J Switzerland | 19 | 5 mm below |
| K Denmark | 19 | U-shaped opening, approximately 13 mm below |
| L Italy and Chile | 19 or 26 | Centre earth, Bipasso combines both pitches |
| M South Africa | 25.4 | 28.6 mm above |
| N Brazil and South Africa | 19 | 3 mm offset, opposite orientations in these designs |
| O Thailand | 19 | 11.9 mm above, hybrid adds 12.7 mm slots |

The round-only Type O illustrates the pin arrangement. Choose the hybrid for a typical Thai wall outlet. The Type I family shares a simplified inclined-slot profile. Plate outlines, clearances, screw heads, switches and finishes vary by manufacturer. Recess depth is compressed for texture displacement. These are visual assets, unsuitable for manufacturing.

## References

- [World Standards photographs and pin dimensions by type](https://www.worldstandards.eu/electricity/plugs-and-sockets/) including [Thailand](https://www.worldstandards.eu/electricity/plugs-and-sockets/o/) and [Italy](https://www.worldstandards.eu/electricity/plugs-and-sockets/l/)
- [Leviton duplex dimensional drawing](https://leviton.com/content/dam/leviton/commercial-industrial/product_documents/dimensional_drawing/CATSTD-16262-00X-D01.pdf) and [Type B dimensions](https://www.tripplugs.com/plugs/type-b/)
- [Soho Lighting switched socket drawing](https://www.soholighting.com/media/catalog/product/downloadable/20-SKT101-13A_1_Gang_Switched_Socket_DP_Trad_16_3.pdf)
- [Australian and New Zealand inclined contact drawing](https://www.china-mark.com/?a=down&id=65&m=common)

The engine tests sample each profile at two plate sizes. For visual review, render at 2048 px and compare the same opening in base colour, height, normal and roughness.

## Universal and combination plates

In **Sockets & switches**, open **Presets → Universal & hybrid sockets**. The Mongolia preset takes its silhouette and concentrated wear from a photographed outlet. The Pakistan twin, travel adapter, aircraft outlet and switched strip are representative designs. Their cutouts are visual approximations. The Vietnam preset reuses the existing grounded hybrid.

- **Plate** controls the outline, seam, screw drive and embossed emblem. With a multi-module arrangement, select a position to set its insert, colors, recess and switch state.
- **Contacts** adjusts the lip width, visible brass and shutter position. Closing a shutter covers the metal behind it.
- **Finish** controls discoloration, residue around openings and short insertion scratches. These controls apply across the plate.

The Italian P40 combines 19 and 26 mm pitches with side contacts. The Indian combination shares an earth opening across the two triangle sizes. The South African bank puts three compact sockets beside one large one. See [BTicino P40](https://www.bticino.com/products/bt-kw4140a16f), [multi-standard socket photographs](https://www.worldstandards.eu/electricity/plugs-and-sockets/universal-sockets/) and [Legrand Ysalis](https://www.legrand.co.za/download/switches-sockets/ysalis-catalogue-2022.pdf#page=11).

A country name identifies the setting of the preset. Socket geometry alone cannot establish supply voltage, grounding or electrical compatibility.
