# A flow stage change while another one runs is refused

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `backend-components/Form/FlowEngine` (`goToStage` and `safeGoToStage` of
  `FlowStageContextType`, `FlowStageProps` and `useFlowStageContext`)

## What changed

A FlowEngine runs one stage change at a time. A `goToStage` or `safeGoToStage` call while an
earlier call of the same FlowEngine has not settled yet (its validation, its save, the Form's
`onSubmit`) is refused:

- It submits nothing: no validation, no `preSubmit`, nothing is staged or saved.
- `goToStage` rejects with an `Error` that names the requested stage; `safeGoToStage`
  resolves `false`. The error is neither shown by the Form's `errorComponent` nor reported.
- The form stays busy (`submitting`, `isSubmitting`) until the running stage change
  finished, and that one's stage is shown.

Before, the second call submitted again. It ended the form's busy state while the first one
still saved (Save, Back and the fields were enabled again, the busy overlay was hidden), and
when the first one finished, its stage replaced the one requested last.

A stage change that starts after the running one settled goes through as before, also after
one that failed or that `preSubmit` cancelled.

## Why

Stage changes overlap without any double click: Enter on a focused button while the form
saves, a timer or a scanner callback that calls `goToStage`, a stepper whose buttons stay
enabled while the form is busy. The second one ended the busy state of a save that still
ran, and the user ended up on the stage of the first request instead of the last one.

## Migration

**Required for any app that calls `goToStage` without handling its rejection**, e.g.
`void goToStage(…)` in an effect, a timer or a callback that can run while another stage
change runs: catch the rejection, as for a `ValidationError`, or call `safeGoToStage`.
Otherwise a refused call is an unhandled rejection.

```tsx
try {
	await goToStage("mapping", false);
} catch {
	// a validation error (shown by the errorComponent), or refused while another stage
	// change runs (nothing is shown)
}
```

Any app with a `catch` around `goToStage`: it now also runs for a refused call, and code
after `await goToStage(…)` does not. A `catch` that undoes values set for the stage change
undoes them for a refused call too; the stage did not change then.
