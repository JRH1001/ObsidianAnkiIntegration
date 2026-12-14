# Changelog

## 1.0.0

Initial release. Interface, messages, template and documentation are in English.

- Heading hierarchy → one card per heading; parent headings become overview cards listing their sub-headings. The heading path is shown as breadcrumb on the front.
- Handles hand-written notes: headings inside list items, frontmatter, `#tags`, `%%` and `<!-- -->` comments, block IDs, wikilinks, multi-line `$$` math.
- Bold text in bullets becomes a hint in parentheses on the front.
- LaTeX (`$…$`, `$$…$$`) → Anki MathJax; images embedded with content-hashed media names.
- Image occlusion editor inside Obsidian (draw / move / resize rectangles, group masks into one card, undo, both Anki modes) that creates native Anki Image Occlusion notes. Works with localised Anki UIs.
- Tables → one cloze note per row, exactly one hidden cell per card; per-table directives (`rows`, `whole`, `off`, `reverse`, `key=N`).
- Review list with status (new / changed / unchanged / deleted in Anki), live preview incl. LaTeX, per-card selection and edit.
- Deck picker: search, collapsible tree, recent decks, breadcrumb target, create decks/sub-decks inline, keyboard navigation.
- One-way sync with stable card IDs stored in the plugin data and in an Anki field (the note itself is never modified); renamed headings are recognised; orphans are only deleted on request.
- Overview of exported cards (state, reviews, lapses) and a status-bar counter.
- Two card designs: Indigo and Rainy Cabin (marker-pen highlighting for bold text), light and night mode; switchable at any time.
- Note template (`docs/note-template.md`) and a command to insert it.
