# An open InfoBox's message is a region named by its heading

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/InfoBox`

## What changed

- The header has an `id`, and the toggle an `aria-controls` that points at the message's
  region (the element of MUI Accordion's `region` slot, `role="region"`). The region takes
  the header's `id` as its `aria-labelledby` and the toggle's `aria-controls` as its `id`,
  as in MUI's Accordion. The static header of a forced box (`alwaysExpanded`) has the `id`
  but no `aria-controls`, as it controls nothing. The ids come from React's `useId`: unique
  per box and stable across renders.
- So the message of an open box is a region named by the header, e.g. "Warning: Please
  review", and a landmark: screen readers list it among the page's landmarks and can jump
  to it. A closed box's message is hidden and not listed.
- Nothing changes visually.

## Why

The region had no name. Browsers leave an unnamed region out of the accessibility tree, so
screen readers got neither a landmark nor the relation between the header and the message
it opens, and two open boxes on one page were two indistinguishable regions (axe
`landmark-unique`, WCAG 1.3.1 Info and Relationships).

## Migration

- Nothing required for the look or for tests that find the header or the heading.
- Recommended for any app that shows two open InfoBoxes with the same heading on one page:
  give them different headings, so their landmarks can be told apart.
