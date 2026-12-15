#!/usr/bin/env python3
"""Turn a black-on-white logo into the white-on-transparent PNG the site uses.

The header is dark blue, so the logo is shown as a negative: dark ink becomes
white and the white paper becomes transparent. Margins are trimmed.

    python3 scripts/make_logo.py path/to/logo.png
    python3 scripts/make_logo.py path/to/logo.png --out assets/img/arnav-lab-logo.png

Needs Pillow (pip install pillow).
"""
import argparse
from PIL import Image, ImageOps


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('src', help='black-on-white logo (PNG, JPEG, ...)')
    ap.add_argument('--out', default='assets/img/arnav-lab-logo.png')
    ap.add_argument('--height', type=int, default=352,
                    help='largest height to keep, in pixels (default 352, four times the 88 px display size)')
    args = ap.parse_args()

    im = Image.open(args.src)
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
        paper = Image.new('RGBA', im.size, (255, 255, 255, 255))
        paper.alpha_composite(im)
        im = paper
    gray = im.convert('L')
    ink = ImageOps.invert(gray)
    box = ink.point(lambda v: 255 if v > 40 else 0).getbbox()
    if box:
        ink = ink.crop(box)
    if ink.height > args.height:
        w = round(ink.width * args.height / ink.height)
        ink = ink.resize((w, args.height), Image.LANCZOS)
    out = Image.new('RGBA', ink.size, (255, 255, 255, 0))
    out.putalpha(ink)
    out.save(args.out)
    print(f'{args.out}: {out.width} x {out.height}')


if __name__ == '__main__':
    main()
