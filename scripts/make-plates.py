# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.2.6", "opencv-python-headless==4.12.0.88", "pillow==12.1.0"]
# ///
import argparse
from pathlib import Path
from typing import NamedTuple

import cv2
import numpy as np
from PIL import Image

PRINT_DENSITY = 2
NIGHT_DENSITY = 4 / 3
INK = (0x0B, 0x09, 0x10)

COMIC_INKS = {
    (0, 0, 0): (0xFD, 0xF6, 0xE3),
    (1, 0, 0): (0x05, 0x96, 0xBC),
    (0, 1, 0): (0xD6, 0x67, 0x9C),
    (0, 0, 1): (0xFD, 0xD6, 0x0E),
    (1, 1, 0): (0x49, 0x3F, 0x69),
    (1, 0, 1): (0x4B, 0x7C, 0x37),
    (0, 1, 1): (0xE6, 0x18, 0x25),
    (1, 1, 1): (0x4A, 0x3F, 0x34),
}
COMIC_BLACK = (0x16, 0x11, 0x18)
TINT_STEPS = np.array([0.0, 0.34, 0.67, 1.0])
SCREEN_ANGLES = {"cyan": (3, 1), "magenta": (1, 3), "yellow": (2, 2)}


class Scene(NamedTuple):
    source: str
    crop: tuple[int, int, int, int]
    size: tuple[int, int]
    black: float
    shade: tuple[float, float, float]
    glow: tuple[float, float, float]
    split: float


SCENES = {
    "gate": Scene("WallK11_frozenthrone_std_2hiresface_00001_.png", (400, 0, 2832, 1416), (1440, 720), 0.3, (0.42, 0.8, 1.0), (1.0, 0.86, 0.66), 0.66),
    "watch": Scene("WallK11_dalaran_std_2hiresface_00001_.png", (160, 0, 2637, 1172), (720, 320), 0.27, (0.42, 0.85, 1.0), (1.0, 0.72, 0.82), 0.62),
    "vigil": Scene("WallK11_naxxramas_std_2hiresface_00001_.png", (0, 10, 3312, 828), (1440, 360), 0.27, (0.45, 0.85, 0.62), (0.9, 1.0, 0.55), 0.6),
    "road": Scene("WallK12_dalaran_landing_std.png", (312, 0, 3000, 875), (1440, 420), 0.3, (0.4, 0.74, 1.0), (1.0, 0.88, 0.7), 0.6),
    "vault": Scene("WallK12_dalaran_underbelly_std.png", (312, 0, 2743, 800), (1440, 420), 0.27, (0.36, 0.86, 0.7), (1.0, 0.95, 0.74), 0.62),
    "ruin": Scene("WallK11_battlefield_std_2hiresface_00001_.png", (1500, 560, 1812, 528), (1440, 420), 0.27, (1.0, 0.55, 0.62), (1.0, 0.88, 0.45), 0.6),
}


def dot_screen(shape: tuple[int, int], vector: tuple[int, int]) -> np.ndarray:
    a, b = vector
    rows, columns = np.indices(shape)
    norm = a * a + b * b
    u = ((columns * a + rows * b) % norm) / norm
    v = ((rows * a - columns * b) % norm) / norm
    height = (np.cos(2 * np.pi * u) + np.cos(2 * np.pi * v)) / 4 + 0.5
    ranks = np.unique(height.round(6), return_inverse=True)[1].reshape(shape)
    counts = np.bincount(ranks.ravel())
    ceiling = (np.cumsum(counts) - counts / 2) / counts.sum()
    return ceiling[ranks]


def lifted_lightness(rgb: np.ndarray) -> np.ndarray:
    lightness = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)[:, :, 0]
    lightness = cv2.createCLAHE(clipLimit=2.4, tileGridSize=(6, 3)).apply(lightness).astype(np.float32)
    low, high = np.percentile(lightness, (2, 99.2))
    return np.clip((lightness - low) / (high - low), 0, 1)


def ink_lines(lightness: np.ndarray, sigma: float, weight: float) -> np.ndarray:
    near = cv2.GaussianBlur(lightness, (0, 0), sigma)
    far = cv2.GaussianBlur(lightness, (0, 0), sigma * 1.6)
    return (near - far) * weight


def print_plate(rgb: np.ndarray) -> Image.Image:
    lightness = lifted_lightness(cv2.bilateralFilter(rgb, 9, 40, 7))
    tone = lightness**0.72 + ink_lines(lightness, 1.5, 5.0)
    tone = np.clip((tone - 0.24) / 0.5, 0, 1)
    white = tone > np.clip(dot_screen(tone.shape, (4, 4)), 0.04, 0.96)
    plate = Image.fromarray(white.astype(np.uint8), "P")
    plate.putpalette([*INK, 255, 255, 255])
    return plate


def without_specks(mask: np.ndarray, smallest: int) -> np.ndarray:
    count, labels, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8), connectivity=8)
    keep = stats[:count, cv2.CC_STAT_AREA] >= smallest
    keep[0] = False
    return keep[labels]


def comic_plate(rgb: np.ndarray, scene: Scene) -> Image.Image:
    small = cv2.resize(rgb, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    flat = cv2.pyrMeanShiftFiltering(small, 9, 22)
    flat = cv2.resize(flat, rgb.shape[1::-1], interpolation=cv2.INTER_CUBIC)
    flat = cv2.medianBlur(flat, 9)
    lightness = cv2.GaussianBlur(lifted_lightness(flat), (0, 0), 1.2)
    detail = lifted_lightness(cv2.bilateralFilter(rgb, 9, 45, 7))
    key = (lightness**0.8 + ink_lines(detail, 1.8, 6.0)) < scene.black
    key = without_specks(key, 40)
    key = ~without_specks(~key, 40)

    colour = flat.astype(np.float32) / 255
    hue = colour / (colour.max(axis=2, keepdims=True) + 1e-4)
    strength = np.clip((1 - hue.min(axis=2, keepdims=True) - 0.3) * 1.9, 0, 1)
    lit = lightness[:, :, None] > scene.split
    tint = np.where(lit, np.array(scene.glow), np.array(scene.shade))
    toned = tint * (1 - strength) + hue * strength
    grey = toned.mean(axis=2, keepdims=True)
    vivid = np.clip(grey + (toned - grey) * 2.4, 0, 1)
    light = lightness[:, :, None] ** 0.7
    inks = np.clip((1 - vivid) * (1.35 - 0.75 * light) + (1 - light) * 0.22 - 0.1, 0, 1)
    stepped = TINT_STEPS[np.abs(inks[:, :, :, None] - TINT_STEPS).argmin(axis=3)]
    printed = np.stack(
        [
            stepped[:, :, channel] > np.clip(dot_screen(key.shape, vector), 0.01, 0.99)
            for channel, vector in enumerate(SCREEN_ANGLES.values())
        ],
        axis=2,
    )
    index = printed @ np.array([4, 2, 1])
    index[key] = 8
    plate = Image.fromarray(index.astype(np.uint8), "P")
    colours = [COMIC_INKS[(n >> 2 & 1, n >> 1 & 1, n & 1)] for n in range(8)]
    plate.putpalette([value for colour in [*colours, COMIC_BLACK] for value in colour])
    return plate


def make(name: str, sources: Path, target: Path) -> None:
    scene = SCENES[name]
    left, top, width, height = scene.crop
    picture = Image.open(next(sources.rglob(scene.source))).convert("RGB")
    picture = picture.crop((left, top, left + width, top + height))

    def at(density: float) -> Image.Image:
        size = tuple(round(side * density) for side in scene.size)
        return picture.resize(size, Image.Resampling.LANCZOS)

    dense = np.asarray(at(PRINT_DENSITY))
    at(NIGHT_DENSITY).save(target / f"{name}-night.webp", quality=80, method=6)
    print_plate(dense).convert("RGB").save(target / f"{name}-print.webp", lossless=True, method=6)
    comic_plate(dense, scene).convert("RGB").save(target / f"{name}-comic.webp", lossless=True, method=6)


def main() -> None:
    parser = argparse.ArgumentParser(description="Cut the portal's art plates for the three editions.")
    parser.add_argument("sources", type=Path)
    parser.add_argument("target", type=Path)
    parser.add_argument("--scene", choices=SCENES, action="append")
    options = parser.parse_args()
    options.target.mkdir(parents=True, exist_ok=True)
    for name in options.scene or SCENES:
        make(name, options.sources, options.target)


if __name__ == "__main__":
    main()
