<h1 align="center">pdfeditor</h1>

<p align="center">
  <a href="https://alternat0r.github.io/pdfeditor/"><img src="https://img.shields.io/badge/Open_pdfeditor-096855?style=for-the-badge" height="40" alt="Open pdfeditor in your browser"></a>
</p>

<h2 align="center"><a href="https://alternat0r.github.io/pdfeditor/">https://alternat0r.github.io/pdfeditor/</a></h2>

<p align="center">
  <a href="https://github.com/alternat0r/pdfeditor/actions/workflows/pages.yml"><img src="https://github.com/alternat0r/pdfeditor/actions/workflows/pages.yml/badge.svg?branch=main" alt="Build, tests and deployment status"></a>
  <a href="#use-it-offline"><img src="https://img.shields.io/badge/works-offline-096855" alt="Works offline: see instructions"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPLv3-blue" alt="GNU GPL version 3 license"></a>
</p>

Edit text, add notes, sign documents by hand or combine PDFs in your browser. Your files stay on your device, even when you use the online version.

## Get started

Open [pdfeditor](https://alternat0r.github.io/pdfeditor/) in your browser. You don't need to install anything. To work without internet access, [download the offline app](#use-it-offline).

1. Click **Open PDF files** or drag a PDF into the editor.
2. Select **Edit text** to change existing words or **Add text** to type somewhere new.
3. Click **Save PDF** to download an edited copy. Your original file stays unchanged.

**Save before you close or refresh the tab.** The editor does not save your work automatically.

If you press F5, Ctrl+R or Cmd+R with a PDF open, the editor asks before refreshing when the browser allows it. Choose **Keep editing** or press Esc to stay. The browser's own refresh button may show its standard warning instead if you have unsaved changes.

## Open a password-protected PDF

Open the file as usual. If it needs a password, enter it and choose **Open PDF**. You can retry or cancel without closing your other tabs. The editor checks the password locally and does not save it in the recent files list.

PDFs with restricted permissions open in view-only mode. For editable protected files, the editor keeps the password in memory while the document is open. Saved and shared copies require the same password. Open protected files in separate tabs rather than merging them.

## Edit existing PDF text

1. Choose **Edit text**. Blue outlines show the text you can select.
2. Click an outlined word or line and type your correction. Clear the field to delete the text.
3. Press **Enter** or click **Apply**. Press **Esc** to cancel. Use **Undo** to reverse a change.

This changes the text in the PDF itself. The editor tries to keep the original font. If the font lacks characters you need, **Use Helvetica** replaces the selected text in a different font for basic Latin text.

PDFs often store a line in separate pieces. Edit one piece at a time and check the spacing. Longer text won't push other words out of the way. Scans, letters drawn as shapes and text inside nested graphics aren't editable with this tool.

## Forms

Click **Forms** to switch to the form tools. Choose **Done** to return to the main toolbar.

- **Fill a printed form:** Select **Text** and click where you want to type. You can also place a check mark, cross or dot. These marks stay on the page, but aren't interactive fields.
- **Create a fillable form:** Choose **Text field**, **Checkbox** or **Dropdown**. Click to use the default size or drag a box on the page. Give the field a unique name. For a dropdown, enter one option per line. Click **Apply**.
- **Change an existing field:** Choose **Edit fields** and click a blue outline. You can change the name, value, position, size and whether the field is required or read-only. You can also change existing radio selections and list boxes. Click **Delete** to remove a field.

Click **Save PDF** to download the form. Open it in a PDF reader to fill in the fields. The editor supports standard PDF forms (AcroForms), not XFA forms. Check the saved copy if the original uses scripts or special fonts.

## Add a clickable link

1. Choose **Link**. Click a blank spot for a new label, or drag a box around existing text or an image.
2. Choose **Website**, **Email address**, **Phone number** or **Page in this PDF**. Enter the destination or pick a page.
3. Enter the link text, or leave it blank to keep the content under a drawn box visible. Click **Apply**.

With **Link** selected, click a blue area to follow it. Use the pencil beside a new link to edit or delete it before saving. Internal links follow the destination page if you change the page order. Email and phone links depend on the PDF reader and the apps on your device.

## Change text you added

With **Add text** selected, click the text again to change it. Press Enter to keep the change or Esc to cancel. Click the trash icon to delete it. Drag the text to move it. You can undo each change.

## Recently opened PDFs

Close the last document tab to return to **Documents**. Click a file name to reopen the original PDF. Unsaved changes aren't included.

By default, this list disappears when you refresh or close the browser tab. On a private device, turn on **Keep recent PDFs on this device** to save up to five original PDFs in this browser profile. Anyone using the profile can open them. Use **Clear list** to remove the copies.

## Work with several PDFs

Open several files at once or drop them into the editor. Each PDF opens in its own tab. Click **Open PDF** to add more tabs. Each tab keeps its own page, zoom, edits and undo history.

A dot next to the file name means you have unsaved changes. **Save PDF** downloads only the current tab. Click the **×** next to a file name to close it.

## Find a page

Scroll through the thumbnails on the left and click a page to edit it. The current page has a highlighted border. Use the **Page thumbnails** button at the start of the toolbar to hide or show the list. On small screens, the list starts closed.

### Browse five pages at a time

Click **5-page view** to see a group of pages. Use the arrows to move to the next or previous five. Click a preview to edit that page. Each tab remembers its view.

## Zoom and dark mode

While editing a single page, use **+** or **−** to zoom in or out. For a specific size, type a percentage from 10 to 500 in the zoom box and press **Enter**. Click **Fit width** to return to the default view.

The editor starts with your device's light or dark theme. Click the moon or sun in the top right to switch. The browser remembers your choice. The theme doesn't change the colors in your PDF.

## Common tasks

Hover over a toolbar icon to see its name. On a small screen, swipe the toolbar sideways to see more tools.

| Task | How to do it |
| --- | --- |
| Draw a signature | Select **Pen / Sign** and draw on the page. |
| Highlight a passage | Select **Highlight** and drag across the text. |
| Draw a shape | Choose an ink color, click **Shapes**, then pick a rectangle, ellipse, line or arrow. Drag on the page to draw it. |
| Add a note | Click **Annotate**, click the page and type a note. Press Enter to add it on a yellow background. |
| Add a picture | Click **Image**, choose a PNG or JPEG, then click the page or drag a box to set its size. |
| Position new text | Text starts in black. Drag the handle beside the text while typing, or press Enter and drag the text itself with **Add text** selected. |
| Move text or a picture | Select **Move text or image** and drag the item. This works for added text, notes, pictures and reused signatures. |
| Insert a blank page | Click **Insert blank page** to add a page after the current one. It matches the current page's size and orientation. |
| Combine PDFs and images | Choose **File > Merge PDF or image** (or **Merge file**) to add PDF, PNG or JPEG files to the end of the current document. Each image becomes one page. |
| Find a command | The **File**, **Edit**, **View**, **Insert**, **Page** and **Help** menus list the available actions. |
| Change the page order | Choose a page, then click **Move earlier** or **Move later**. |
| Save one page as a PDF | Choose the page and click **Save this page**. |

You can also rotate or delete the selected page. Use **Undo** to reverse a change or **Redo** to put it back.

## Find and replace text

Click **Find & replace**, type the exact text and click **Find**. Capital letters matter. Select a result to jump to its page or enter new text and click **Replace**. **Replace all editable** changes all supported matches in the current tab. Use **Undo** to reverse the change.

You can change text and notes added in this session. For existing PDF text, replacement supports basic Latin text in simple Helvetica, Times or Courier fonts. Some PDFs split words into separate pieces or use custom fonts. The editor marks unsupported matches as read-only. Scans without a text layer aren't searchable.

Check the result before saving. Replacing words doesn't reflow paragraphs, so longer text may overlap nearby content.

## Reuse a signature or image

Click the small arrow beside **Pen / Sign** or **Image** for a preview of the last signature or picture. Select the preview, then click the page to place it.

1. Draw a signature with **Pen / Sign** or place a picture with **Image**.
2. Click **Reuse** to see signatures and images added in your open tabs. Consecutive pen strokes on the same page appear together.
3. Click a preview, then click the page to place it. Drag a box instead to choose the size.

Click **Save for later** to keep a copy in this browser. Only do this on a private device. **Remove** deletes the saved copy without changing your PDFs. Clearing browser data also removes saved items. The website and downloaded app have separate storage.

The editor can't extract signatures or pictures that were already part of a PDF when you opened it.

## Install or add a shortcut

Open [pdfeditor](https://alternat0r.github.io/pdfeditor/) and click **Install** on the Documents screen. If you see **Install app**, select it and confirm in your browser. For a desktop shortcut, you can also drag the pdfeditor link in the Install window onto your desktop.

On iPhone or iPad, open the website in Safari and choose **Share → Add to Home Screen**. On Android, open Chrome's menu and choose **Add to Home screen** or **Install app**. Available options depend on your browser.

On a phone or tablet, use the hand button to scroll without editing. Tap **Tools** for a list of labeled actions, or swipe the toolbar sideways. A shortcut opens the website; keep a copy of the offline app if you need access after clearing browser data.

## Use it offline

1. Open the [web version](https://alternat0r.github.io/pdfeditor/) while you're online.
2. Click **Download offline app** in the top right. Save `pdfeditor.html`.
3. Open that file in Chrome whenever you want to edit a PDF offline.

The whole editor fits in one file. You can copy it to another computer. To get a newer version, download the file again.

## Share a document

1. Click **Share** next to **Save PDF**. This uses the current tab, including edits you've applied.
2. Choose **PDF**, **ZIP archive** or **Password-protected ZIP**. For a protected ZIP, enter the same password twice. Use at least 12 characters.
3. Click **Prepare file**. Choose **Share** to pick an app on your device, or **Download** to attach the file yourself. Some browsers only support downloading, especially for ZIP files.

The editor prepares files locally. It does not create a public link or send a file until you choose where to share it. Password-protected archives use AES-256. Send the password separately. The recipient needs an app that can open AES ZIP files, such as 7-Zip. Any PDF password is separate from the ZIP password.

## Before you share a PDF

- **Add text** saves characters supported by Helvetica as selectable PDF text. Other characters, sticky notes and drawings are saved as images.
- **Drawing over private information does not remove it.** Use a dedicated redaction tool to remove sensitive text.
- Certificate-based encryption and some custom security methods are not supported.
- Check the saved copy before sharing it. Bookmarks and advanced form behavior may not carry over. Editing a digitally signed PDF can invalidate its signature.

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
