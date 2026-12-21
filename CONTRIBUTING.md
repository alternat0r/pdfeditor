# Contributing

Thank you for helping to improve pdfeditor.

## Before you start

For a large change, [open an issue](https://github.com/alternat0r/pdfeditor/issues) first so we can agree on the approach.

## Make a change

1. Fork the repository and create a branch.
2. Install [Node.js 24](https://nodejs.org/) and Google Chrome, then run `npm ci`.
3. Make your change in `src/`. See [Development](docs/development.md) for the layout.
4. Run `npm run format`, `npm run build` and `npm test`.
5. Update `docs/` if people will notice the change, then open a pull request that describes it.

## Guidelines

- Keep files on the user's device. The app must not upload documents or call outside services.
- Keep it working offline and as a single HTML file.
- Add or update a test in `tests/` for new behaviour.
- Check narrow screens and dark mode.

Contributions are licensed under the [GNU GPL version 3](LICENSE).
