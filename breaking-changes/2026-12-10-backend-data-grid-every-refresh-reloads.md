# BackendDataGrid reloads after every delete and on every change of forceRefreshToken

- **Date:** 2026-12-10
- **Kind:** behavior
- **Scope:** `backend-components/DataGrid`

## What changed

BackendDataGrid reloads its rows after a delete and when `forceRefreshToken` changes, by
passing the DataGrid a token made of both. The delete's part was the time in milliseconds,
glued to `forceRefreshToken` without a separator, with an empty or unset
`forceRefreshToken` written as the text `undefined`. Now the delete's part is a count of
deletes, and the token is a JSON array of both parts, so a change of either one changes it.

| Case                                                                                                                | Before    | Now             |
| ------------------------------------------------------------------------------------------------------------------- | --------- | --------------- |
| a delete that ends while the clock shows the time of the delete before (a clock that stands still, or was set back) | no reload | the rows reload |
| `forceRefreshToken` changes between unset, `""` and `"undefined"`                                                   | no reload | the rows reload |

## Why

The time in milliseconds does not change while the clock stands still, as in an end-to-end
test that fixes the time, or when it is set back: the grid kept showing the record the
second delete removed. Unset, `""` and `"undefined"` made the same token, so a change
between them reloaded nothing, unlike the DataGrid's own `forceRefreshToken`.

## Migration

Nothing to do.
