# Contributing

Thanks for helping! Bug reports with a minimal note that reproduces the problem are the most valuable contribution.

## Setup

```bash
npm install
npm test            # unit + integration tests
npm run typecheck
npm run build       # produces main.js
npm run dev         # esbuild watch mode
npm run preview     # regenerates docs/card-preview.html
```

To try it in Obsidian, copy (or symlink) `main.js`, `manifest.json` and `styles.css` into `<vault>/.obsidian/plugins/note-to-anki/`.

## Architecture in one minute

Everything that decides *what* is exported is pure TypeScript without Obsidian imports, so it runs in plain Node tests:

| Path | Responsibility |
|---|---|
| `src/parser/note.ts` | Note → sections (headings, also inside lists; comments, tags, frontmatter) |
| `src/parser/render.ts` | Markdown fragment → Anki HTML; tables, embeds, math, bold collection |
| `src/cards/build.ts`, `table.ts` | Sections → text / overview / table cards |
| `src/anki/` | AnkiConnect client (injected transport), note types, image-occlusion syntax, card designs |
| `src/sync/plan.ts`, `execute.ts` | Match against previous exports; write to Anki |
| `src/ui/` | Obsidian-dependent code: occlusion editor, review list, deck picker, overview |
| `src/main.ts` | Wiring, persistence, commands |

`test/fake-anki.ts` is an in-memory AnkiConnect that is strict about payload shapes; the sync tests run against it (its Image Occlusion note type is deliberately German-localised). `test/fixtures/*.md` are real hand-written German notes with messy formatting and double as Unicode tests. UI components with logic (deck picker) are tested in jsdom with a minimal reimplementation of Obsidian's DOM helpers (`test/dom-polyfill.ts`).

## Guidelines

- Keep logic out of `src/ui` and `src/main.ts`; add a test for every behaviour change (`npm test` must stay green).
- Never modify the user's notes from the exporter. State lives in the plugin data and in Anki fields.
- Anki HTML must stay safe: escape everything that is not deliberately markup.
- Adding a card design: add a light + night rule list in `src/anki/design.ts` (all colours as CSS variables if possible) and register it in `DESIGNS`; the tests check that every used variable is defined and that preview CSS is fully scoped.
- Releases: `npm version x.y.z` (syncs `manifest.json` / `versions.json`), then `git push --follow-tags`; the release workflow attaches `main.js`, `manifest.json` and `styles.css`.

## Not covered by automated tests

Real Obsidian rendering and real Anki behaviour (e.g. Image Occlusion notes created through AnkiConnect). Please mention in your PR how you verified changes in those areas.
