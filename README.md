# spinny-wheely-thing

A spinning wheel that randomly picks from a list of options.

> [!WARNING]
> This project was built almost entirely by an AI coding agent. It is **very** vibey. Tread accordingly.

## Usage

Options are driven by query parameters — share or bookmark a URL to preserve your list:

```
/?option=Pizza&option=Tacos&option=Sushi
```

Click **Edit** to manage options in the browser. The URL updates live, including `?edit=true` to reopen the dialog on reload. Up to 30 options are supported.

Wedge colours are generated from a rainbow, so any number of options gets evenly spaced hues, with label colours chosen for readable contrast.

> [!NOTE]
> When opened straight from disk (`file://`) browsers block URL updates, so edits still work but the address bar won't change. Host the page to get shareable links.

## Dev

```sh
pnpm dev      # start dev server
pnpm build    # type-check + production build
pnpm preview  # serve the production build
```

## Running without npm

`pnpm build` writes a single self-contained `dist/index.html` (JS and CSS inlined, relative paths). Copy that file to any static host, or just open it in a browser. The Inter font loads from Google Fonts and falls back to the system font when offline.
