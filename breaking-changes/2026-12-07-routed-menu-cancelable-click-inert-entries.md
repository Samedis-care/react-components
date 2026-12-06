# RoutedMenu: `preventDefault()` in an entry's onClick cancels the navigation, and entries a click does nothing on get no handlers

- **Date:** 2026-12-07
- **Kind:** type, behavior
- **Scope:** `non-standalone/Portal/Menu` (`RoutedMenu`, `useRoutedMenuLogic`, `IRoutedMenuEntry`), `standalone/Portal/Menu` (`MenuBase`, `IMenuItemDefinition`, `MenuProps`)

## What changed

**An entry's `onClick` can cancel the navigation.** When the `onClick` of a
`RoutedMenu` entry calls `event.preventDefault()`, the menu does nothing after it: it
does not navigate to the entry's `route`, opens no new tab for a Ctrl, Meta or Shift
click, and does not call `onSelect`. On an entry rendered as a link, the browser does not
follow the link either. `event.preventDefault()` in an entry's `onAuxClick` keeps the
middle click from opening a new tab. A group still expands or collapses. The same holds
for the `onClick` and `onAuxClick` of the entries that `useRoutedMenuLogic` returns.
Before, `preventDefault()` was ignored, and a `navigate()` in `onClick` was followed by
the menu's own navigation to the entry's route.

**Entries a click does nothing on get no handlers.** The entries that
`useRoutedMenuLogic` returns have an `onClick` only when a click does something: the
entry has a target (a `route` the current URL can fill), or an `onClick` of its own. They
have an `onAuxClick` only with an `href` or an `onAuxClick` of their own. Otherwise the
field is `undefined`: on a section header (no `route`, no `onClick`, no children), on a
group without `onClick`, and on an entry hidden because the current URL has no value for
one of its params. Before, every entry had both. `IRoutedMenuEntry.onClick`,
`IRoutedMenuEntry.onAuxClick` and `IMenuItemDefinition.onClick` are optional now; MenuBase
takes entries without `onClick`.

**New, not breaking:**

- `onSelect(entry, event)` on `RoutedMenu` and `useRoutedMenuLogic`: called after a
  click that navigated in the app, or ran the `onClick` of an action (an entry without
  `route`). Not for a group, an entry that does nothing, a click that opens a new tab or
  window, or a click whose `onClick` called `preventDefault()`.
- `wrapper` and `menuItem` of `MenuBase` and `RoutedMenu` are optional. Without them in
  the props, the theme's `components.CcPortalMenu.defaultProps` provide them; without
  either, the entries are rendered with `MaterialMenuItem`, right in the menu's root
  `div`.

## Why

A menu could neither stop nor redirect a navigation from an entry's `onClick`, as a link's
click handler can with `preventDefault()`. And a menu rendered by the app could not tell
a section header from an entry that does something, because every entry had handlers.

## Migration

**Required for** any app that calls `onClick` or `onAuxClick` of an entry from
`useRoutedMenuLogic` (or of an `IMenuItemDefinition`) directly: call it optionally, as
TypeScript reports.

```tsx
const handleClick = (evt: React.MouseEvent<HTMLElement>) => {
	setAnchorEl(evt.currentTarget);
	entry.onClick?.(evt);
};
```

**Required for** any app whose entry `onClick` calls `event.preventDefault()` and expects
the menu to navigate all the same: drop the `preventDefault()` call. The same for an app
that renders the entries of `useRoutedMenuLogic` itself and calls an entry's `onClick` with
an event whose default it prevented before, e.g. from a key handler: put `onClick` on the
element as its click handler instead.

**Check** in any app that renders the entries of `useRoutedMenuLogic` itself and decides
from `onClick` whether an entry is clickable (e.g. a pointer cursor or a button): a group
without `onClick` of its own no longer has one. Decide on `children` for groups.

**Optional:** an app that closes its drawer or popup after a selection by wrapping the
`onClick` of every entry can pass `onSelect` instead:

```tsx
<RoutedMenu definition={definition} onSelect={closeDrawer} />
```
