<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/crowtex-logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/media/crowtex-logo-light.svg">
    <img src="docs/media/crowtex-logo-light.svg" alt="CrowTex" width="326">
  </picture>
</p>

<p align="center">
  <strong>Build PSX-style textures and materials in your browser.</strong><br>
  Generate a surface or bring your own image. Edit it, preview it in 3D, and export it for your game.
</p>

<p align="center">
  <strong><a href="https://luci0n.github.io/crowtex/">Launch CrowTex ↗</a></strong><br>
  <sub>Free · No installation · Runs locally</sub>
</p>

<p align="center">
  <img src="docs/media/crowtex-masonry.gif" width="310" height="310" alt="Masonry, terracotta, and granite on a rotating cube">
  &nbsp;
  <img src="docs/media/crowtex-terrain.gif" width="310" height="310" alt="Sandstone, moss-lined stone, and volcanic rock on a rotating sphere">
</p>

## What you can do

- **Build seamless materials.** Start with editable presets for brick, concrete, wood, metal, terrain, and foliage. Combine layers, masks, and weathering, then tile the result to check the seams.
- **Restyle your own images.** Import a texture, reduce its colors with RGB quantization or a fixed or custom palette, and choose from ordered or error-diffusion dithering.
- **Make architectural details and decals.** Build doors and windows with relief and hardware, generate intact or shattered glass, and create fences, graffiti, and road markings.
- **Test materials in 3D.** Orbit a mesh or walk through a scene. Pin separate wall and floor materials, tune lighting and displacement, and try preview effects like ACES tone mapping, bloom, and grain.
- **Export for your game.** Save textures and 3D previews as PNGs. Export selected maps as a ZIP: color, normal, height, roughness, and optional maps such as ambient occlusion, metallic, emission, opacity, or packed RGBA.

## Start with one material

1. Open **Make → Presets → Categories** and try **Creator essentials**, or import an image.
2. Edit the surface, check its seams, and inspect it on a mesh or in a 3D scene.
3. Export the maps you need. Save a preset as JSON if you want to reuse or share the recipe.

## More render previews

<p align="center">
  <img src="docs/media/crowtex-quantization.gif" width="348" alt="Four rotating materials transition from full color to 2-bit color and Bayer dithering">
  &nbsp;
  <img src="docs/media/crowtex-industrial.gif" width="314" alt="A rotating cylinder crossfades between three industrial metal presets">
</p>

### Glass, fences, decals, windows, and doors

<p align="center">
  <img src="docs/media/crowtex-glass-fences-decals.gif" width="263" alt="A rotating plane crossfades through glass, fences, and decals">
  &nbsp;
  <img src="docs/media/crowtex-openings.gif" width="263" alt="Three windows and three doors crossfade from a fixed angle">
</p>

### Skyscraper façades

<p align="center">
  <img src="docs/media/crowtex-skyscrapers.gif" width="310" height="310" alt="A rotating skyscraper crossfades between silver curtain wall, champagne fins, concrete ribbon glazing, and a lit office façade">
</p>

## Save and return

CrowTex saves your workspace in the current browser, including imported images at their working resolution. **More options → Session** shows save status. Export presets and download textures or maps for portable backups; clearing site data removes local work.

**More options → Check for updates** shows the current version and offers to save before updating. Open [CrowTex 0.9.0-beta.37](https://luci0n.github.io/crowtex/?v=0.9.0-beta.37) directly.

## Related and credits

- [CrowPSX for Unity](https://luci0n.github.io/crowpsx/) is the companion retro shader suite. See the [changelog](CHANGELOG.md) for CrowTex releases.
- Graffiti lettering uses [Permanent Marker by Font Diner](https://github.com/google/fonts/tree/main/apache/permanentmarker), bundled under Apache 2.0. See the [font notices](assets/fonts/NOTICE.md).
- Procedural foliage draws on [Runions et al. for leaf venation](https://www.algorithmicbotany.org/papers/venation.sig2005.pdf) and [Vogel’s spiral layout for daisy florets](https://www.algorithmicbotany.org/papers/abop/abop-ch4.pdf).
