# TreeView's built-in renderers keep room for every label and show cut labels in a tooltip

- **Date:** 2026-12-07
- **Kind:** behavior
- **Scope:** `standalone/Tree` (`TreeViewDefaultRenderer`, `TreeViewCheckboxSelectionRenderer`)

## What changed

- `TreeViewDefaultRenderer` indents by 24px per level on phones, below the theme's `sm`
  breakpoint (600px by default). From `sm` up it keeps its 48px per level.
- In both built-in renderers, the label keeps at least 96px. A row whose indent and
  cells leave less, deep in a narrow tree, is wider than the tree, and the tree scrolls
  sideways (the page does not). The selected row's tint spans all of the row.
- A label that does not fit is still cut with an ellipsis, and now shows in full in a
  MUI tooltip: on hover, on a long press, and while its row has keyboard focus. Escape
  closes it. A label that fits shows no tooltip.

Custom renderers are unchanged.

## Why

On a 320px phone, the default renderer's 48px indent left a few characters of the label
at level 5 and none at level 6 and below, and nothing let the user read them (WCAG 1.4.10
Reflow). A label cut with an ellipsis could not be read in full at any width, except by a
screen reader.

## Migration

Nothing to do. Expect the smaller indent on phones, the sideways scrolling of deep trees
in narrow containers, and the tooltips over cut labels in screenshots and end-to-end tests.
