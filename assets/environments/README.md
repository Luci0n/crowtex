# Preview environments

CrowTex bundles 2048 × 1024 WebP copies of the tone-mapped panoramas from [Poly Haven](https://polyhaven.com/license) under CC0. These images provide the background. Each matching .ibl.png contains log-encoded linear light from the original 1K Radiance HDR file. The diffuse region integrates the incident light over a cosine-weighted hemisphere. Seven GGX reflection regions cover roughness from 0 to 1. The preview interpolates those levels using the roughness map. The studio uses analytic lights.

| Environment | Source | Photographer |
| --- | --- | --- |
| Clear daylight | [Kloofendal](https://polyhaven.com/a/kloofendal_38d_partly_cloudy) | Greg Zaal |
| Overcast | [Farmland Overcast](https://polyhaven.com/a/farmland_overcast) | Grzegorz Wronkowski |
| Sunset | [Belfast Sunset](https://polyhaven.com/a/belfast_sunset) | Greg Zaal and Dimitrios Savva |
| Venice waterfront | [Venice Sunset](https://polyhaven.com/a/venice_sunset) | Greg Zaal |
| Moonlit night | [Moonlit Golf](https://polyhaven.com/a/moonlit_golf) | Greg Zaal |
| Starry lakeside | [Lakeside Night](https://polyhaven.com/a/lakeside_night) | Greg Zaal and Jarod Guest |
| Warehouse | [Empty Warehouse 01](https://polyhaven.com/a/empty_warehouse_01) | Sergej Majboroda |

To rebuild, download the 1K .hdr files from the linked sources into one folder and run `python tools/bake-environments.py <folder>` with NumPy and Pillow installed. The bake normalizes each capture to an artistic exposure and preserves its directional and color variation. Values represent relative radiance. Avoid color correction or lossy conversion of the lighting atlases.

The HDR sky lighting slider scales diffuse light. Reflections controls the specular contribution. Environment only mutes the key, ambient, fill and scene lamps while keeping their settings. Hiding or blurring the background leaves both light contributions unchanged. Material and mesh occlusion can darken crevices. Sun shadows uses the brightest region of the daylight, sunset and canal HDRs to cast directional shadows from scene geometry. The night environment uses Moon shadows. Rotating or tilting the sky moves the light with it. Diffuse and indoor environments omit this directional pass. Normal maps alone do not cast silhouettes.

The visible sky enters the image before Post FX in the preview and 3D captures. Hide the sky to preserve transparent backgrounds when exporting with transparency enabled.
