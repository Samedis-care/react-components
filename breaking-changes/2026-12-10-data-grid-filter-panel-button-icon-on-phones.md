# On phones the DataGrid's filter panel button shows only its icon

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/DataGrid` (the button that replaces the filter bar in dialog mode,
  `Header/CustomFiltersButton`, below the `sm` breakpoint), and through it `BackendDataGrid`
  and the CRUD grids

## What changed

On phones (the `xs` breakpoint, below 600px), the button that opens the filter panel shows
only its icon, as the header's add button shows only its "+". Its text, "Filter"
(`standalone.data-grid.header.custom-filter-button`), shows as its tooltip on hover and on
keyboard focus. Its accessible name stays "Filter selection". From `sm` on the button shows
"Filter" and its icon, without a tooltip, as before. The same applies where an app renders
`CustomFiltersButton` in its own filter bar.

## Why

On a 320px phone with a filter bar and an add button, the button ("Filter" and its icon) ran
12px under "More options", 24px in Russian, so a tap on its right edge opened the menu
instead of the panel (WCAG 2.5.8 Target Size).

## Migration

Nothing to do in an app's code; expect the icon-only button in screenshots at phone widths.

Required for any app whose tests or automation, at a phone width, find the panel button by
its text "Filter" (for example `getByText("Filter")`): find it by its name. Otherwise they
find nothing.

```tsx
// before: at a phone width
await user.click(screen.getByText("Filter"));
// after
await user.click(screen.getByRole("button", { name: "Filter selection" }));
```
