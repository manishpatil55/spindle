# Contributing

Bug reports, fixes and new themes are welcome.

## Before you start

- For a small fix, open a pull request.
- For a new theme or a bigger change, open an issue first, so we can agree on it.
- Spindle only shows music. It has no playback controls, and never shows videos, calls or podcasts.

## Run it

You need [Node](https://nodejs.org) 22 or later.

```bash
npm install
```

```bash
npm run dev
```

This opens the gallery with invented songs at http://127.0.0.1:5050. [How it works](docs/how-it-works.md) explains the parts and how to draw a theme.

## Before you send it

- Run `npm test`.
- For a change you can see, add a picture to the pull request.
- Use invented songs and covers in tests and previews, never real ones.
- Never commit `.env`, passwords or tokens.

Your contribution goes into the public domain, like the rest of the code. See [LICENSE](LICENSE).
