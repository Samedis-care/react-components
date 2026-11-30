# TreeData's `focus` flag is now `selected`, and TreeView exposes and shows the selected entry

- **Date:** 2026-11-28
- **Kind:** type, behavior
- **Scope:** `standalone/Tree` (`TreeData`, `TreeDataFlat`, `TreeDataForRenderer`,
  `TreeViewRendererProps`, `TreeView`, `TreeViewDefaultRenderer`,
  `TreeViewCheckboxSelectionRenderer`)

## What changed

- `TreeData.focus` is renamed `selected`, and so is the flag on `TreeDataFlat`,
  `TreeDataForRenderer` and `TreeViewRendererProps`. It marks the selected entry, such as
  the entry whose details are shown next to the tree. TreeView ignored `focus`.
- TreeView sets `selected` as `aria-selected` on the entry's row element
  (`role="treeitem"`): `selected: true` gives `aria-selected="true"`, `selected: false`
  gives `aria-selected="false"` (an entry that can be selected but is not), and an entry
  without `selected` gets no `aria-selected` (an entry that cannot be selected).
- In a tree whose renderer has `checkableLeaves`, such as
  `TreeViewCheckboxSelectionRenderer`, the checkboxes are the selection (`aria-checked`).
  There no row gets `aria-selected`: the row of the entry with `selected: true` gets
  `aria-current="true"` instead.
- Until the user focuses a row, the tree's tab stop is the row of the first entry with
  `selected: true`, instead of the first row. Without such an entry, or while it is under
  a collapsed entry, it is the first row. Once a row had focus, the tab stop stays on the
  row focused last, as before.
- `TreeViewDefaultRenderer` and `TreeViewCheckboxSelectionRenderer` show the selected
  entry: its row has the tint of a selected MUI list item (the primary color at
  `palette.action.selectedOpacity`) and its label is bold.

## Why

Screen reader users were not told which entry is selected, and with the built-in
renderers the selected entry looked like any other (WCAG 1.3.1 Info and Relationships,
4.1.2 Name, Role, Value). A renderer cannot set `aria-selected` itself, as only the row
element TreeView renders is a `treeitem`. The WAI-ARIA tree pattern also starts keyboard
focus on the selected entry. The old name suggested keyboard focus, which TreeView now
manages itself.

## Migration

**Required for any app that sets `focus` on tree entries or reads it in a custom
renderer:** rename it to `selected`. TypeScript reports a renderer that reads `focus`, but
not always an entry that sets it (an object literal returned from a `map` callback is not
checked for unknown properties), so search the app for it:

```tsx
// before
data.map((node) => ({ ...entry(node), focus: node.id === selectedId }));
const { focus } = props; // in the renderer

// after
data.map((node) => ({ ...entry(node), selected: node.id === selectedId }));
const { selected } = props;
```

**Required for any app whose tree entries can be selected:** set `selected: false` on the
entries that are not selected rather than leaving it out, as above
(`selected: node.id === selectedId`), so that screen readers announce them as not
selected. Leave it out only on entries that cannot be selected.

**Required for any custom renderer that marks the selected entry with a background color
only:** add a mark that is not a color, such as a bold label as in the built-in
renderers (WCAG 1.4.1 Use of Color; forced-colors mode drops background colors). The
renderer must not set `aria-selected` or `aria-current` itself: TreeView sets them on the
row.

Apps that use the built-in renderers and never set `focus` see no change.
