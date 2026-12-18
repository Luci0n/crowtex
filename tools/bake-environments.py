"""Bake Poly Haven 1K Radiance files into CrowTex lighting atlases.
Run python tools/bake-environments.py <source-directory> from the repo root.
Requires NumPy and Pillow. Each source has the same basename as its WebP.
"""
from pathlib import Path
import sys
import numpy as np
from PIL import Image

folder = Path("assets/environments")
sources = sorted(folder.glob("*.webp"))


def radiance(path):
    data = path.read_bytes()
    pos = data.index(b"-Y 512 +X 1024\n") + len(b"-Y 512 +X 1024\n")
    pixels = bytearray()
    for _ in range(512):
        assert data[pos:pos+4] == bytes([2, 2, 4, 0])
        pos += 4
        end = len(pixels) + 4096
        while len(pixels) < end:
            run = data[pos]
            pos += 1
            if run > 128:
                pixels.extend(data[pos:pos+1] * (run - 128))
                pos += 1
            else:
                pixels.extend(data[pos:pos+run])
                pos += run
    rgbe = np.frombuffer(pixels, np.uint8).reshape(512, 4, 1024).transpose(0, 2, 1)
    rgb = np.ldexp(rgbe[:, :, :3].astype(float), rgbe[:, :, 3:].astype(int) - 136)
    # Normalize camera exposure, preserving directional energy and color.
    weights = np.sin((np.arange(512) + .5) * np.pi / 512)
    mean = np.average(rgb.mean(axis=1) @ [.2126, .7152, .0722], weights=weights)
    target = {"moonlit_golf": .11, "lakeside_night": .14, "belfast_sunset": .29,
              "venice_sunset": .35, "empty_warehouse_01": .32}.get(path.stem, .42)
    return rgb * target / mean


def convolve(images, h, roughness):
    # Integrate a zonal kernel over the sphere. Longitude is circular, so
    # convolve all skies together with FFTs, weighting rows by solid angle.
    w = 2 * h
    theta = (np.arange(h) + .5) * np.pi / h
    s, c = np.sin(theta), np.cos(theta)
    lon = np.cos(np.arange(w) * 2 * np.pi / w)
    spectrum = np.fft.rfft(images, axis=1)
    output = np.empty_like(images)
    for j in range(h):
        nl = np.maximum(c[j] * c[:, None] + s[j] * s[:, None] * lon, 0)
        kernel = nl * s[:, None]
        if roughness:
            # GGX importance weights for V=N, N.H^2=(1+N.L)/2.
            kernel /= (1 + (roughness**4 - 1) * .5 * (1 + nl))**2
        kernel /= kernel.sum()
        weights = np.fft.rfft(kernel, axis=1).real
        output[j] = np.fft.irfft(np.einsum("ij,ijk->jk", weights, spectrum), axis=0)
    return output


def bake():
    images = np.concatenate([radiance(Path(sys.argv[1]) / (p.stem + ".hdr")) for p in sources], axis=2)
    atlas = np.zeros((768, 1024, images.shape[2]), np.uint8)
    for level, (x, y, h) in enumerate([(0,0,512), (0,512,256), (512,512,128),
                                       (512,640,128), (768,512,64), (896,512,64),
                                       (768,576,64), (896,576,64)]):
        if images.shape[0] > h:
            # Area-weighted reduction before convolution, including the sun.
            weights = np.sin((np.arange(2*h) + .5) * np.pi / (2*h)).reshape(h, 2, 1, 1)
            weights /= weights.sum(axis=1, keepdims=True)
            images = (images.reshape(h, 2, 2*h, 2, -1).mean(axis=3) * weights).sum(axis=1)
        layer = images if not level else convolve(images, h, level / 6 if level < 7 else 0)
        atlas[y:y+h, x:x+2*h] = np.round(np.log2(1 + 256 * np.maximum(layer, 0)) * 255 / 24).clip(0,255)
    for i, path in enumerate(sources):
        target = path.with_suffix(".ibl.png")
        Image.fromarray(atlas[:, :, i*3:i*3+3]).save(target)
        print(target, target.stat().st_size)


if __name__ == "__main__":
    bake()
