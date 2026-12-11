"""Check rendered output changes between two identical camera manifest arms."""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image


def compare(before, after):
    def load(path):
        with Image.open(path) as image:
            if image.size != (1280, 720):
                raise ValueError(f"Unexpected dimensions in {path}")
            return np.asarray(image.convert("RGB"), dtype=np.int16)

    delta = np.abs(load(after) - load(before))
    pixel_max = delta.max(axis=2)
    return {
        "meanAbsoluteChannelDelta": float(delta.mean()),
        "pixelsAbove8Of255Percent": float((pixel_max > 8).mean() * 100),
        "identicalPixelPercent": float((pixel_max == 0).mean() * 100),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("previous", type=Path)
    parser.add_argument("current", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    result = {
        view: compare(args.previous / f"{view}.png", args.current / f"{view}.png")
        for view in (f"C0{i}" for i in range(1, 9))
    }
    args.output.write_text(json.dumps(result, indent=2) + "\n")
