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
| Reinforcement learning page | `rl/index.html`, with `assets/css/rl.css` and `assets/js/rl.js` (the novelty map and the discounting chart) |

To add a publication, copy one `<li class="pub">` block in `index.html` and set `data-thread` to `visual`, `play` or `agents` so the filters pick it up.

Images are shown as blue cyanotype prints until a visitor hovers over them. Give a chart or a screenshot with a white background the class `print neg`, a dark or photographic image `print`, and a drawing that is already blue `print art`.

## Reinforcement learning page

`rl/index.html` is a page of its own at https://arnavlab.github.io/rl/, linked from the research thread and the project tile on the main page. Its papers sit in `<li class="paper">` blocks grouped by topic: intrinsic motivation, delay discounting, risk and strategy games. Copy a block to add a paper. The Derek Martin papers and dissertation have empty placeholder links waiting for their addresses, and review mode marks two sentences written without the paper in hand.

## Analytics

Visits are counted with GoatCounter, which sets no cookies, so the site needs no consent banner. The dashboard is at https://arnavsite.goatcounter.com. The script tag is at the end of `index.html`, `rl/index.html` and `404.html`; on the 404 page it records the missing address, which shows broken links pointing at the site.

Clicks on links that leave the site are counted as events, named `out/` plus where they go (for example `out/doi.org/10.65109/qukg3251` or `out/arxiv.org/abs/2410.12197`), with the paper or project title as the label. Clicks on the email link count as `email`; the address itself is never sent. The code is the Analytics part of `assets/js/site.js`.

To keep your own visits out of the numbers, open the site once in each browser you use with `#toggle-goatcounter` at the end of the address. GoatCounter does not count visits from `localhost`.

## People photos

Sasha Azad's photo and yours come from the 2023 lab site. Everyone else has a drawn placeholder. To use their GitHub profile pictures:

```sh
python3 scripts/add_github_photos.py --list          # who has a known GitHub account
python3 scripts/add_github_photos.py nitish-talekar  # one person
python3 scripts/add_github_photos.py --all           # everyone listed
```

Look at each downloaded picture before committing. To use a headshot someone sends you instead, save it as `assets/img/people/<slug>.jpg` and run the script with `--file <slug>`.

## Slides, posters and other placeholder links

Papers, courses and projects carry placeholder links such as `<a href="" data-kind="slides">Slides</a>`. A link with an empty `href` is hidden on the public site. Put the address in, for example a Google Slides link or a PDF saved under `assets/slides/`, and the link appears. Every paper has Slides and Poster placeholders, every course has Syllabus and Student work, and the negotiation game has Technical report and Symposium slides. Review mode (below) shows the ones still empty.

## News

The News section near the top lists talks, press coverage, awards, appointments and papers, newest first. Items from before 2023 sit in a folded "Earlier news" list. To add an item, copy a `news-item` block. Set the date, the kind (`talk`, `press`, `award`, `paper` or `appointment`) and the text. Point the related link at a project or paper on the page, such as `#project-cif-ck` or `#pub-forbes-2024`. Article, slides, video and audio links are placeholders like the others: fill in the `href` to show them.

## Student work

The Teaching section ends with a Student work area for games, research projects and demos. It stays hidden while it holds only placeholders. To add an entry, fill in one of the `show-item` blocks in `index.html`:
- Put an image in place of the `show-frame` div, for example `<div class="print"><img src="assets/img/showcase/name.webp" alt="..."></div>`.
- Fill in the course and term, the title and a sentence about the work, and the links.
- Remove `placeholder` from the item's class.

Then remove `empty` from `<div class="showcase empty">` to show the area. Delete any template blocks you don't use.

## Lab logo

The ARNAV Lab logo, `assets/img/arnav-lab-logo.png`, appears twice: at the top left of the menu bar on every page, where it links home, and next to the name, where it links to the lab on GitHub. The header is dark blue, so the logo is shown as a negative: white where the original is black, with the paper made transparent. To replace it, run the black-on-white original through the script, which trims the margins and writes the PNG:

```sh
python3 scripts/make_logo.py path/to/logo.png
```

If the new file has a different shape, update the `width` and `height` on the logo images to match: the one in the menu bar of `index.html` and `rl/index.html` (height 40), and the `<img class="lab-logo">` next to the name (height 88).

## Email address

The address is not written anywhere in the page source, so scrapers reading the HTML do not find it. `index.html` stores it reversed and base64-encoded in two halves (`data-u` and `data-d` on the contact block), and `assets/js/site.js` assembles a mailto link only when a visitor clicks "Show email address" or the Email link at the top. Visitors without JavaScript see it written backwards in the source and displayed the right way round by CSS. To change it, encode each half with `printf %s 'name' | rev | base64`.

## Review mode

Facts that still need checking carry a `data-verify` note. Open the site with `?review` or `#review` at the end of the address (for example `index.html?review`) to see each one outlined in red with its note. Review mode also shows empty placeholder links, marked +, and the Student work area while it is still empty. When a fact is confirmed, delete its `data-verify` attribute.

## Preview locally

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Credits

Project images come from the lab's own repositories: the EMPATH study figures, the opinion dynamics paper (Talekar and Jhala, ACS 2025), the multipurpose social sim wiki, the Emma's Journey title screen, Runestead and the reinforcement learning benchmark chart from Natyalipi (formerly ASCIIForge). The other drawings in `assets/img/work/` were made for this site.

Type is [Archivo](https://github.com/Omnibus-Type/Archivo) by Omnibus-Type, self-hosted under the SIL Open Font License (`assets/fonts/OFL.txt`).
