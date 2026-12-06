"""Re-encode the three existing landing photos without resizing or changing originals.
Requires Pillow and pillow-avif-plugin (development tooling only).
"""
from pathlib import Path
import json
from PIL import Image
import pillow_avif  # Registers the AVIF encoder on Windows builds lacking one.

root = Path(__file__).resolve().parent.parent
results = []
for name in ('hero-pharmacist', 'storefront', 'laptop_dashboard'):
    original = root / 'public' / 'brand' / (name + '.png')
    image = Image.open(original)
    result = {'image': name, 'png': original.stat().st_size,
              'width': image.width, 'height': image.height}
    for extension, quality in (('webp', 82), ('avif', 65)):
        destination = original.with_suffix('.' + extension)
        image.save(destination, format=extension.upper(), quality=quality)
        with Image.open(destination) as decoded:
            assert decoded.size == image.size
        result[extension] = destination.stat().st_size
    results.append(result)
print(json.dumps(results))
