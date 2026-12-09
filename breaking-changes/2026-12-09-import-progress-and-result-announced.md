# The import shows its progress in a progress bar and announces its result

- **Date:** 2026-12-09
- **Kind:** behavior, theme
- **Scope:** CRUD import wizard (`backend-components/CRUD/Import`): Step4Import

## What changed

- Step 4 (Import data) shows a progress bar above its counters: MUI's `LinearProgress`,
  determinate, named after the step ("Import data", the key
  `backend-components.crud.import.step4`). Its value is the number of rows settled so far
  (written or failed) out of all rows: `aria-valuenow` 3 and `aria-valuemax` 120 after
  three of 120 rows. Without rows there is no bar.
- Once the import is done (`state.importDone`, which enables Finish), a visually hidden
  status message (`role="status"`) says the result: "Import finished: 2 imported, 0 failed"
  (new key `backend-components.crud.import.result` with `{{SUCCESS}}` and `{{FAILED}}`, in
  all 8 locales). It is empty while the import runs. The counters ("In queue", "Success",
  "Failed") look as before and are still not announced, as they change with every row.
- Theme: Step4Import's root is the slot `root` of `CcCrudImportStep4` and is
  `position: relative`, so the hidden status lies inside it. The status is the slot
  `result`.

## Why

A screen reader said nothing while the rows were written or when the import ended. Making
the counters a live region would read out every change, hundreds of them for a large file.

## Migration

Nothing is required for an app that renders CrudImport or Step4Import.

- In step 4 of CrudImport there are now two status regions (the wizard's step
  announcement and the import's result): tests that look for one with
  `getByRole("status")` there need `getAllByRole("status")` or a text match.
- Expect the progress bar in screenshots of step 4.
- A theme that overrides the `root` slot of `CcCrudImportStep4` keeps it positioned
  (`relative` or another position), so the hidden status stays inside it.

**Required for any app that renders its own step 4 around `useImportStep4Logic`** (its own
markup instead of Step4Import): it shows no progress and announces nothing by itself.
Render the bar and the status as Step4Import does:

```tsx
import { Box, LinearProgress } from "@mui/material";
import { visuallyHidden } from "@mui/utils";

const { counters, lastError } = useImportStep4Logic(props);
const { data, importDone } = props.state;
const rows = data.length;

<Box sx={{ position: "relative" }}>
	{rows > 0 && (
		<LinearProgress
			variant="determinate"
			value={counters.success + counters.failed}
			max={rows}
			aria-label={t("backend-components.crud.import.step4")}
		/>
	)}
	{/* the counters and the last error */}
	<Box role="status" sx={visuallyHidden}>
		{importDone &&
			t("backend-components.crud.import.result", {
				SUCCESS: counters.success,
				FAILED: counters.failed,
			})}
	</Box>
</Box>;
```

Render the status region all the time, also while it is empty, so screen readers notice
when its text changes. Take `importDone` from the wizard's state, not from a flag of your
own: then the message changes in the render that enables Finish, together with the focus
moving there.
