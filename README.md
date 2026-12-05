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

To add a publication, copy one `<li class="pub">` block in `index.html` and set `data-thread` to `visual`, `play` or `agents` so the filters pick it up.

## Review mode

Facts that still need checking carry a `data-verify` note. Open the site with `?review` at the end of the address (for example `index.html?review`) to see each one outlined in red with its note. When a fact is confirmed, delete its `data-verify` attribute.

## Preview locally

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Credits

Type is [Archivo](https://github.com/Omnibus-Type/Archivo) by Omnibus-Type, self-hosted under the SIL Open Font License (`assets/fonts/OFL.txt`).
