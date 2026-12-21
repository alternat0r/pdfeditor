# Development

[Documentation home](README.md)

## Build and test

Install [Node.js 24](https://nodejs.org/) and open a terminal in the project folder. Run:

```sh
npm ci
npm run build
```

Open `dist/index.html` in Chrome. You can copy this file anywhere and rename it `pdfeditor.html`. You don't need to run a server.

To run the browser tests, install Google Chrome and run `npm test` after the build.

Other commands:

| Command               | What it does                                             |
| --------------------- | -------------------------------------------------------- |
| `npm run format`      | Formats the code with Prettier                           |
| `npm run screenshots` | Retakes the documentation screenshots from the built app |

## Project layout

| Folder     | Contents                                                                               |
| ---------- | -------------------------------------------------------------------------------------- |
| `src/`     | The app: `app.js` is the entry point, `shell.html` the page and `style.css` the styles |
| `public/`  | Web app manifest and icons                                                             |
| `scripts/` | Build and screenshot scripts                                                           |
| `tests/`   | Browser tests, run in order by `run.mjs`                                               |
| `docs/`    | This documentation                                                                     |
| `dist/`    | Build output (not committed)                                                           |

## Host on GitHub Pages

If your repository supports GitHub Pages, go to **Settings → Pages** and choose **GitHub Actions** as the source. Push to `main` or run **Publish pdfeditor** from the **Actions** tab. The workflow builds and tests the app, then publishes the `dist` folder.
