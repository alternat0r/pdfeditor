# pdfeditor

**[Open pdfeditor in your browser](https://alternat0r.github.io/pdfeditor/)**

Use pdfeditor to add notes, sign a PDF by hand, or combine several PDFs into one file. It runs in your browser, even offline. Your PDFs stay on your device. The app does not upload them.

## Get started

Open `pdfeditor.html` in Chrome. If you downloaded the source code from GitHub, [build the app first](#build-the-app).

1. Click **Open PDF files** or drag a PDF into the editor.
2. Choose a tool. For example, select **Text**, click where you want a note, and type it.
3. Click **Save PDF** to download an edited copy. Your original file stays unchanged.

**Save before you close or refresh the tab.** The editor does not save your work automatically.

## Work with several PDFs

Open several files at once or drop them into the editor. Each PDF opens in its own tab. Click **Open PDF** to add more tabs. Each tab keeps its own page, zoom, edits and undo history.

A dot next to the file name means you have unsaved changes. **Save PDF** downloads only the current tab. Click the **×** next to a file name to close it.

## Find a page

Scroll through the thumbnails on the left and click a page to edit it. The current page has a highlighted border. Use the **Page thumbnails** button at the start of the toolbar to hide or show the list. On small screens, the list starts closed.

## Browse five pages at a time

Click **5-page view** to see a group of pages. Use the arrows to move to the next or previous five. Click a preview to edit that page. Each tab remembers its view.

Use **+** or **−** to zoom in or out. You can also type a percentage from 10 to 500 and press Enter. Click **Fit width** to return to the default view.

## Common tasks

| Task | How to do it |
| --- | --- |
| Draw a signature | Select **Pen / Sign** and draw on the page. |
| Highlight a passage | Select **Highlight** and drag across the text. |
| Add a picture | Click **Image**, choose a PNG or JPEG, then drag a box on the page. |
| Combine PDFs | Click **Append PDF** to add one or more files to the end of the current document. |
| Change the page order | Choose a page, then click **Move earlier** or **Move later**. |
| Save one page as a PDF | Choose the page and click **Save this page**. |

You can also rotate or delete the selected page. Use **Undo** to reverse a change or **Redo** to put it back.

## Use it offline

If you're using the web version, click **Download offline app** and keep `pdfeditor.html`. That file contains the whole editor. You can copy it to another computer and open it in Chrome without an internet connection.

## Before you share a PDF

- You can add text, but you can't change the original words. The editor saves your notes and drawings as images on the page.
- **Drawing over private information does not remove it.** Use a dedicated redaction tool to remove sensitive text.
- The editor can't open password-protected PDFs.
- Check the saved copy before sharing it. Forms and bookmarks may not carry over, and editing a digitally signed PDF can invalidate its signature.

## Build the app

Install [Node.js 24](https://nodejs.org/) and open a terminal in the project folder. Run:

```sh
npm ci
npm run build
```

Open `dist/index.html` in Chrome. You can copy this file anywhere and rename it `pdfeditor.html`. You don't need to run a server.

To run the browser tests, install Google Chrome and run `npm test` after the build.

## Host on GitHub Pages

If your repository supports GitHub Pages, go to **Settings → Pages** and choose **GitHub Actions** as the source. Push to `main` or run **Publish pdfeditor** from the **Actions** tab. The workflow builds and tests the app, then publishes the `dist` folder.

## License

[GNU General Public License, version 3](LICENSE)
