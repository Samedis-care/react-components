# TreeView marks an entry busy while its children load, and the built-in renderers show a spinner in place of its chevron

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Tree` (`TreeView`, `TreeViewDefaultRenderer`, `TreeViewCheckboxSelectionRenderer`)

## What changed

While an `onLoadChildren` call that TreeView started is pending (the entry's
`childrenLoading` is true):

- the entry's row element (`role="treeitem"`) has `aria-busy="true"`, with any renderer.
  Once the load ends, the attribute is gone again, also after a failed load.
- `TreeViewDefaultRenderer` and `TreeViewCheckboxSelectionRenderer` show a small MUI
  `CircularProgress` (16px, primary color) in place of the entry's chevron, in the
  chevron's 24px square, so the row does not shift. It is hidden from assistive
  technology (`aria-hidden`), so the row keeps its accessible name. A click on it does
  nothing, as a second click on the chevron did while the load was pending.

When the children arrive and `onToggleExpanded` expands the entry, the row's
`aria-expanded` turns `true` as before.

## Why

Until the load ended, the row looked unchanged and nothing told assistive technology
about it, while further clicks were ignored, so users took the first click for one that
did not register (WCAG 4.1.2 Name, Role, Value; 4.1.3 Status Messages).

## Migration

Nothing to do for apps that use the built-in renderers: expect the spinner in screenshots
taken while children load.

A custom renderer shows nothing new: TreeView only sets `aria-busy` on its row. To show
the load, read `childrenLoading` in the renderer, for example:

```tsx
{childrenLoading ? (
	<CircularProgress size={16} aria-hidden />
) : expanded ? (
	<ExpandedIcon />
) : (
	<CollapsedIcon />
)}
```

`childrenLoading` covers only the loads TreeView starts itself, when the user toggles an
entry without children in `data`. A load an app starts on its own (for example to reveal
an entry before `scrollTo`) does not mark the entry; show it in the renderer from the
app's own state.
