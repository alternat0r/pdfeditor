<h1 align="center">pdfeditor</h1>

<p align="center">
  <a href="https://alternat0r.github.io/pdfeditor/"><img src="https://img.shields.io/badge/Open_pdfeditor-096855?style=for-the-badge" height="40" alt="Open pdfeditor in your browser"></a>
</p>

<h2 align="center"><a href="https://alternat0r.github.io/pdfeditor/">https://alternat0r.github.io/pdfeditor/</a></h2>

<p align="center">
  <a href="https://github.com/alternat0r/pdfeditor/actions/workflows/pages.yml"><img src="https://github.com/alternat0r/pdfeditor/actions/workflows/pages.yml/badge.svg?branch=main" alt="Build, tests and deployment status"></a>
  <a href="docs/install-and-offline.md#use-it-offline"><img src="https://img.shields.io/badge/works-offline-096855" alt="Works offline: see instructions"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPLv3-blue" alt="GNU GPL version 3 license"></a>
</p>

Edit text, add notes, sign documents by hand or combine PDFs in your browser. Your files stay on your device, even when you use the online version.

![pdfeditor with a PDF open](docs/images/editor.png)

## What you can do

- Change existing text, or add text, notes, shapes, highlights and signatures
- Compare two or three documents side by side, and close tabs with a right-click menu
- Merge PDF, PNG and JPEG files, extract pages, split a PDF into several files, and reorder, rotate or delete pages
- Convert to Word, Excel, JPG or text, and set a PDF password
- Fill and create forms, and add clickable links
- Open password-protected PDFs, and share as a PDF or encrypted ZIP
- Back up settings and recent files automatically to a folder, Telegram or both
- Add text or image watermarks, and print
- Work offline with a single downloadable file, and share the link with a friend from the start page

## Screenshots

| Edit existing text                                  | Highlight and sign                                   |
| --------------------------------------------------- | ---------------------------------------------------- |
| ![Editing existing text](docs/images/edit-text.png) | ![Highlight and signature](docs/images/annotate.png) |
| **Five pages at a time**                            | **Dark mode**                                        |
| ![Five-page view](docs/images/five-pages.png)       | ![Dark mode](docs/images/dark-mode.png)              |
| **Start page**                                      | **Merge, extract and split**                         |
| ![Start page](docs/images/home.png)                 | ![Splitting a PDF](docs/images/split.png)            |
| **Compare side by side**                            | **Tab menu**                                         |
| ![Comparing documents](docs/images/compare.png)     | ![Tab menu](docs/images/tab-menu.png)                |

## Get started

1. Open [pdfeditor](https://alternat0r.github.io/pdfeditor/). There's nothing to install.
2. Click **Open PDF files** or drag a PDF into the editor.
3. Make your changes and click **Save PDF**. Your original file stays unchanged.

**Save before you close or refresh the tab.** The editor does not save your work automatically.

## Documentation

**[Read the full documentation](docs/README.md)** for step-by-step guides with screenshots. In the app, choose **Help > Documentation**.

## Build

With [Node.js 24](https://nodejs.org/) installed, run `npm ci` and `npm run build`, then open `dist/index.html`. See [Development](docs/development.md).

## Report an issue

Found a bug or have an idea? [Open an issue](https://github.com/alternat0r/pdfeditor/issues/new/choose). Please include:

- What you did, what you expected and what happened
- Your browser, operating system and the version shown in **Help > About**
- A screenshot or a small sample PDF, if it helps

**Issues are public.** Don't attach private documents or passwords. For a security problem, open an issue that asks for a private contact, without describing the flaw.

## Contribute

Fixes, features and documentation improvements are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[GNU General Public License, version 3](LICENSE)
