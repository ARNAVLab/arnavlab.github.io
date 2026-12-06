# arnavlab.github.io

Personal site of Arnav Jhala, served by GitHub Pages at https://arnavlab.github.io/.

Plain HTML, CSS and JavaScript. There is no build step and nothing to install.

## Editing

| What | Where |
| --- | --- |
| All text: bio, research, projects, publications, CV, contact | `index.html` |
| Colors, type and layout | `assets/css/site.css` (colors are the variables at the top) |
| The live storyboard in the header | `assets/js/storyboard.js` |
| Publication filters, copy-bio button, review mode | `assets/js/site.js` |
| Project and paper images | `assets/img/work/` |
| People photos | `assets/img/people/` |

To add a publication, copy one `<li class="pub">` block in `index.html` and set `data-thread` to `visual`, `play` or `agents` so the filters pick it up.

Images are shown as blue cyanotype prints until a visitor hovers over them. Give a chart or a screenshot with a white background the class `print neg`, a dark or photographic image `print`, and a drawing that is already blue `print art`.

## People photos

Sasha Azad's photo and yours come from the 2023 lab site. Everyone else has a drawn placeholder. To use their GitHub profile pictures:

```sh
python3 scripts/add_github_photos.py --list          # who has a known GitHub account
python3 scripts/add_github_photos.py nitish-talekar  # one person
python3 scripts/add_github_photos.py --all           # everyone listed
```

Look at each downloaded picture before committing. To use a headshot someone sends you instead, save it as `assets/img/people/<slug>.jpg` and run the script with `--file <slug>`.

## Lab logo

The top of the page has a dashed placeholder for the ARNAV Lab logo, next to the name. Save the logo as `assets/img/arnav-lab-logo.png` or `.svg`, square, at least 176 px. Then, in `index.html`, replace `<span class="lab-logo placeholder" ...>Lab logo</span>` with:

```html
<img src="assets/img/arnav-lab-logo.png" alt="" width="88" height="88">
```

## Email address

The address is not written anywhere in the page source, so scrapers reading the HTML do not find it. `index.html` stores it reversed and base64-encoded in two halves (`data-u` and `data-d` on the contact block), and `assets/js/site.js` assembles a mailto link only when a visitor clicks "Show email address" or the Email link at the top. Visitors without JavaScript see it written backwards in the source and displayed the right way round by CSS. To change it, encode each half with `printf %s 'name' | rev | base64`.

## Review mode

Facts that still need checking carry a `data-verify` note. Open the site with `?review` at the end of the address (for example `index.html?review`) to see each one outlined in red with its note. When a fact is confirmed, delete its `data-verify` attribute.

## Preview locally

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Credits

Project images come from the lab's own repositories: the EMPATH study figures, the opinion dynamics paper (Talekar and Jhala, ACS 2025), the multipurpose social sim wiki, the Emma's Journey title screen and ASCIIForge's Runestead. The other drawings in `assets/img/work/` were made for this site.

Type is [Archivo](https://github.com/Omnibus-Type/Archivo) by Omnibus-Type, self-hosted under the SIL Open Font License (`assets/fonts/OFL.txt`).
