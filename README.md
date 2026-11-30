# spinny-wheely-thing

A spinning wheel that randomly picks from a list of options. Put in some names, spin, and let the wheel decide. Everything runs in the browser: there is no backend, no account and no tracking.

> [!WARNING]
> This project was built almost entirely by an AI coding agent. It is **very** vibey. Tread accordingly.

## Features

- **Spin to pick.** Click the hub (or the **Spin** button) and the wheel spins up, slows down with friction, and lands on a winner. The pointer sits on the right-hand side of the wheel.
- **Editable options.** Click **Edit** to change the list. Put one option per line, or separate them with commas. Up to 30 options are supported.
- **Shareable links.** The current options live in the URL as query parameters, so you can bookmark or share a link to keep a list.
- **Generated rainbow colours.** Wedge colours are generated from the number of options, so any list gets evenly spaced hues. Each wedge has a gradient, and its label is black or white, whichever has better WCAG contrast.
- **Winner celebration.** When the wheel stops, the winner is announced with a confetti burst in the wheel's colours.
- **Shareable winner card.** **Copy image** puts a picture of the wheel and the winner on your clipboard. If the browser blocks clipboard images, it downloads a PNG instead.
- **Responsive.** The wheel scales to the window and works on phones as well as desktops.
- **Single-file build.** The production build is one self-contained HTML file that you can host anywhere or open straight from disk.

## Usage

### Choosing options

Options come from `option` query parameters. Add as many as you like, up to 30:

```
/?option=Pizza&option=Tacos&option=Sushi
```

With no `option` parameters, the wheel starts with a list of 21 default names.

Click **Edit** to manage the list in the browser. When you save, the URL updates to match, so you can copy it and share it. `?edit=true` reopens the edit dialog on load.

### Spinning

Click the hub or **Spin**. The buttons are disabled while the wheel is turning. When it stops, a winner panel appears. You can close it, or use **Copy image** to share the result. Spin again whenever you like.

### Opening the file directly

The built page works when opened straight from disk (`file://`). Browsers block URL updates on `file://` pages, so editing still works but the address bar won't change and you can't copy a shareable link. Host the page (for example on GitHub Pages) to get shareable links.

## How it works

- The wheel is drawn on a `<canvas>`. Every frame it redraws all wedges at the current rotation.
- A spin starts at a fixed speed from a random angle. Each frame the speed is multiplied by a friction factor until it drops below a threshold, then the wheel stops.
- The winner is the wedge under the pointer when the wheel stops, found by reversing the rotation offset.
- `src/palette.ts` generates the colours. It spaces hues evenly around the colour wheel, makes a lighter shade for the hub end of the gradient, and picks black or white label text by comparing contrast ratios.
- Options are read from the query string on load and written back when you save. Colours are rebuilt whenever the options change.

## Development

You need [Node.js](https://nodejs.org/) and [pnpm](https://pnpm.io/).

```sh
pnpm install     # install dependencies
pnpm dev         # start the dev server
pnpm build       # type-check and make the production build in dist/
pnpm preview     # serve the production build
pnpm lint        # run ESLint
pnpm format      # format with Prettier
pnpm format:check # check formatting (also run in CI)
```

### Project layout

| Path             | What it does                                           |
| ---------------- | ------------------------------------------------------ |
| `index.html`     | Page markup: wheel, hub button, winner panel, dialog   |
| `src/main.ts`    | App logic: options, spinning, drawing, confetti, share |
| `src/palette.ts` | Rainbow palette and contrast helpers                   |
| `src/style.css`  | Styles                                                 |
| `vite.config.ts` | Vite config, including the single-file build           |

## Building and hosting

`pnpm build` writes a single self-contained `dist/index.html`. The JavaScript and CSS are inlined and asset paths are relative, so you don't need npm to run it. Copy the file to any static host, or open it in a browser.

The Inter font loads from Google Fonts. When you are offline it falls back to the system font.

Pushes to `main` build the app and publish it to GitHub Pages through `.github/workflows/deploy.yml`. Pull requests run lint, format and build checks (`.github/workflows/quality.yml`).
