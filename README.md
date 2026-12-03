# 🎡 spinny-wheely-thing

Can't decide who's making the coffee, hosting the meeting or picking the restaurant? Chuck the names in, give the wheel a spin and let fate sort it out. 🎲

Everything runs in your browser. No backend, no accounts, no tracking. 🕵️‍♀️🚫

> [!WARNING]
> This project was built almost entirely by an AI coding agent. It is **very** vibey. Tread accordingly. 🤖✨

<img src="docs/images/desktop.png" alt="The spinny-wheely-thing interface on a desktop, with a winner glowing on the wheel" />

## ✨ What it does

- 🎯 **Spin to pick.** Smack the big hub (or the **Spin** button) and the wheel whooshes round, slows down with a satisfying bit of friction, and lands on a winner. The pointer lives on the right-hand side.
- ✏️ **Pick your people.** Hit **Edit** and add up to 30 names, optionally with emojis.
- 🔠 **Long names behave.** Names run from the hub out to the rim. A long one shrinks to fit, wraps onto two lines when the wedge is wide enough, and as a last resort ends in an ellipsis. The winner panel always shows the full name.
- 🔗 **Saved in the link.** Your names live in the URL, so bookmark it to reuse with your team or friends.
- 🌈 **Rainbow colours, made to order.** Colours are generated from however many options you have, so 3 options or 30 options all look good. Labels flip between black and white for the best contrast, so everyone's name stays readable. 👀
- 🎉 **Confetti and a glow!** The name under the pointer glows as the wheel turns, and when it stops the winner shines brighter than everything else in a soft bloom of light, with a proper celebration in the wheel's own colours.
- 📋 **Copy the champion.** Hit **Copy image** to grab a card showing the wheel and the winner. Paste it straight into Slack, Teams or whatever chat you use, so everyone can see exactly who won the spin. 🏆 If your browser won't let us touch the clipboard, we'll download the PNG instead.
- 📱 **Made for phones.** Hold it upright and the wheel zooms in on the pointer side while it spins, so the names are big and the whole screen is used.
- 📦 **Optional one-file build.** Run `pnpm build:single` to get a single HTML file. Host it anywhere, or just double-click it.

## 📸 See it in action

Here is what **Copy image** gives you for three different wheels, ready to paste into a chat. The winner glows while everything else dims back.

| The default names                                                   | Lunch options                                              | Very long names                                                        |
| ------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| <img src="docs/images/default-names.png" alt="The default wheel" /> | <img src="docs/images/foods.png" alt="A wheel of foods" /> | <img src="docs/images/long-names.png" alt="A wheel with long names" /> |

Long names shrink, wrap onto extra lines and only then truncate, so nothing spills out of its wedge. The winner caption wraps too, so the full name is always shown.

## 🚀 Using it

### Picking your people 🧑‍🤝‍🧑

Click **Edit** and add up to 30 names, optionally with emojis (like `Aiko 🦊`). Put one per line, or separate them with commas. ✏️

### Saving your team 💾

Your names are saved in the page's URL. Just copy the current link and bookmark it to reuse with your team, friends, or whoever else is spinning. 🔖 Add `?edit=true` to the link to open the edit dialog as soon as the page loads.

### Spinning

Click the hub or **Spin**. The buttons are switched off while the wheel is turning, so no cheating. 🙅 When it stops, the winner panel pops up. Close it, copy the image, or spin again if you're feeling brave.

The wheel clicks from the centre of one name to the next like a ratchet and always comes to rest dead centre on the winner, so there's never any doubt about who won. 🎰

Whatever name is under the pointer glows as the wheel turns, and when it stops the winner shines: brighter, more saturated and haloed, while the rest of the wheel dims back. ✨ The winner card you copy shows the same glow.

Both of those are optional and tweakable. See the Configuration section below.

### On a phone 📱

Hold your phone upright and the wheel is a neat circle while you wait. Hit spin and it zooms in on the right-hand side, the part with the pointer, so the names are big and easy to read and the wheel uses nearly all the screen above the buttons. 🔍 The word SPIN fades out as the hub slides off the edge, and the Edit and Spin buttons stay pinned to the bottom, so nothing important is ever covered. Close the winner (or tap Edit) and it zooms back out. Landscape phones, tablets and desktops keep the normal full wheel.

### Opening the file directly 📂

You can open the built page straight from disk (`file://`) and it all works. The one catch is that browsers won't let the page update its own URL there, so editing works but the address bar doesn't change and you can't copy a shareable link. Host it somewhere (GitHub Pages is great) to get shareable links back. 🔗

## 🎛️ Configuration

The look and feel is controlled by constants at the top of `src/main.ts`. Change a value, rebuild, and you're done. 🛠️ There's no settings screen and nothing to set in the URL.

| Constant             | Default  | What it does                                                                          |
| -------------------- | -------- | ------------------------------------------------------------------------------------- |
| `SNAP_ENABLED`       | `true`   | Ratchet mode. Set to `false` for a smooth glide that can stop anywhere.               |
| `SNAP_STRENGTH`      | `0.5`    | 0 to 1. How firmly the wheel lingers on each name (0 is smooth, 1 is a firm ratchet). |
| `SNAP_SETTLE_MS`     | `900`    | Milliseconds the wheel takes to ease onto the winner at the end.                      |
| `HIGHLIGHT_ENABLED`  | `true`   | The glow, winner spotlight and dimming. Set to `false` for the plain wheel.           |
| `SPIN_GLOW`          | `0.45`   | How strong the glow is while spinning, as a fraction of the final glow.               |
| `HIGHLIGHT_DIM`      | `0.4`    | How much the rest of the wheel darkens once a winner is chosen (0 to 1).              |
| `GLOW_BLUR`          | `0.06`   | How far the glow reaches, as a fraction of the wheel's size.                          |
| `GLOW_FADE_MS`       | `200`    | How quickly the glow fades in and out, in milliseconds.                               |
| `PHONE_ZOOM_ENABLED` | `true`   | Zoom in on the right-hand side of the wheel while spinning on a portrait phone.       |
| `PHONE_ZOOM_MS`      | `700`    | How long the zoom in and out takes, in milliseconds.                                  |
| `PHONE_ZOOM_PAD`     | `12`     | Pixels of breathing room around the zoomed wheel.                                     |
| `MIN_SPEED`          | `0.28`   | Slowest launch speed, in radians per frame. Each spin picks a random speed.           |
| `MAX_SPEED`          | `0.4465` | Fastest launch speed. Keep the gap at two or more whole turns for a fair spin.        |
| `FRICTION`           | `0.987`  | How quickly it slows down (closer to 1 spins for longer).                             |
| `MAX_OPTIONS`        | `30`     | The most names the wheel can hold.                                                    |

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
pnpm build:single # same, but as one self-contained dist/index.html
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
| `vite.config.ts` | Vite config, including the optional single-file build  |

## 📦 Building and hosting

`pnpm build` writes the normal build to `dist/`. The paths are relative, so you can host the folder anywhere. 🎁

Want just one file? Run `pnpm build:single`. It writes a self-contained `dist/index.html` with the JavaScript and CSS inlined. Copy it to any static host, or just open it in a browser.

The Inter font loads from Google Fonts. If you're offline it politely falls back to your system font. 🔤

Pushes to `main` build the app and publish it to GitHub Pages through `.github/workflows/deploy.yml`. Pull requests run lint, format and build checks (`.github/workflows/quality.yml`), so keep those green! ✅
