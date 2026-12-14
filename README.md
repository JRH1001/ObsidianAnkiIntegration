# Note to Anki

[![CI](https://github.com/YOUR-USER/note-to-anki/actions/workflows/ci.yml/badge.svg)](https://github.com/YOUR-USER/note-to-anki/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Turn a **normally written, heading-structured Obsidian note** into Anki cards, without bending your note into flashcard syntax. Includes an **image occlusion editor**, **table-to-cloze conversion**, a **review list** with live preview, a searchable **deck picker**, two **card designs**, and **one-way sync with stable IDs** via [AnkiConnect](https://ankiweb.net/shared/info/2055492159).

Your handout stays a handout: the plugin maps its structure 1:1 to cards and never writes to your note.

> **Status:** 1.0.0. The parser, card building, sync and deck-picker logic are covered by automated tests (see [Development](#development)). The Obsidian UI itself and Anki's Image Occlusion notes created through AnkiConnect are not automatically tested and should be verified in your own setup.
>
> **Language:** the interface is English. Notes can be written in any language (the test suite includes German notes with umlauts as Unicode fixtures); Anki's UI language does not matter either, see [Image occlusion](#image-occlusion).

## Features

**From handout to cards**
- **One card per heading**, 1:1 from your note's structure. The path of parent headings is shown as a breadcrumb on the front, so every card keeps its context. [Details](#writing-notes)
- **Overview cards for parent topics:** a heading without text of its own becomes a card whose back lists its sub-headings (switchable).
- **Bold words become hints** in parentheses on the front and stay bold on the back.
- **Copes with real-world notes:** headings inside list items, frontmatter, `#tags`, `%%` and `<!-- -->` comments, block IDs, wikilinks, multi-line `$$` math and PDF++ embeds (skipped and reported) do not break anything.
- **LaTeX** (`$…$`, `$$…$$`) is rendered by Anki's MathJax, **images** are embedded with content-hashed file names (no collisions, no duplicates).
- **Skip what you don't want:** `<!--anki:skip-->` on a heading, plus a ready-made [note template](docs/note-template.md) with all rules.

**Tables that actually work as flashcards**
- Each table **row becomes a cloze note, with exactly one cell hidden per card**, instead of one unlearnable table dump. Column headers and the key column stay visible. [Why and how](#tables--cloze-cards)
- Per-table directives (`whole`, `off`, `reverse`, `key=N`), optional reverse questions, automatic handling of empty cells, dashes, LaTeX and Anki's cloze syntax, and warnings for overlong cells.

**Image occlusion without leaving Obsidian**
- A built-in editor: draw, move and resize rectangles, group masks into one card, undo, *hide all / hide one* modes, keyboard shortcuts. [Details](#image-occlusion)
- Creates **native Anki Image Occlusion notes**, editable later in Anki's own editor. Also works on a **localised Anki** (stock note type and field names are translated by Anki).
- Remembers converted and skipped images, so you are not asked twice; masks survive renaming a heading.

**Review before anything is sent**
- A **review list** shows every card with its status (*new*, *changed*, *unchanged*, *renamed*, *deleted in Anki*), a **live preview** in the real card design (including MathJax), warnings, per-card selection and raw-HTML editing.
- Connection to Anki is checked **first**, so you never draw masks for an unreachable Anki.

**A deck picker made for big deck trees**
- Instant search with highlighted matches, a collapsible tree that opens at your last deck, recent-deck chips, a target breadcrumb, **inline creation of decks and sub-decks**, full keyboard control. [Details](#review-list-and-deck-picker)

**Safe, repeatable one-way sync**
- Stable card IDs live in the plugin data and in an Anki field; **your notes are never modified**. [Details](#sync-model)
- Re-exporting **updates instead of duplicating**; unchanged cards are skipped. Renamed or moved headings (and renamed table keys) are recognised, ambiguous cases are never guessed.
- Cards removed from the note stay in Anki unless you opt in to delete them; cards you deleted in Anki are recreated; a single failing note never aborts the batch.
- **Overview in Obsidian:** status-bar counter and an overview of exported cards (new / learning / review / suspended, reviews, lapses) with *open in Anki*.

**Two card designs, switchable any time**
- **Indigo** and **Rainy Cabin** (serif typography, piano-key divider, and **bold text drawn like a marker-pen highlight**), both with light and night mode. Switching restyles cards you have already exported. [Details](#card-designs)

**Private and dependable**
- Talks only to your AnkiConnect address, with no CORS setup, no telemetry and no accounts. [Details](#network-use-and-privacy)
- Backed by 97 automated tests, including a strict in-memory AnkiConnect that the sync logic runs against. [Details](#development)

## Contents

- [Features](#features)
- [How it works](#how-it-works)
- [Requirements](#requirements) · [Installation](#installation)
- [Writing notes](#writing-notes)
- [Tables → cloze cards](#tables--cloze-cards)
- [Image occlusion](#image-occlusion)
- [Review list and deck picker](#review-list-and-deck-picker)
- [Sync model](#sync-model)
- [Card designs](#card-designs)
- [Commands and settings](#commands-and-settings)
- [Limitations](#limitations) · [Network use and privacy](#network-use-and-privacy)
- [Development](#development) · [Credits](#credits) · [License](#license)

## How it works

1. Open a note and click the **Export to Anki** ribbon icon (or run the command).
2. The note is split by headings into cards. Anki is checked immediately, so you never draw masks for nothing.
3. For every embedded image an **occlusion editor** opens: draw rectangles → *Add*, or *Skip* (the image stays embedded in the text card).
4. A **review list** shows every card with its status and a preview. Deselect, or edit, what you like.
5. Pick the **target deck** (or create one on the spot).
6. Cards are written to Anki. Repeat exports **update** existing cards instead of duplicating them.

Given

```markdown
# Two-terminal networks
## Active:
- Supplies electrical energy (**source**)
### Independent source:
- Voltage or current independent of other components
```

you get three cards:

| Front | Back |
|---|---|
| breadcrumb `Note`, title **Two-terminal networks** | list of its sub-headings: *Active* (overview card, no own content) |
| breadcrumb `Note › Two-terminal networks`, title **Active**, hint `(source)` | • Supplies electrical energy (**source**) |
| breadcrumb `Note › Two-terminal networks › Active`, title **Independent source** | • Voltage or current independent of other components |

## Requirements

- Obsidian ≥ 1.5.0
- Anki with the **AnkiConnect** add-on (code `2055492159`), running during export
- Anki ≥ 23.10 for image occlusion
- No CORS configuration is needed: requests go through Obsidian's `requestUrl`.

## Installation

**From a release:** download `main.js`, `manifest.json`, `styles.css` from the [latest release](https://github.com/YOUR-USER/note-to-anki/releases/latest), put them in `<vault>/.obsidian/plugins/note-to-anki/`, reload Obsidian and enable *Note to Anki*.

**With [BRAT](https://github.com/TfTHacker/obsidian42-brat):** add `YOUR-USER/note-to-anki` as a beta plugin.

**From source:**

```bash
git clone https://github.com/YOUR-USER/note-to-anki.git
cd note-to-anki
npm install
npm run build          # creates main.js
```

then copy `main.js`, `manifest.json`, `styles.css` as above.

## Writing notes

Write a normal handout. A ready-made template with all rules is in [`docs/note-template.md`](docs/note-template.md) (also available via the command **Insert Anki note template**).

| In the note | In Anki |
|---|---|
| **Every heading** (H1–H6, also inside list items like `- ### Title`) | one card |
| Heading with its own content | back = that content (bullets, nested lists, quotes, code, …) |
| Heading **without** own content (parent topic) | *overview card*: back = list of its direct sub-headings (can be switched off) |
| Path of parent headings (+ note title) | breadcrumb on the front |
| Trailing colon in a heading (`Finite:`) | removed |
| **Bold** words in the bullets | extra hint in parentheses on the front; stay bold on the back |
| `$…$` / `$$…$$` (also multi-line) | `\(…\)` / `\[…\]` (Anki MathJax) |
| `![[image.png]]`, `![](image.png)` | embedded **and** offered to the occlusion editor |
| `[[Link\|alias]]`, `[text](url)` | plain text |
| Frontmatter, `#tags`, `%%…%%`, `<!-- -->`, `^block-ids` | ignored |
| `<!--anki:skip-->` at the end of a heading | no card for that section |
| Text before the first heading | *preamble* card, offered but deselected by default |

Not supported (skipped and reported in the review list): PDF++ excerpts, embedded notes, audio/video.

## Tables → cloze cards

A whole table on one card is a set/enumeration: when you fail it you cannot tell which cell was wrong, and the scheduler cannot grade it. This violates the *minimum information principle* from Wozniak's [Twenty rules of formulating knowledge](https://www.supermemo.com/en?p=52267). The established remedy is to **keep the table layout as context, make one card per row, and hide exactly one cell**, which is what Anki's cloze note type is for.

Each table row becomes one cloze note (note type **Obsidian Table**). Every learnable cell is its own cloze (`{{c1::…}}`, `{{c2::…}}`, …), i.e. one card; column headers and the key column (first column) stay visible.

```markdown
| Quantity | Symbol | Unit |
|---|---|---|
| Voltage | $U$ | V |
```

→ two cards from the row *Voltage*: Symbol hidden, or Unit hidden. Anki buries sibling cards on the same day, so they do not give away each other's answers.

- Empty cells and dashes (`–`, `n/a`) are shown but not asked; rows with nothing to learn produce no note.
- Cells longer than ~90 characters raise a warning (shorten or split).
- LaTeX works in cells; `}}` and `::` inside cell content are neutralised so they cannot break the cloze syntax.
- Control per table with a line **directly above** it:

  | Directive | Effect |
  |---|---|
  | `<!--anki:table=whole-->` | keep the table unsplit on the heading card |
  | `<!--anki:table=off-->` | do not export the table |
  | `<!--anki:table=rows,reverse-->` | additionally ask for the row key from the other cells |
  | `<!--anki:table=rows,key=2-->` | use the 2nd column as key |

- Settings: default mode (row cards / whole table), reverse questions (off by default because it doubles reviews), note type name.
- Text of a heading stays on its normal card; a heading that only contains a table gets no empty card.
- Sync identity is the key cell. Renaming only the key keeps the same Anki note. Adding/removing columns changes the number of clozes (use Anki's *Empty Cards* to clean up).

## Image occlusion

The editor is modelled on Anki's own and creates **native Image Occlusion notes** (`{{c1::image-occlusion:rect:…}}`), so they remain editable in Anki's editor.

- Draw rectangles; click to select, then move or resize; `Del` removes; `Ctrl/Cmd+Z` undoes; `Ctrl/Cmd+Enter` adds.
- Modes: *hide all, guess one* or *hide one, guess one* (default configurable).
- Masks sharing the same card number form **one** card.
- Already converted or skipped images are not asked again; the command *Export active note to Anki (edit all images again)* reopens them with their masks.
- Anki localises the names of stock note types **and fields**. The plugin therefore recognises the Image Occlusion type by its card template and maps fields by position, so it also works with a non-English Anki.
- Rectangles only (ellipse/polygon are possible in Anki's format but not implemented).

## Review list and deck picker

**Review list:** status per card (*new*, *changed*, *unchanged*, *deleted in Anki*, *renamed*), preview rendered with Obsidian's MathJax and the actual card design, selection, and raw-HTML editing. Edits apply to that export only; the note stays the source of truth.

**Deck picker** (built for large deck trees):

- Search box with instant flat results (all words must match the full path, matches highlighted)
- Collapsible tree, opened at your last deck, with sub-deck counts
- *Recent* decks as one-click chips
- Target breadcrumb; badge when the deck will be created
- Create decks/sub-decks straight from the search box (`Uni::Maths::New` creates the whole chain)
- Keyboard: `↑↓` select, `→/←` expand/collapse or go to parent, `Enter` confirm, `Esc` clear search

## Sync model

One-way: **Obsidian → Anki**. Your notes are never modified.

- Every exported card gets a stable `uid`, stored in the plugin data and in the Anki field `OKey` (not shown on the card). The *Anki overview* command and status bar read it back.
- Cards are matched by heading path. If a heading is renamed or moved but its content is unchanged, the plugin recognises it (never guessing when ambiguous), keeps the Anki note, and keeps occlusion masks.
- Sections removed from the note **stay in Anki** unless you tick *delete* in the deck step.
- Cards deleted in Anki are recreated on the next export; changes made in Anki to synced cards are overwritten when the note changes.
- Renaming/moving the note file is tracked via the vault rename event.
- Unchanged cards are skipped, so re-exporting is cheap and idempotent. Failed notes are reported individually and do not abort the batch.
- If you lose the plugin data, cards are not linked any more (they remain in Anki and get re-exported as new ones). Back up `.obsidian/plugins/note-to-anki/data.json` if you sync vaults.

## Card designs

Switchable in the settings (with a live example). Both share the same templates and HTML classes, so **switching restyles already exported cards instantly** (CSS only). Both support Anki desktop and mobile night mode.

| Design | Look |
|---|---|
| **Indigo** (default) | Dark gradient header with breadcrumb chips, white title, ▸ / – / · bullets, indigo accents |
| **Rainy Cabin** | Spectral serif, hand-lettered path and hints, lamp-amber accent, piano-key divider, grey-morning light / forest-night dark. **Bold text is drawn like a marker-pen highlight** (hand-drawn swipe, thin underline, soft glow; wraps cleanly across lines). Cloze cells get a rain-blue dashed pill so they stay distinct from bold |

Preview both with real cards: open [`docs/card-preview.html`](docs/card-preview.html) in a browser (regenerate with `npm run preview`). Image occlusion cards keep Anki's own look.

## Commands and settings

| Command | |
|---|---|
| Export active note to Anki | main workflow (also the ribbon icon) |
| Export active note to Anki (edit all images again) | reopen occlusion editor for all images |
| Show Anki overview for active note | decks, new/learning/review counts, reviews, lapses, *open in Anki* |
| Update Anki card design (note type styling) | re-apply the selected design to the existing note types |
| Insert Anki note template | inserts [`docs/note-template.md`](docs/note-template.md) |

Settings: AnkiConnect URL and API key (with connection test) · note type names (text, table, image occlusion) · note title as top breadcrumb · strip trailing colon · overview cards for parent headings · bold → hints (max count) · tag prefix (`prefix::NoteName`, empty = none) · backlink on the card (`obsidian://` URI) · table mode and reverse questions · card design · default occlusion mode.

## Limitations

- One-way sync only; no import from Anki.
- Text and table cards use their own note types (**Obsidian Card**, **Obsidian Table**) with fields `Front/Back/Source/OKey` and `Text/Header/Source/OKey`. They are created automatically.
- No PDF++ excerpts, embedded notes, audio or video.
- Occlusion: rectangles only. Re-editing masks in Obsidian updates the existing Anki note, but removed cloze numbers leave empty cards in Anki (use *Empty Cards*).
- The plugin talks to a desktop Anki; on mobile it works only if AnkiConnect is reachable at the configured address.

## Network use and privacy

- The plugin only sends requests to the **AnkiConnect URL you configure** (default `http://127.0.0.1:8765`). Nothing is sent anywhere else, and there is no telemetry.
- The card CSS (both designs) contains an `@import` of **Google Fonts**, so Anki fetches fonts when it shows a card online; offline it falls back to system fonts. Remove the `@import` line in the note type's styling if you do not want that.

## Development

```bash
npm install
npm test             # unit + integration tests (vitest)
npm run typecheck
npm run build        # main.js
npm run dev          # watch mode
npm run preview      # regenerate docs/card-preview.html
```

- `test/fake-anki.ts` is an in-memory AnkiConnect that is strict about the payload shapes in the API docs; the sync tests run against it, including a *German-localised* Image Occlusion note type (stock note type and field names are translated by Anki).
- `test/fixtures/*.md` are real, hand-written German study notes with messy formatting (headings inside list items, multi-line math, PDF++ embeds, stray tags). They double as Unicode tests.
- The deck picker is tested in jsdom with a small reimplementation of Obsidian's DOM helpers.
- CI runs typecheck, tests and build on Node 20/22. Releases: `npm version x.y.z && git push --follow-tags`; the release workflow attaches `main.js`, `manifest.json`, `styles.css`.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the architecture and guidelines, and [CHANGELOG.md](CHANGELOG.md).

## Credits

- Concept and workflow influenced by [JRH1001/ObsidianNotes2Anki](https://github.com/JRH1001/ObsidianNotes2Anki), from which the *Indigo* card layout is adapted.
- *Rainy Cabin* design is inspired by the Obsidian theme of the same name (palette and typography).
- Card-design research: Piotr Wozniak, [Twenty rules of formulating knowledge](https://www.supermemo.com/en?p=52267); the Anki forum discussion on generating cards from tables.
- Built on [AnkiConnect](https://ankiweb.net/shared/info/2055492159) by Alex Yatskov.

## License

[MIT](LICENSE)
