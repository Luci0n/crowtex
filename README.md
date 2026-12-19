<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/crowtex-logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/media/crowtex-logo-light.svg">
    <img src="docs/media/crowtex-logo-light.svg" alt="CrowTex" width="326">
  </picture>
</p>

<p align="center">
  <strong>Procedural textures for games, from natural surfaces to PSX-style pixel art.</strong><br>
  Start with a preset or your own image. Shape the material, light it in 3D and export the maps.
</p>

<p align="center">
  <strong><a href="https://luci0n.github.io/crowtex/">Launch CrowTex ↗</a></strong> ·
  <a href="#materials">Materials</a> ·
  <a href="#export-for-your-game">Export</a> ·
  <a href="docs/gallery.md">More previews</a> ·
  <a href="CHANGELOG.md">Changelog</a><br>
  <sub>Free · Runs locally in your browser · No installation</sub>
</p>

<p align="center">
  <img src="docs/media/promo/architecture.gif" width="576" alt="Paneled doors, arched windows, stained glass and apartment façades in 3D">
</p>

## Make your first material

1. Open **Make → Presets** and choose a surface, or import a texture.
2. Change the seed to try another layout. Adjust the colors, add weathering or layer in scratches.
3. Turn on **Tile** to check the seams. Switch to **3D** and rotate the light to see how the surface catches it.

## Materials

### Masonry and terrain

Adjust the scale of a brick course, deepen the joints or add moss and weathering. Check the relief on a flat face and a curved surface.

<p align="center">
  <img src="docs/media/crowtex-masonry.gif" width="310" alt="Masonry, terracotta, and granite on a rotating cube">
  &nbsp;
  <img src="docs/media/crowtex-terrain.gif" width="310" alt="Sandstone, moss-lined stone, and volcanic rock on a rotating sphere">
</p>

### Grass and woodland plants

Use crossed cards for upright grass. Combine transparent cutouts of flowers, leaves and mushrooms to build a forest floor.

<p align="center">
  <img src="docs/media/promo/foliage.gif" width="480" alt="Crossed grass cards, meadow flowers and mushrooms">
</p>

### Glass, doors and façades

Choose a window layout, change the glazing or build a repeating façade. Use transparency for open mesh and cutouts.

<p align="center">
  <img src="docs/media/crowtex-glass-fences-decals.gif" width="218" alt="A rotating plane crossfades through glass, fences, and decals">
  &nbsp;
  <img src="docs/media/crowtex-openings.gif" width="218" alt="Three windows and three doors crossfade from a fixed angle">
  &nbsp;
  <img src="docs/media/crowtex-skyscrapers.gif" width="218" alt="A rotating skyscraper crossfades between silver curtain wall, champagne fins, concrete ribbon glazing, and a lit office façade">
</p>

[More previews of fabric, stone, bark, water and crystals →](docs/gallery.md)

## Choose a color style

Keep full color, reduce the RGB levels, or pick a fixed or custom palette. For a retro finish, try **Industrial 16** and compare the repeating pattern of **Bayer** with the softer transitions of **Floyd–Steinberg**.

<p align="center">
  <img src="docs/media/promo/color.gif" width="608" alt="Stained glass in full color, RGB quantization, Industrial 16 and two dithering styles">
</p>

## Check the depth and lighting

Compare the same colors on different shapes, then watch how roughness changes the reflections on metal.

<p align="center">
  <img src="docs/media/crowtex-quantization.gif" width="326" alt="Four rotating materials transition from full color to 2-bit color and Bayer dithering">
  &nbsp;
  <img src="docs/media/crowtex-industrial.gif" width="292" alt="A rotating cylinder crossfades between three industrial metal presets">
</p>

Inspect height, normals and ambient occlusion separately. Switch back to the lit material to tune displacement, reflections and shadows. Try ACES tone mapping, bloom or grain in **3D Post FX**.

<p align="center">
  <img src="docs/media/promo/maps.gif" width="608" alt="A tower façade shown as height, normals, ambient occlusion and a lit material">
</p>

## Export for your game

| Choose | What you get |
| --- | --- |
| **Texture** | A PNG, WebP or JPEG with your chosen aspect ratio, scale and background |
| **3D render** | A preview of the final shot with framing, background and post-processing controls |
| **Material maps** | A ZIP of native-resolution PNGs. Pick individual maps or use **Select all** for all 11 outputs. |

<p align="center">
  <img src="docs/media/promo/export.gif" width="760" alt="Texture options, a transparent 3D render preview and Select all for the 11 material maps">
</p>

The ZIP can include color, normal, height, roughness, ambient occlusion (AO), metallic, emission, opacity, thickness, material ID and packed RGBA.

## Save and return

CrowTex saves your workspace in the current browser, including imported images at their working resolution. **More options → Session** shows save status. Use **More options → Save .crowtex** for a portable project with its source, settings and pinned materials. Clearing site data removes local work.

**More options → Check for updates** shows the current version and offers to save before updating. [CrowTex 0.14.0-beta.5](https://luci0n.github.io/crowtex/?v=0.14.0-beta.5)

## Documentation

- [Workspace guide](docs/workspace.md) covers portable projects, shortcuts and editor controls.
- [Development guide](docs/architecture.md) explains startup, rendering and where to change each feature.
- [Script map](docs/scripts.md) traces an edit through the runtime and lists each script in load order.
- [Procedural algorithms](docs/algorithms.md) explains how materials, masks and maps are generated.
- [Testing guide](docs/testing.md) covers `npm test`, browser checks and visual review.

## Related and credits

- [CrowPSX for Unity](https://luci0n.github.io/crowpsx/) is the companion retro shader suite. See the [changelog](CHANGELOG.md) for CrowTex releases.
- Graffiti lettering uses [Permanent Marker by Font Diner](https://github.com/google/fonts/tree/main/apache/permanentmarker), bundled under Apache 2.0. See the [font notices](assets/fonts/NOTICE.md).
- Procedural foliage draws on [Runions et al. for leaf venation](https://www.algorithmicbotany.org/papers/venation.sig2005.pdf) and [Vogel’s spiral layout for daisy florets](https://www.algorithmicbotany.org/papers/abop/abop-ch4.pdf).
