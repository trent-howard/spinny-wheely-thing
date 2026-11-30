# 🎡 spinny-wheely-thing

Can't decide who's making the coffee, hosting the meeting or picking the restaurant? Chuck the names in, give the wheel a spin and let fate sort it out. 🎲

Everything runs in your browser. No backend, no accounts, no tracking. 🕵️‍♀️🚫

> [!WARNING]
> This project was built almost entirely by an AI coding agent. It is **very** vibey. Tread accordingly. 🤖✨

## ✨ What it does

- 🎯 **Spin to pick.** Smack the big hub (or the **Spin** button) and the wheel whooshes round, slows down with a satisfying bit of friction, and lands on a winner. The pointer lives on the right-hand side.
- ✏️ **Edit your options.** Hit **Edit** and type one option per line, or separate them with commas. Up to 30 options fit on the wheel.
- 🔗 **Shareable links.** Your options live in the URL, so you can bookmark a list or send it to a friend and they get the same wheel.
- 🌈 **Rainbow colours, made to order.** Colours are generated from however many options you have, so 3 options or 30 options all look good. Labels flip between black and white for the best contrast, so everyone's name stays readable. 👀
- 🎉 **Confetti!** When the wheel stops, the winner gets a proper celebration in the wheel's own colours.
- 📋 **Copy the champion.** Hit **Copy image** to grab a card showing the wheel and the winner. Paste it straight into Slack, Teams or whatever chat you use, so everyone can see exactly who won the spin. 🏆 If your browser won't let us touch the clipboard, we'll download the PNG instead.
- 📱 **Works on phones too.** The wheel resizes to fit your screen.
- 📦 **One-file build.** The production build is a single HTML file. Host it anywhere, or just double-click it.

## 🚀 Using it

### Picking options

Options come from `option` query parameters. Add as many as you like, up to 30:

```
/?option=Pizza&option=Tacos&option=Sushi
```

No `option` parameters? You get a friendly list of 21 default names, each with an animal buddy. 🦊🐻🦁

Click **Edit** to change the list in the browser. When you save, the URL updates to match, so copy it and share away. Add `?edit=true` to open the edit dialog as soon as the page loads.

### Spinning

Click the hub or **Spin**. The buttons are switched off while the wheel is turning, so no cheating. 🙅 When it stops, the winner panel pops up. Close it, copy the image, or spin again if you're feeling brave.

### Opening the file directly 📂

You can open the built page straight from disk (`file://`) and it all works. The one catch is that browsers won't let the page update its own URL there, so editing works but the address bar doesn't change and you can't copy a shareable link. Host it somewhere (GitHub Pages is great) to get shareable links back. 🔗

## 🔧 How it works

- 🖌️ The wheel is drawn on a `<canvas>`, and every frame it redraws all the wedges at the current rotation.
- 🌀 A spin starts at a fixed speed from a random angle. Each frame the speed is multiplied by a friction factor until it drops below a tiny threshold, and then the wheel stops.
- 🏁 The winner is whichever wedge is under the pointer when it stops, found by reversing the rotation.
- 🎨 `src/palette.ts` makes the colours. It spaces hues evenly around the colour wheel, makes a lighter shade for the hub end of each gradient, and picks black or white label text by comparing contrast ratios.
- 🔄 Options are read from the URL on load and written back when you save. The colours are rebuilt whenever the options change.

## 🧑‍💻 Development

You'll need [Node.js](https://nodejs.org/) and [pnpm](https://pnpm.io/).

```sh
pnpm install      # install dependencies
pnpm dev          # start the dev server
pnpm build        # type-check and make the production build in dist/
pnpm preview      # serve the production build
pnpm lint         # run ESLint
pnpm format       # tidy up with Prettier
pnpm format:check # check formatting (CI runs this too)
```

### 🗺️ Where things live

| Path             | What it does                                           |
| ---------------- | ------------------------------------------------------ |
| `index.html`     | Page markup: wheel, hub button, winner panel, dialog   |
| `src/main.ts`    | App logic: options, spinning, drawing, confetti, share |
| `src/palette.ts` | Rainbow palette and contrast helpers                   |
| `src/style.css`  | Styles                                                 |
| `vite.config.ts` | Vite config, including the single-file build           |

## 📦 Building and hosting

`pnpm build` writes a single, self-contained `dist/index.html`. The JavaScript and CSS are inlined and the paths are relative, so you don't need npm to run it. Copy the file to any static host, or just open it in a browser. 🎁

The Inter font loads from Google Fonts. If you're offline it politely falls back to your system font. 🔤

Pushes to `main` build the app and publish it to GitHub Pages through `.github/workflows/deploy.yml`. Pull requests run lint, format and build checks (`.github/workflows/quality.yml`), so keep those green! ✅
