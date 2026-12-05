#!/usr/bin/env python3
"""Swap the drawn placeholder portraits on the People section for GitHub profile pictures.

Usage, from the repository root:
    python3 scripts/add_github_photos.py nitish-talekar mac-gagne   # only these people
    python3 scripts/add_github_photos.py --all                      # everyone with a known GitHub account
    python3 scripts/add_github_photos.py --list                     # show who has a known account

For each person it downloads https://github.com/<account>.png into assets/img/people/<slug>.png
and replaces that person's placeholder in index.html. Look at every downloaded picture before you
commit: some GitHub avatars are logos or generated patterns, and a student may prefer to send you
a headshot instead. To use a headshot, save it as assets/img/people/<slug>.jpg and run with --file.
"""
import argparse
import html
import pathlib
import re
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
INDEX = ROOT / "index.html"
PEOPLE = ROOT / "assets" / "img" / "people"

# People-section slug -> GitHub account, taken from the lab repositories' commit history.
GITHUB = {
    "nitish-talekar": "nitishtalekar",
    "mac-gagne": "MacGBook",
    "leonardo-villalobos-arias": "lyonva",
    "alex-owens": "alexo1110",
    "isaiah-che": "swaggimus-grime",
    "claire-aguiar": "Jabali-ClaireA",
    "jackson-peck": "FlizFlaz",
}


def swap_placeholder(page: str, slug: str, filename: str) -> str:
    """Replace the drawn portrait for `slug` with an <img> of `filename`."""
    pattern = re.compile(
        r'<div class="portrait drawn" data-slug="' + re.escape(slug) + r'" aria-hidden="true">.*?</div>'
        r'(\s*<p class="name">(?P<name>[^<]+)</p>)',
        re.S,
    )
    match = pattern.search(page)
    if not match:
        raise LookupError(f"no drawn placeholder for {slug} in index.html")
    name = html.escape(html.unescape(match.group("name")), quote=True)
    img = (
        f'<div class="portrait" data-slug="{slug}">'
        f'<img src="assets/img/people/{filename}" alt="{name}" width="400" height="400" loading="lazy"></div>'
    )
    return page[: match.start()] + img + match.group(1) + page[match.end():]


def download(account: str, target: pathlib.Path) -> None:
    url = f"https://github.com/{account}.png?size=400"
    with urllib.request.urlopen(url, timeout=20) as response:
        target.write_bytes(response.read())


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("slugs", nargs="*", help="people to update, by slug")
    parser.add_argument("--all", action="store_true", help="everyone with a known GitHub account")
    parser.add_argument("--list", action="store_true", help="list known accounts and exit")
    parser.add_argument("--file", action="store_true", help="use assets/img/people/<slug>.jpg you saved yourself")
    args = parser.parse_args()

    if args.list:
        for slug, account in GITHUB.items():
            print(f"{slug:28} https://github.com/{account}")
        return 0

    slugs = list(GITHUB) if args.all else args.slugs
    if not slugs:
        parser.print_help()
        return 1

    page = INDEX.read_text(encoding="utf-8")
    PEOPLE.mkdir(parents=True, exist_ok=True)
    for slug in slugs:
        try:
            if args.file:
                filename = f"{slug}.jpg"
                if not (PEOPLE / filename).exists():
                    raise FileNotFoundError(f"save the photo as assets/img/people/{filename} first")
            else:
                if slug not in GITHUB:
                    raise KeyError(f"no GitHub account on file for {slug}; use --file with your own photo")
                filename = f"{slug}.png"
                download(GITHUB[slug], PEOPLE / filename)
            page = swap_placeholder(page, slug, filename)
            print(f"{slug}: added assets/img/people/{filename}")
        except Exception as err:  # keep going with the others
            print(f"{slug}: skipped ({err})", file=sys.stderr)
    INDEX.write_text(page, encoding="utf-8")
    print("Done. Look at each picture before committing.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
