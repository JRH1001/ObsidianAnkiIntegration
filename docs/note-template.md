---
tags: [summary]
---
#Summary #Subject

%%
NOTE TO ANKI · Template
(This whole block and all Obsidian and HTML comments are NOT exported.)

BASIC IDEA
Write your note as a normal handout. The plugin maps it 1:1 to cards.
Headings stay as they are: terms, topics or chapters, no questions needed.

RULES IN SHORT
1. Every heading becomes one card.
   Front = path (Note › Parent topic › …) + heading.
2. Heading WITH own bullets: back = those bullets.
3. Heading WITHOUT own bullets (parent topic): back = list of its direct sub-topics.
   This turns the outline of your handout into a recall prompt ("What belongs to this topic?").
4. A trailing colon in a heading ("Finite:") is removed automatically.
5. Bold key terms additionally appear as a hint in parentheses on the front.
   Use bold sparingly, only for real key terms.
6. Formulas as LaTeX: $inline$ or $$block$$. Images: ![[image.png]]
7. Ignored or cleaned up: frontmatter, #tags, comments, block IDs (^id),
   links ([[Note|Alias]] becomes "Alias").
8. No card wanted? Append <!--anki:skip--> to the heading.
9. Headings may also sit inside lists ("- ### Title").
10. Every image is embedded AND offered in the image occlusion editor
    (draw rectangles, one card per rectangle; "Skip" keeps it embedded only).
11. Tables become cloze cards row by row: one note per row, column headers and the
    first column stay visible, exactly one cell is hidden per card.
    Control a table with one line directly above it:
    <!--anki:table=whole-->  keep the table unsplit on the heading card
    <!--anki:table=off-->    do not export the table
    <!--anki:table=rows,reverse-->   also ask in reverse (row term wanted)
    <!--anki:table=rows,key=2-->     key column is the 2nd instead of the 1st
    Empty cells and dashes are not asked. Keep cells short.

NOT SUPPORTED (skipped and reported in the review list):
PDF++ excerpts, embedded notes, audio and video.
%%

- Optional preamble: text before the first heading is offered as a preamble card (deselected by default). Good for prerequisites such as “M is an arbitrary set”.

# Parent topic
<!-- No text of its own: the back of this card automatically lists the sub-topics. -->

## Topic A
- Statement exactly as it appears in the handout
- Definition: a **key term** is …
- Inline formula: $a^2 + b^2 = c^2$
- Block formula:
  $$
  \sum_{k=1}^{n} k = \frac{n(n+1)}{2}
  $$
- List with sub-points
	- Sub-point A
	- Sub-point B
		- Detail

### Subtopic
- Own card; the path “Note › Parent topic › Topic A” appears automatically on the front
- Example: a concrete example

## Topic B with image
- Explanatory text for the image
- ![[diagram.png]]

## Topic C with table
- Text before the table stays on the heading card

| Quantity | Symbol | Unit |
|---|---|---|
| Voltage | $U$ | V |
| Current | $I$ | A |

## Notes-only section <!--anki:skip-->
- This section does not become a card.
