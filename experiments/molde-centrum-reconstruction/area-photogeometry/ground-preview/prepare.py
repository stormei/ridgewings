"""Reproject the licensed RGB survey onto Flightline terrain and mask roofs."""

import argparse
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from pyproj import Transformer
from shapely.geometry import Polygon, box


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    parser.add_argument("scenery", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    meta = json.loads((args.bundle / "pilot.json").read_text())
    west, south, east, north = meta["bounds"]
    lat, lon = 62.745594, 7.267617
    lat_scale = 111320
    lon_scale = lat_scale * math.cos(math.radians(lat))
    step = 0.5

    def world(longitude, latitude):
        return (longitude - lon) * lon_scale, (lat - latitude) * lat_scale

    inverse = Transformer.from_crs(25832, 4326, always_xy=True)
    corners = [world(*inverse.transform(e, n)) for e in (west, east) for n in (south, north)]
    min_x, min_z = [min(values) for values in zip(*corners)]
    max_x, max_z = [max(values) for values in zip(*corners)]
    width = math.ceil((max_x - min_x) / step)
    height = math.ceil((max_z - min_z) / step)
    region = box(min_x, min_z, min_x + width * step, min_z + height * step)

    source = Image.new("RGBA", ((east - west) * 2, (north - south) * 2))
    for tile in meta["tiles"]:
        with Image.open(args.bundle / f"{tile['id']}-detail.webp") as image:
            source.paste(image.convert("RGBA").resize((300, 300), Image.Resampling.LANCZOS),
                         (tile["x"] * 2, tile["z"] * 2))
    rgb = np.asarray(source)
    raster = np.zeros((height, width, 4), dtype=np.uint8)
    project = Transformer.from_crs(4326, 25832, always_xy=True)
    xx = min_x + (np.arange(width) + 0.5) * step
    for y in range(0, height, 96):
        zz = min_z + (np.arange(y, min(y + 96, height)) + 0.5) * step
        x_grid, z_grid = np.meshgrid(xx, zz)
        e, n = project.transform(lon + x_grid / lon_scale, lat - z_grid / lat_scale)
        ix, iy = np.floor((e - west) * 2).astype(int), np.floor((north - n) * 2).astype(int)
        valid = (ix >= 0) & (ix < rgb.shape[1]) & (iy >= 0) & (iy < rgb.shape[0])
        raster[y:y + 96][valid] = rgb[iy[valid], ix[valid]]

    roof_mask = Image.new("L", (width, height), 255)
    draw = ImageDraw.Draw(roof_mask)
    footprint_count = 0
    for name in ("urban-buildings", "landmarks", "city-landmarks"):
        for row in json.loads((args.scenery / f"{name}.json").read_text())["buildings"]:
            points = row.get("p") if name == "urban-buildings" else [
                (point["lon"], point["lat"]) for point in row.get("geometry", [])
            ]
            if not points or len(points) < 3:
                continue
            footprint = Polygon([world(*point[:2]) for point in points])
            if not footprint.is_valid or not footprint.intersects(region):
                continue
            pixels = [((x - min_x) / step, (z - min_z) / step)
                      for x, z in footprint.buffer(1.25).exterior.coords]
            draw.polygon(pixels, fill=0)
            footprint_count += 1

    # Feather inland and at the coverage edge. Keep roof interiors fully masked.
    coverage = Image.fromarray(np.where(raster[:, :, 3] >= 128, 255, 0).astype(np.uint8))
    inset = coverage.resize((math.ceil(width / 4), math.ceil(height / 4)), Image.Resampling.NEAREST)
    feather = np.zeros((inset.height, inset.width), dtype=np.uint8)
    for _ in range(12):
        # Pillow extends edge pixels for the filter. Keep the exterior zero.
        ImageDraw.Draw(inset).rectangle((0, 0, inset.width - 1, inset.height - 1), outline=0)
        inset = inset.filter(ImageFilter.MinFilter(3))
        feather += np.where(np.asarray(inset) != 0, 21, 0).astype(np.uint8)
    edge_blend = np.asarray(Image.fromarray(feather).resize((width, height), Image.Resampling.BILINEAR)) / 252
    roof_blend = np.minimum(np.asarray(roof_mask), np.asarray(roof_mask.filter(ImageFilter.GaussianBlur(3)))) / 255
    raster[:, :, 3] = np.rint(raster[:, :, 3] * edge_blend * roof_blend).astype(np.uint8)

    launch = world(*inverse.transform(east + 150, south + 110))
    manifest = dict(worldBounds=[min_x, min_z, width * step, height * step], launch=launch,
                    worldOrigin=[lat, lon, 3], sizePixels=[width, height], samplingM=step,
                    coveredTexels=int(np.count_nonzero(raster[:, :, 3])), maskedFootprints=footprint_count,
                    edgeFeatherM=24, source="Geovekst project 6648 (2026-08-26), CC BY 4.0",
                    atlasPath="/molde-ground-preview/ground.webp")
    args.output.mkdir(parents=True, exist_ok=True)
    Image.fromarray(raster).save(args.output / "ground.webp", quality=88, method=6)
    (args.output / "ground.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
