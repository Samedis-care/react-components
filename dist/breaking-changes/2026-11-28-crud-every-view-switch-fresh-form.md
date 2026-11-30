# Every view switch of a CRUD gives the record page a fresh Form, and every refreshGrid reloads the grid

- **Date:** 2026-11-28
- **Kind:** behavior
- **Scope:** `backend-components/CRUD`

## What changed

CRUD keys the Form of its record page, so that another view gets a fresh Form and a fresh
page component. The key was the time in milliseconds, renewed only when a render showed
another view than the render before. Now the key is a count of view switches. Every switch
counts, from code (`openView`, `showOverview`, the page's `customProps.open` and
`customProps.goBack`) or by a navigation, also several switches in one go that render once.

| Case                                                                                                            | Before                                                                                                                                     | Now                                |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| `await submit(); customProps.open("new")` on the create form                                                    | the create form kept the saved values, without an id: a second Save created the record again                                               | an empty create form               |
| another record and back in one go (`openView("2"); openView("1")`, two navigations in a tick)                   | the page of the first record stayed, with its state                                                                                        | a fresh page of that record        |
| a create form opened again (from the list) while the earlier create form still saves                            | the finished save took the new create form over for the saved record (routed: `<url>/new` became `<url>/<id>`), and dropped what was typed | the new create form stays as it is |
| `refreshGrid()`, or a `forceRefresh` of `openView` or `showOverview`, in the same millisecond as the one before | nothing happened                                                                                                                           | the grid reloads                   |

The create form still keeps its Form when it moves on to the record it has just saved, but
only the create form that saved, and only while it is still shown. Opening the view that is
already shown (the open record, or one of its tabs) keeps the page, as before.

The `forceRefreshToken` that CRUD passes to its grid (BackendDataGrid or `gridComponent`) is
a count now ("0", "1", …), not the time in milliseconds.

## Why

Two view switches within one millisecond, or several that rendered at once, kept the page of
the view before. A "save and new" handler got the saved values in its create form, and a
second save created a duplicate. A create form opened again while an earlier one still saved
lost what the user had typed to the saved record. A second grid reload in the same
millisecond was lost.

## Migration

Nothing to do. A `gridComponent` should only compare `forceRefreshToken` with its previous
value, not read it as a time.
