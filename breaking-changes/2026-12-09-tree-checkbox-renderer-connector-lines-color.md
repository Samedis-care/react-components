# TreeView's checkbox renderer draws its connector lines in the theme's secondary text color

- **Date:** 2026-12-09
- **Kind:** behavior
- **Scope:** `standalone/Tree` (`TreeViewCheckboxSelectionRenderer`)

## What changed

The connector lines of `TreeViewCheckboxSelectionRenderer` (the spines and the elbows
that join an entry to its siblings) are drawn in `palette.text.secondary` instead of
black, the outline color of an unchecked MUI checkbox:

- light palette: `rgba(0, 0, 0, 0.6)`, grey instead of black, 5.7:1 against white
- dark palette: `rgba(255, 255, 255, 0.7)`, light grey instead of black, 9.4:1 against
  `#121212`

The lines keep their width and position.

## Why

Black lines have about 1.1:1 against the dark palette's background, so the tree's
structure disappeared in dark mode. Lines that show a structure need 3:1 against their
background (WCAG 1.4.11).

## Migration

Nothing to do; expect grey connector lines in screenshots, and visible ones in dark mode.

- A theme that sets `palette.text.secondary` also sets the lines' color.
- A custom renderer that draws its own connector lines is unaffected. To match the
  built-in one, draw them in `(theme.vars || theme).palette.text.secondary` too.
