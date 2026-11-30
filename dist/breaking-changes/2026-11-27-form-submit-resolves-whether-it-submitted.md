# The Form's submit resolves whether it submitted, and a flow stage change that preSubmit cancels keeps the stage

- **Date:** 2026-11-27
- **Kind:** behavior, type
- **Scope:** `backend-components/Form` (`FormContextData.submit`, `PageProps.submit`,
  `FormContextDataLite.submit`), `backend-components/Form/FlowEngine`
  (`FlowStageContextType.goToStage`, `FlowStageProps.goToStage`, `safeGoToStage`)

## What changed

The Form's `submit` resolves to a boolean instead of `undefined`:

- `true` once it submitted: the record was saved (deleted with `deleteOnSubmit`); in a flow
  form (`flowEngine`) the values were staged, and saved too with `submitToServer`.
- `false` when it submitted nothing: the form was not dirty (outside a flow form, unless
  `ignoreDirtyCheck` is set), or the Form's `preSubmit` cancelled the submit (returned `true`
  or threw).

It still rejects when submitting fails. `safeSubmit` is unchanged: it resolves `false` only
when submitting failed.

FlowEngine's `goToStage` changes the stage only when the submit submitted, and resolves to a
boolean as well:

| `goToStage(next, …)` when the Form's `preSubmit` cancels or throws | Before            | Now     |
| ------------------------------------------------------------------ | ----------------- | ------- |
| The stage                                                          | changes to `next` | stays   |
| `goToStage` resolves to                                            | `undefined`       | `false` |
| `safeGoToStage` resolves to                                        | `true`            | `false` |

In every other case `goToStage` resolves `true` once the stage changed (or, for the current
stage, its values were submitted), and rejects as before when submitting fails.

## Why

A stage change that `preSubmit` cancelled (e.g. the user answered No to "Really continue?")
moved the user on to the next stage as if the values had been staged or saved, although
nothing was. A caller of `submit` could not tell a save from a submit that did nothing.

## Migration

**Required for any app that builds a `FormContextData`, `FormContextDataLite`, `PageProps`,
`FlowStageContextType` or `FlowStageProps` object itself** (a context provider, a test double
that is not cast): its `submit` and `goToStage` resolve to a boolean, and anything that stores
them in a slot typed `() => Promise<void>` needs `Promise<boolean>`. TypeScript reports the
place.

```tsx
const submit = async (): Promise<boolean> => {
	/* … */
	return true; // false when nothing was submitted
};
```

Any app with a flow form that passes `preSubmit`: a cancelled stage change now stays on the
stage. Code after `await goToStage(…)` that must only run once the stage changed checks the
result:

```tsx
if (!(await goToStage("next", true))) return; // preSubmit cancelled, nothing was saved
```
