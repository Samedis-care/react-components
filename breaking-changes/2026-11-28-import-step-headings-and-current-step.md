# The import wizard's steps have headings, its stepper marks the current and completed steps, and a step change is announced

- **Date:** 2026-11-28
- **Kind:** behavior, theme
- **Scope:** CRUD import wizard (`backend-components/CRUD/Import`): CrudImport, useCrudImportLogic, Step2ConnectData

## What changed

Nothing changes on screen. For assistive technology:

- The stepper's current step (its `li`) has `aria-current="step"`, and each step before it
  ends with a visually hidden "completed" (new key
  `backend-components.crud.import.step_completed`, in all 8 locales), so a screen reader
  reads "Upload data completed".
- Each step has a visually hidden heading of level 2: "Step 2 of 4: Connect data" (new key
  `backend-components.crud.import.step_heading` with `{{INDEX}}`, `{{TOTAL}}` and
  `{{STEP}}`, in all 8 locales). It counts the steps the stepper shows, so the guided
  wizard has three: "Step 2 of 3: Validation & Review".
- The step's container (the group that takes the focus when a step change disables the
  focused Back or Next) is named by that heading through `aria-labelledby`: "Step 1 of 4:
  Upload data" instead of "Upload data".
- A step change that leaves the focus on the pressed Back or Next is announced in a
  visually hidden status region (`role="status"`) at the end of the step's container: the
  new step's heading. When the step's container takes the focus, the status region stays
  empty and screen readers read the container's name instead. Nothing is announced when
  the wizard opens.
- Step2ConnectData's two headings ("Source fields", "Destination fields") are `h3`
  elements, one level below the step's heading; they were `h5`. They look as before (the
  `h5` variant).
- `useCrudImportLogic` returns four more fields: `steps` (the translation keys of the steps
  the stepper shows), `stepIndex` (the current step's position in `steps`), `stepHeading`
  (the current step's heading, translated) and `stepAnnouncement` (the text of the status
  region).
- Theme: the step's container (slot `step` of `CcCrudImport`) is `position: relative`, so
  the hidden heading and status lie inside it. `CcCrudImport` has three new slots:
  `stepHeading`, `stepStatus` and `stepCompleted` (the hidden "completed").

## Why

The stepper read the same list in every step: nothing said which step is current, and the
check icons of the completed steps are hidden from screen readers. No step had a heading,
so heading navigation found nothing on most steps, and Connect data's headings jumped to
level 5. A step change that kept the focus on Next replaced the content above it without a
word.

## Migration

Nothing is required for an app that renders CrudImport (the CRUD's default importer).

- Tests or scripts that find the step's group by its name need the heading's text:
  `getByRole("group", { name: "Step 1 of 4: Upload data" })`. Step 2's headings are `h3`.
- The step heading is of level 2. Put the importer below a heading of level 1 (e.g. the
  page's PageTitle), so the page's headings don't skip a level.
- A theme that overrides the `step` slot of `CcCrudImport` keeps it positioned (`relative`
  or another position), so the hidden heading and status stay inside it.

**Required for any app that renders its own layout around `useCrudImportLogic`** (its own
stepper and step container, with the step components): it gets Step2ConnectData's `h3`
headings and nothing else by itself, so its step 2 headings follow the page's heading
without a level 2 between them, and screen readers still hear no current step and no step
change. Render the new fields as CrudImport does:

```tsx
import { Box, Grid, Step, StepLabel, Stepper } from "@mui/material";
import { visuallyHidden } from "@mui/utils";

const { activeStep, stepRef, steps, stepIndex, stepHeading, stepAnnouncement /* … */ } =
	useCrudImportLogic(props);
const headingId = useId();

<Stepper activeStep={stepIndex}>
	{steps.map((label, index) => (
		<Step key={label} aria-current={index === stepIndex ? "step" : undefined}>
			<StepLabel>
				{t(label)}
				{index < stepIndex && (
					<>
						{" "}
						<Box component="span" sx={visuallyHidden}>
							{t("backend-components.crud.import.step_completed")}
						</Box>
					</>
				)}
			</StepLabel>
		</Step>
	))}
</Stepper>
<Grid
	ref={stepRef}
	tabIndex={-1}
	role="group"
	aria-labelledby={headingId}
	sx={{ outline: "none", position: "relative" }}
>
	<Box component="h2" id={headingId} sx={visuallyHidden}>
		{stepHeading}
	</Box>
	{/* the step components, by activeStep */}
	<Box role="status" sx={visuallyHidden}>
		{stepAnnouncement}
	</Box>
</Grid>
```

Render the status region all the time, also while it is empty, so screen readers notice
when its text changes.
