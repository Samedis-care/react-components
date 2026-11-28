# SignalPortlet fills its parent

- **Date:** 2026-11-28
- **Kind:** behavior, theme
- **Scope:** `standalone/SignalPortlet` (slots `root`, `paper` and `innerContainer`)

## What changed

The card fills its parent in both directions:

| Slot             | Before         | Now                                                                                       |
| ---------------- | -------------- | ----------------------------------------------------------------------------------------- |
| `root`           | no styles      | `height: 100%`, `flex-grow: 1`, a flex column (`display: flex`, `flex-direction: column`) |
| `paper`          | `height: 100%` | `flex-grow: 1`, a flex column (`display: flex`, `flex-direction: column`)                 |
| `innerContainer` | `height: 100%` | `flex-grow: 1`                                                                            |

In a row of Grid cells every card is now as tall and as wide as its cell, and its footer
("Last refresh" and Refresh) sits at the bottom of the card:

- in MUI's default Grid cells, a card with fewer counters ended above the bottom of its cell,
  so the cards of a row differed in height and the footers did not line up;
- in `display: flex` cells, each card shrank to the width of its content.

A card in a parent of fixed height (a `Box` with a `height`, a CSS grid cell) fills that
height too. In a parent of auto height, such as a plain `Box`, the card is as tall as its
content, as before. A parent too small for the content still gets a Paper that grows past it
with all of its content.

In a flex row whose height is not set, such as `<Stack direction="row">`, the cards now fill
the row's width, but no longer stretch to its height: a card with fewer counters is shorter
than the others.

## Why

A dashboard shows its cards in rows. The card is meant to fill its cell, so that the cards of
a row line up with their footers at the bottom, but it only did so in a `display: flex` cell
and with theme overrides.

## Migration

Nothing to do for a card in a Grid cell, a CSS grid cell or a parent of auto height; expect
cards as tall as their row in screenshots.

A theme that stretched the card through its `styleOverrides`
(`root: { display: "flex", flex: 1 }`, `paper: { display: "flex", flexDirection: "column", flex: 1 }`,
`innerContainer: { flex: 1 }`) keeps its layout. Those overrides now do what the defaults do,
in both kinds of Grid cells.

Required for any app that puts cards directly into a flex row whose height is not set (such
as `<Stack direction="row">`) and wants them equally tall: put each card into a Grid cell, or
give the row a height. Without it, a card with fewer counters is shorter than the others.

```tsx
<Grid container spacing={2}>
	<Grid size={6}>
		<SignalPortlet title={title} items={items} />
	</Grid>
	<Grid size={6}>
		<SignalPortlet title={otherTitle} items={otherItems} />
	</Grid>
</Grid>
```

Required for any app that wants a card to keep the height of its content in a taller parent
(next to a taller card in a row, or in a parent of fixed height): set `height: "auto"` on the
`root` slot, and in a flex parent `alignSelf: "flex-start"` as well, through `className`,
`classes.root` or the theme. Without it, the card is stretched to the parent's height.

```ts
components: {
	CcSignalPortlet: {
		styleOverrides: {
			root: { height: "auto", alignSelf: "flex-start" },
		},
	},
},
```
