# A CRUD select throws when its connector changes

- **Date:** 2026-11-30
- **Kind:** behavior
- **Scope:** `backend-components/Selector` (`CrudMultiSelect`, `CrudMultiSelectWithGroups`,
  and `FormCrudMultiSelect` through `CrudMultiSelect`)

## What changed

Before, these controls loaded the rows of the connector they mounted with and never loaded a
later one: they kept listing the first connector's rows. Their writes, though, went to the
connector of the latest render: a removal or an update sent the row id of a listed
first-connector row to the later connector, and a pick (and `addToSelection`) created its row
there. With a LazyConnector, the "Added" and "Removed" marks and the dirty state followed the
later connector's queue as well.

Now a control uses the first connector that is not `null` for as long as it is mounted, for
its list and for every write. A render that passes another connector throws an Error during
render, so the app's error boundary shows it:

> [Components-Care] CrudMultiSelect: its connector changed. A CRUD select lists and writes one
> connector for as long as it is mounted: to show another collection, remount it with a key
> per collection (e.g. key={recordId}); otherwise pass the same connector on every render
> (e.g. from useMemo).

(`CrudMultiSelectWithGroups` names itself.) The same connector on every render throws
nothing, and neither does `null` after a connector: the control keeps its connector.

`connector` also takes `null` now, for an app that has no connector yet: the control is
disabled and busy, as while it loads, until the first connector comes, and then loads its rows.

## Why

What a control lists and what it writes must be the same collection. A removal that sent a
listed row's id to another collection failed, or, on a backend whose routes take the row id
alone, deleted a row of another collection. A connector that changes under a mounted control
can mean another collection or the same one built again, and the control cannot tell which,
so the app has to say it: a remount for another collection, the same instance for the same
one.

## Migration

**Required for any app that builds the connector of a `CrudMultiSelect` or
`CrudMultiSelectWithGroups` during render** (e.g. `new ApiConnector(…)` in the component
body): build it once per collection, e.g. with `useMemo` over the ids the endpoint is made
of, or as a module constant. Without it the control throws on its second render.

**Required for any app that hands a mounted control the connector of another collection**,
e.g. one built from a record id that changes while the control stays mounted: give the
control a `key` per collection, so that it mounts again. Without it the control throws when
the id changes.

```tsx
// the app's own connector for the roles of one organization
const connector = useMemo(() => createRolesConnector(orgId), [orgId]);
return <CrudMultiSelect key={orgId} connector={connector} {...otherProps} />;
```

`FormCrudMultiSelect` needs no change: its connector (from `useLazyCrudConnector`) stays the
same for as long as the control is mounted. The same holds for a control that gets its
connector from `useLazyCrudConnector`.
