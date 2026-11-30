# A hidden DataGrid filter bar keeps the bar or the Filter button it shows

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/DataGrid` (the header's filter bar), and through it `BackendDataGrid`
  and the CRUD grids

## What changed

The header measures the room it has for the `filterBar` only while the bar is shown. While
the bar or an ancestor is `display: none`, the header keeps what it shows: the bar, or the
"Filter" button that opens it in the panel over the rows.

- Opening the column settings no longer unmounts the app's `filterBar`, and closing them no
  longer mounts it again. Its filters keep their state (an open dropdown, typed text, the
  options a backend selector loaded).
- A grid that is `display: none` when it mounts (an inactive tab that stays mounted, a
  collapsed panel) mounts the bar in the header and keeps it while hidden. Once shown, the
  header measures and shows the bar or the button. Before, the hidden grid switched to the
  button at once, and mounted the bar again once shown.
- A bar that is shown but 0px wide, because the grid is narrower than its search field and
  header buttons, is still the button.

## Why

A hidden bar measures 0px, which says nothing about the room the header has for it. The
header took it for a bar too narrow for its filters, switched to the button, and switched
back once the bar was shown again, so every opening of the column settings remounted the
app's filters.

## Migration

Nothing to do. A `filterBar` component now keeps its own state while the column settings are
open; one that should start over when they close resets that state itself.
