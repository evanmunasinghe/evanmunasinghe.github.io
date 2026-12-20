# Evan Munasinghe — Portfolio

Personal portfolio of **Evan Munasinghe**, full-stack developer and founder of Aureus Technologies, Sri Lanka.

Live at **https://evanmunasinghe.dev**

## What's inside

- **Space mode** (`space.js`): each section is a low-poly planet, and a rocket flies between them. The section opens on a glass panel beside the planet. Navigate with the dock, the arrow keys, by clicking a planet, or with links like `/#projects`. The planets have their own landmarks: a cabin on About, crystals on Skills (hover a skill card to light one), a moon per job on Experience, a satellite per project on Projects, and a radio dish on Contact.
- **Phones and tablets**: on phones and portrait tablets the section opens in a bottom sheet under the planet. Tap its handle to pull it up and read more. Swipe left or right on the planet to fly to the next or previous one. On small phones the dock shows dots plus the name of the current planet. Rendering is lighter on touch devices, and drops to fewer pixels automatically if the first seconds run slowly.
- **The face** (`buildFace` in `space.js`): a huge, faint face made of glow and star dust watches from deep space behind the planets. It's a generic mask drawn in code (`faceMask`), not an image file. Its eyes open and follow the rocket during flights, open every 32 seconds for a while on their own, and follow your cursor if you hover over the face.
- **Plain page**: the same HTML as one scrolling page. Switch with the **Classic view / Space view** button in the top bar (the choice is remembered), or use `?text` in the URL. You also get it with *reduce motion* turned on, no WebGL, or if Three.js fails to load. Search engines and llms.txt read this version.
- **Hero** with a typing role line, photo, and social links
- **Why work with me**: three short value cards
- **Tech expertise**: skills grouped by area, each with its logo
- **Experience & education** timeline
- **Projects showcase** with screenshots, live links, and filters (Business systems, Web & mobile, University)
- **Contact form** that opens WhatsApp with a ready-to-quote brief (project type, budget, timeline)
- **Skill chips** that filter the projects to the ones using that skill
- **Case-study pages** with Share and previous/next links (`case.js`)

It's a plain static site: HTML, CSS, and vanilla JavaScript. No build step and nothing to install. Three.js (pinned to 0.170.0) loads from jsDelivr through the import map in `index.html`.

## Run it locally

```bash
python3 -m http.server
```

Then open http://localhost:8000.

## Project structure

```
index.html          page content
styles.css          all styling (colours are CSS variables at the top)
space.js            3D planets + rocket (space mode); planet looks are in LOOKS at the top
script.js           typing effect, mobile menu, active nav link, project + skill filter, contact form, copy email
case.js             Share button on case studies
cv.html             CV page (source for the PDF)
projects/           case-study pages
llms.txt            site summary for LLM crawlers
assets/
  bg.webp           background image
  music.mp3         hero background music loop (made with ffmpeg)
  evan-munasinghe.jpeg, *-logo.*   photo and company logos
  thumbs/           compressed project screenshots used on the cards
  case/             full-width screenshots for the case-study pages
  tech/             technology logos (SVG)
```

## Common edits

**Add a planet:** add a `<section id="...">` inside `<main>` and give it an entry in `LOOKS` in `space.js` (colours, size, landmark). Sections with no entry only appear on the plain page. The Certificates section already has one, so it becomes a planet when you uncomment it.

**Add a project:** copy one `<article class="card project">` block in `index.html`. Set `data-cat` to `business`, `web`, or `uni` so the filters pick it up.

**Add a project screenshot:** make a small copy so the page stays fast, then point the card's `<img>` at it.

```bash
cwebp -q 78 -resize 800 0 your-shot.png -o assets/thumbs/name.webp
```

**Add a certificate:** scan or photo it, then make a full-size copy and a thumbnail, and copy the card in the Certificates section of `index.html`.

```bash
cwebp -q 80 -resize 1600 0 scan.jpg -o assets/certs/name.webp
cwebp -q 70 -resize 96 0 scan.jpg -o assets/certs/name-thumb.webp
```

**Add a technology logo:** download it from Simple Icons and add a chip in the Tech expertise section.

```bash
curl -o assets/tech/name.svg https://cdn.simpleicons.org/<slug>
# dark logos: https://cdn.simpleicons.org/<slug>/white
```

**Update the CV:** edit `cv.html` and push. A GitHub Action (`.github/workflows/cv.yml`) rebuilds `assets/Evan-Munasinghe-CV.pdf` and commits it. To build it locally instead:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --no-pdf-header-footer \
  --print-to-pdf=assets/Evan-Munasinghe-CV.pdf cv.html
```

**Add an icon:** download its SVG from Font Awesome Free, copy the `<path>` into a new `<symbol id="name" viewBox="...">` in `assets/icons.svg`, then use it with `<svg class="fa" aria-hidden="true"><use href="assets/icons.svg#name"/></svg>`.

**Add a case study:** copy `projects/invotron.html`, change the text, and add a `cwebp`-compressed screenshot to `assets/case/`. Link it from the project card and add the URL to `sitemap.xml` and `llms.txt`.

**Change colours:** edit the variables in `:root` at the top of `styles.css` (`--purple` and `--cyan` are the two accent colours).

## Deploy

The site is served by GitHub Pages from the `main` branch, on the custom domain evanmunasinghe.dev (DNS managed in Vercel, `CNAME` file in the repo). Push to `main` and it updates within a minute or two.

## Credits

- Tech logos: [Simple Icons](https://simpleicons.org) (CC0) and [Devicon](https://devicon.dev) (MIT)
- Icons: [Font Awesome](https://fontawesome.com) Free (CC BY 4.0), bundled as an SVG sprite in `assets/icons.svg`
- Font: [Plus Jakarta Sans](https://fonts.google.com/specimen/Plus+Jakarta+Sans) (SIL OFL), self-hosted in `assets/fonts/`

© 2026 Evan Munasinghe
