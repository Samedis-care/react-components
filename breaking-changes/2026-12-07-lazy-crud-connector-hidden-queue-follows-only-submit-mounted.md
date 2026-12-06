# A hidden lazy control's queue follows the Form's current onlySubmitMounted

- **Date:** 2026-12-07
- **Kind:** type, behavior
- **Scope:** `backend-components/Form` (`FormContextData`, `FormContextDataLite`,
  `useLazyCrudConnector`, and with it `FormCrudMultiSelect`, `FormCrudFileUpload`,
  `FormCrudMultiImage`)

## What changed

A control built on `useLazyCrudConnector` keeps its queued writes when it unmounts (a tab, a
conditional section). What the Form does with them now follows the Form's `onlySubmitMounted`
at each moment, like the value of an unmounted model field, not the value the Form had when
the control unmounted:

| The control is hidden with queued writes, then the Form's `onlySubmitMounted` …    | Before                                    | Now                                         |
| ---------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------- |
| is turned off (the prop, or a flow stage config), also in the render that hides it | the Form stays clean, no save sends them  | the Form is dirty, the next save sends them |
| is turned on                                                                       | the Form stays dirty, the save sends them | the Form is clean, no save sends them       |

In both cases the control lists the writes again when it is shown, and they count again. In a
flow form, a queue that a stage change staged (its stage was left) still counts toward
`stagedDirty` and is sent by the flow's save, whatever the shown stage's config says.

The Form context has a new callback for this, `setCustomFieldMounted(field, mounted)`, on
`FormContextData` and `FormContextDataLite`. A custom field marked as not mounted is left out
while the Form's `onlySubmitMounted` is on: its dirty flag (`setCustomFieldDirty`) does not
count toward `dirty`, and the save does not call its post-submit handler. A custom field never
marked counts as mounted, as before.

## Why

The Form decided once, when the control unmounted, whether the queue counted, and removed the
control's post-submit handler then. A queue hidden while `onlySubmitMounted` was on stayed out
of the dirty state and out of every save after the Form turned it off, even out of
`submit({ ignoreDirtyCheck: true })`, while a model field edited and hidden the same way
counted and was saved.

## Migration

**Required for any app that builds a `FormContextData` or `FormContextDataLite` object itself**
(instead of passing on what the Form gives it, e.g. a form context simulated for a dialog): add
`setCustomFieldMounted`. TypeScript reports the missing property.

An app's own custom field that keeps changes after its control unmounts and removes its dirty
flag or post-submit handler by `onlySubmitMounted` in its cleanup can call
`setCustomFieldMounted(field, true)` when it mounts and `setCustomFieldMounted(field, false)`
when it unmounts instead, and leave the flag and the handler set: the Form then follows
`onlySubmitMounted` for it as it changes.
