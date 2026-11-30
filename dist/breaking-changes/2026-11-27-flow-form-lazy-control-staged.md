# A lazy control's queue in a flow stage that was left counts toward stagedDirty

- **Date:** 2026-11-27
- **Kind:** behavior
- **Scope:** `backend-components/Form` (`useLazyCrudConnector` in a `Form` with `flowEngine`, and
  with it `FormCrudMultiSelect`, `FormCrudFileUpload`, `FormCrudMultiImage`)

## What changed

A control built on `useLazyCrudConnector` follows the stages of a flow form (`flowEngine`) like the
fields of its stage, as a nested form does since
[the nested form entry](2026-11-26-flow-form-nested-form-staged.md):

| A pick or upload is queued in stage a, then `goToStage("b", false)` | Before                                      | Now                                            |
| ------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------- |
| `dirty` in stage b (whose own values are unchanged)                 | true                                        | false                                          |
| `stagedDirty` in stage b                                            | false (unless stage a staged a field value) | true                                           |
| A save in stage b whose backend refuses a queued write              | `dirty` stays true                          | `stagedDirty` stays true, `dirty` is stage b's |

The library's own checks for unsaved changes follow `dirty || stagedDirty` and are unchanged:
`FlowEngineSaveButton` is enabled in stage b, the flow's save sends the queue with the record, and
leaving the page asks first.

When the stage is shown again, the control's queue counts toward `dirty` again. A control rendered
outside the stages (next to the `FlowEngine`) never unmounts and keeps counting toward `dirty`. A
control hidden within its stage, with nothing staged since it mounted, follows `onlySubmitMounted`
as before.

## Why

A Next button follows `dirty`, the values of the shown stage. The queue of a stage that was left
kept `dirty` set, so Next was enabled in the following stage although nothing there had changed.
The queue belongs to the stage it was made in, like that stage's staged values, and waits for the
flow's save.

## Migration

**Required for any app with a flow form that has a lazy control in a stage it leaves with
`goToStage(next, false)`, and whose own buttons or code read `dirty` alone to find unsaved
changes.** Without it, a save button of the app's own stays disabled in a later stage while the
queued picks or uploads of the earlier stage wait to be saved, and a check for unsaved changes
misses them. Read `dirty || stagedDirty` there, as the
[stagedDirty entry](2026-11-24-flow-form-staged-dirty.md) describes:

```tsx
const { dirty, stagedDirty } = useFormContextLite<MyModel>();

// Next: the values of the shown stage
<ActionButton
	disabled={!dirty}
	onClick={() => void safeGoToStage("step2", false)}
>
	{t("next")}
</ActionButton>;

// a save of the app's own: the shown values and the staged ones, queues included
<ActionButton
	disabled={!(dirty || stagedDirty)}
	onClick={() => void safeGoToStage("done", true)}
>
	{t("ok")}
</ActionButton>;
```

An app whose code already reads `dirty || stagedDirty` for unsaved changes needs no change.
