# pdfeditor

Open dist/index.html in Chrome after building, or download the standalone app from the hosted editor. Open multiple PDFs to merge them. Click to add text, drag to highlight, draw or place images. Save before closing: nothing is autosaved.

Marks are flattened as transparent images. This is not secure redaction or existing text editing. Work on copies of ordinary unencrypted PDFs: bookmarks, forms, digital signatures and other document-level features may not survive export.

Development: Node 24 and Chrome. Run npm ci, npm run build, then npm test. Tests use Chrome offline and a temporary local HTTP server. Enable Settings → Pages → GitHub Actions before deploying main. Only dist is published. The service worker caches the app, not user files. Browser storage may be cleared; keep the standalone HTML for reliable offline use.
