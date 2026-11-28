# WeeklySchedule's settings popup is a dialog, not a menu

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `standalone/Schedule` (WeeklySchedule, `WeekView`)

## What changed

With more than two filters or more than one action, WeeklySchedule lists the filters after
the first and all actions behind the gear button ("Filter settings"). That popup was an MUI
`Menu`; it is now an MUI `Popover` whose paper is a modal dialog:

- The paper has `role="dialog"`, `aria-modal="true"` and is named by the gear
  (`aria-labelledby`). There is no `role="menu"` and no `MuiMenu` / `MuiMenuList` element
  any more; the popup is a `.MuiPopover-paper`.
- The gear has `aria-haspopup="dialog"`, `aria-expanded`, and, while the popup is open,
  `aria-controls` with the popup's id.
- Opening the popup puts the focus on its first control (the first filter in it, or the
  first enabled action). Tab and Shift+Tab move between its controls and stay inside it;
  Tab no longer closes it. The arrow keys work in a select filter inside it. Escape or a
  click outside closes it and puts the focus back on the gear, as before.
- It opens at the same place (below the gear, aligned to its left edge) and looks as before.

## Why

The menu held checkboxes, a select and buttons but no menu items. Keyboard users could not
reach them: the menu opened with the focus on the list itself, the arrow keys did nothing,
and Tab closed it. Screen readers were told about a menu without menu items, and nothing
told them that the gear opens a popup or whether it was open.

## Migration

Nothing is required.

- Theme overrides of `MuiMenu` and `MuiMenuList` no longer reach this popup; the ones of
  `MuiPopover` (and `MuiPaper`) do, as they did before through the menu.
- Tests or scripts that found the popup by `role="menu"` or `.MuiMenu-paper` need
  `role="dialog"` (named "Filter settings") or `.MuiPopover-paper`.
