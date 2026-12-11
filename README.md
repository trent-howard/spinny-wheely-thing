# 🎡 spinny-wheely-thing

**Can't decide? Spin it.** Pop in some names (or lunch spots, or movies) and let a big, shiny, satisfying wheel make the call. No accounts, no sign-up, no install, nothing to host. 🎲

**[👉 Spin the wheel](https://spinny-wheely-th.ing/)**

<img src="docs/images/desktop.png" alt="The spinny-wheely-thing interface on a desktop, with a winner glowing on the wheel" />

## 🙌 Great for

- 🧍 **Stand-up.** Who goes first today? Spin it and end the awkward silence.
- 🎪 **Team ceremonies.** Pick the retro facilitator, the demo order or the note-taker. Nobody can say you played favourites.
- 🍕 **Lunch.** Put in the places you'd all be happy with and accept your fate.
- 🎬 **Movie night.** Settle it before the trailers are over.
- ☕ **Whose round is it?** Coffee runs, tea rounds, dishes, who drives.
- 🎟️ **Giveaways and games.** Raffles, trivia order, charades teams, anything with a "who's next?" in it.

## 💛 What's to love?

- 🚫 **Nothing to sign up for.** No accounts, no backend, no tracking. Everything happens in your browser, and your names never leave it.
- ⚖️ **Properly fair.** Every option has an equal chance, and the wheel always stops dead centre on a winner, so there's no arguing about which wedge it landed on.
- 🔗 **Your list lives in the link.** Bookmark it or drop it in your team chat and everyone gets the same wheel. Make one for stand-up, one for lunch and one for movie night.
- 📋 **Share the result.** One click copies a picture of the wheel and the winner, ready to paste into Slack, Teams or wherever you chat.
- 🌈 **Looks good at any size.** 3 options or 30, with emojis and long names. It all lays itself out neatly.
- 📱 **Works on your phone.** Hold it upright and the wheel zooms in on the pointer while it spins, so the names are big enough to read from across the table.

## 📸 See it in action

Here's what **Copy image** gives you. It's ready to paste into a chat:

| Who runs stand-up?                                                  | What's for lunch?                                          | Very long names                                                        |
| ------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| <img src="docs/images/default-names.png" alt="The default wheel" /> | <img src="docs/images/foods.png" alt="A wheel of foods" /> | <img src="docs/images/long-names.png" alt="A wheel with long names" /> |

## 🚀 Three ways to use it

You can use it with no setup at all, and nothing here needs an account.

1. **Use it online.** Open **[the hosted version](https://spinny-wheely-th.ing/)**. That's it.
2. **Use it without hosting it at all.** The app can be built as a single HTML file (`pnpm build:single`). Download that `index.html` from the [latest release](../../releases/latest), double-click it and it works offline, on a plane, or on a locked-down work laptop. 📂 (One catch: from a file on disk the address bar can't update, so there's no shareable link. Everything else works.)
3. **Host it yourself.** Drop that one file, or the folder from `pnpm build`, on any static host (GitHub Pages, Netlify, an S3 bucket, an internal wiki server) and you have your own copy.

Want to build it from source? See [Development](#-development).

## ✏️ Using it

1. **Add your options.** Hit **Edit** and type up to 30 names or options, one per line or separated by commas. Add an emoji if you like (`Pizza 🍕`).
2. **Spin.** Click the hub or the **Spin** button.
3. **Share.** Close the winner panel, copy the image, or spin again if you're feeling brave.

Tips:

- 🔖 Your options are saved in the page's URL, so bookmark it to keep a team's wheel.
- ✨ Add `?edit=true` to the link to open the edit dialog as soon as the page loads.

> [!NOTE]
> This was built almost entirely by an AI coding agent, so it's **very** vibey. It's been tested a lot, but tread accordingly. 🤖✨

<details>
<summary><b>🎛️ Configuration</b></summary>

The look and feel is controlled by constants at the top of `src/main.ts`. Change a value, rebuild, and you're done. 🛠️ There's no settings screen and nothing to set in the URL.

| Constant             | Default  | What it does                                                                          |
| -------------------- | -------- | ------------------------------------------------------------------------------------- |
| `SNAP_ENABLED`       | `true`   | Ratchet mode. Set to `false` for a smooth glide that can stop anywhere.               |
| `SNAP_STRENGTH`      | `0.5`    | 0 to 1. How firmly the wheel lingers on each name (0 is smooth, 1 is a firm ratchet). |
| `SNAP_SETTLE_WEDGES` | `1`      | How many wedges from the end the wheel starts easing onto the winner.                 |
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

</details>

<details>
<summary><b>🔧 How it works</b></summary>

- 🖌️ The wheel is drawn on a `<canvas>`, and every frame it redraws all the wedges at the current rotation.
- 🌀 A spin starts at a random speed from a random angle. Each frame the speed is multiplied by a friction factor until it drops below a tiny threshold, and then the wheel stops.
- 🏁 The winner is whichever wedge is under the pointer when it stops, found by reversing the rotation.
- 🎨 `src/palette.ts` makes the colours. It spaces hues evenly around the colour wheel, makes a lighter shade for the hub end of each gradient, and picks black or white label text by comparing contrast ratios.
- 🔄 Options are read from the URL on load and written back when you save. The colours are rebuilt whenever the options change.

</details>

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
