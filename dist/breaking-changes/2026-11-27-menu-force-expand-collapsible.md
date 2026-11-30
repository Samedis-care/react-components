# A group with forceExpand can be collapsed

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `standalone/Portal/Menu` (MenuBase), `non-standalone/Portal/Menu` (RoutedMenu, `useRoutedMenuLogic`)

## What changed

`forceExpand` on a menu entry expands its group but no longer keeps it expanded. A click,
Enter or Space on such a group collapses it, as on any other group, and its chevron and
`aria-expanded` say so.

MenuBase expands a group with `forceExpand`:

- on its first render with the flag set,
- when the flag turns on,
- while the flag is on, whenever another entry inside the group (at any depth) becomes the
  active one.

In between, the group stays as the user left it.

RoutedMenu sets `forceExpand` on the groups above the entry of the current URL, so on
`/settings/profile` the group "Settings" is expanded as before, and a click now collapses
it. A navigation to another entry inside the group expands it again, and a navigation to a
page outside the group leaves it as it is. A routed group whose definition sets
`forceExpand: true` is expanded when the menu mounts, whatever the page, and can be
collapsed too.

## Why

The group of the current page showed the "expand less" chevron, but a click on it did
nothing, with no hint why. A group in MUI's lists and tree views always collapses on a
click. The menu now opens the group of the current page when a navigation leads into it and
leaves the rest to the user.

## Migration

Nothing to do for an app that renders `RoutedMenu` or `MenuBase`: the group of the current
page and groups with `forceExpand` now collapse on a click.

An app that renders its own menu from `useRoutedMenuLogic` decides itself what a group does
with `forceExpand`. To match MenuBase, expand the group when the flag turns on and, while it
is on, when the entry of the current URL changes to another one inside the group, and let a
click toggle it:

```tsx
const { definition, controlledState } = useRoutedMenuLogic({ definition: raw });
const currentId = controlledState[0];

// in the component of a group entry
const forceKey = entry.forceExpand
	? entry.containsCurrent
		? currentId
		: ""
	: null;
const [open, setOpen] = useState(forceKey !== null);
const [lastForceKey, setLastForceKey] = useState(forceKey);
if (forceKey !== lastForceKey) {
	setLastForceKey(forceKey);
	if (forceKey !== null && (lastForceKey === null || forceKey !== ""))
		setOpen(true);
}
const toggle = useCallback(() => setOpen((prev) => !prev), []);
```
