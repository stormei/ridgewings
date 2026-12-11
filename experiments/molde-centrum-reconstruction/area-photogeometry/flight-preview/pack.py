"""Pack the verified waterfront survey into a single in-flight draw."""

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
from pyproj import Transformer


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    pilot = json.loads((args.source / "pilot.json").read_text())
    west, south, east, north = pilot["bounds"]
    width, depth = east - west, north - south
    cols, rows = width // 3 + 1, depth // 3 + 1
    heights = np.full((rows, cols), -150, dtype="<i2")
    atlas = Image.new("RGBA", (width * 2, depth * 2))
    for tile in pilot["tiles"]:
        stem = tile["id"]
        x, z = tile["x"], tile["z"]
        base = np.fromfile(args.source / f"{stem}-base.i16", dtype="<i2").reshape(51, 51)
        heights[z // 3 : z // 3 + 51, x // 3 : x // 3 + 51] = base
        with Image.open(args.source / f"{stem}-detail.webp") as image:
            atlas.paste(image.convert("RGBA").resize((300, 300), Image.Resampling.LANCZOS), (x * 2, z * 2))

    transform = Transformer.from_crs(25832, 4326, always_xy=True)

    def world(u, v):
        lon, lat = transform.transform(west + u, north - v)
        return np.array([(lon - 7.267617) * 111320 * np.cos(np.radians(62.745594)),
                         (62.745594 - lat) * 111320])

    origin = world(0, 0)
    east_step = (world(width, 0) - origin) / width
    south_step = (world(0, depth) - origin) / depth
    residual = max(float(np.linalg.norm(world(u, v) - (origin + u * east_step + v * south_step)))
                   for u in np.linspace(0, width, 21) for v in np.linspace(0, depth, 21))
    manifest = dict(width=width, depth=depth, cols=cols, rows=rows, bounds=pilot["bounds"],
                    origin=origin.tolist(), eastStep=east_step.tolist(), southStep=south_step.tolist(),
                    launch=world(width + 150, depth - 110).tolist(), maxAffineResidualM=residual)
    args.output.mkdir(parents=True, exist_ok=True)
    heights.tofile(args.output / "heights.i16")
    atlas.save(args.output / "atlas.webp", quality=87, method=6)
    (args.output / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
