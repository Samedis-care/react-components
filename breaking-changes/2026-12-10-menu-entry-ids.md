# Menu entries have ids of their own: an optional `id`, and siblings with the same title are numbered

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `standalone/Portal/Menu` (MenuBase), `non-standalone/Portal/Menu` (RoutedMenu,
  useRoutedMenuLogic)

## What changed

- `IMenuItemDefinition`, and so `IRoutedMenuItemDefinition`, has an optional `id`. An
  entry's menu item id (the string in MenuBase's `customState`, in useRoutedMenuLogic's
  `controlledState` and in an entry's `menuItemId`) is built from the entries' ids, with
  the title for an entry without one: `"settings@profile"` for an entry with the id
  `profile` in a group with the id `settings`. Without ids, the menu item ids are the
  titles joined by `@`, as before.
- A sibling whose id (its title, without one) an earlier sibling already has gets `#` and
  the lowest number from 2 that no sibling has as its own id appended: of two siblings
  titled "Same", the first is `Same` and the second `Same#2`. Both used to be `Same`.
  Hidden siblings count, so showing or hiding an entry changes no other entry's id.
- The deep-path export `toMenuItemComponent` of `standalone/Portal/Menu/MenuItem` is now
  `toMenuItemComponents`, which takes the definitions of all siblings.

## Why

The menu item id was built from the titles only. Sibling entries with the same title,
e.g. two records with the same name in a generated menu, shared one: React warned about a
duplicate key, and a click on one entry marked both as active. A title that changes while
the menu is shown, e.g. after a language switch, changed the id: every entry was mounted
again, expanded groups collapsed and the active id matched no entry any more.

## Migration

Nothing is required for an app that sets no `id` and whose sibling entries have distinct
titles: its menu item ids stay as they were.

Required for any app that builds menu item ids itself by joining titles, to compare them
with `controlledState` or the value of `MenuContext` (e.g. to mark the current entry and
its groups in a menu it renders itself from useRoutedMenuLogic), once it sets an `id` on
an entry or has sibling entries with the same title: without the change, it marks no
entry or the wrong one. Read each entry's `menuItemId` from useRoutedMenuLogic's
`definition` instead:

```ts
const { definition, controlledState } = useRoutedMenuLogic({
	definition: defs,
});
const [activeId] = controlledState;
// for each entry of definition and of its children
const isActive =
	activeId === entry.menuItemId || activeId.startsWith(`${entry.menuItemId}@`);
```

Required for any app that sets MenuBase's `customState` to an entry's menu item id and
gives that entry or a group above it an `id`: build the menu item id from the ids
(`"settings@profile"`), not from the titles.

Recommended for any menu whose titles are translated or can change while it is shown,
and for menus generated from records, whose names can repeat: give each entry a stable
`id` (a page name, a record id), so the active entry and the expanded groups stay as they
are when a title changes.
