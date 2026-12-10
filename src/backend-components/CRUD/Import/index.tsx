import React, {
	Dispatch,
	SetStateAction,
	useCallback,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { Button, Grid, Step, StepLabel, Stepper, styled } from "@mui/material";
import Step1LoadData from "./Step1LoadData";
import Step2ConnectData from "./Step2ConnectData";
import Step3ValidateReview from "./Step3ValidateReview";
import Step4Import from "./Step4Import";
import {
	ModelFieldDefinitionUnknown,
	ModelFieldNames,
	ModelUnknown,
} from "../../../backend-integration";
import { FileData } from "../../../standalone/FileUpload/Generic";
import useCCTranslations from "../../../utils/useCCTranslations";
import visuallyHidden from "../../../utils/internal/visuallyHidden";
import { ValidationResult } from "../../Form";
import { useCrudDispatchContext } from "../index";

/**
 * Converts one row of the uploaded worksheet into the value of one model field: an entry
 * of CrudImportProps.importConfig, or the script typed in step 2 of the unguided importer.
 *
 * `record` holds the row's cells by the text of the header row; an empty cell's key is
 * absent. Every value is a string: a text cell as typed, a boolean as `"TRUE"` or
 * `"FALSE"`, a date with its time and without an offset (`"2024-03-31T08:30:00"`, the same
 * in every timezone), a time without a date (a cell that holds less than one day, such as
 * 08:30) as `"08:30:00"`. A number arrives as JavaScript writes it, without its number
 * format: `"1234.5"` for 1.234,50 €, `"0.25"` for 25 %, `"0.30000000000000004"` for a sum
 * shown as 0,30, and from 10^21 on in exponent form (`"4.917012345678901e+21"`). A number
 * whose format writes zeros in front of it, as for a code (`00000`, `000-00-0000`),
 * arrives as the text it shows: `"01067"` for the postal code 01067.
 *
 * For a date-only field (ModelDataTypeDate, ModelDataTypeDateNullable) return a Date: the
 * importer validates and writes the calendar day it names, at 12:00 UTC as the date
 * pickers do. A Date at exactly 00:00 or 12:00 UTC names its UTC date
 * (`new Date("2024-03-31")`, `toDateOnly(…)`), any other its local date
 * (`new Date(record.Born)` of a date cell, which arrives as local time without an offset,
 * `"2024-03-31T00:00:00"`). In UTC+12 local midnight is 12:00 UTC, so there use
 * `new Date(record.Born.slice(0, 10))`, which names the cell's day in every timezone.
 *
 * `undefined` leaves the field out of the record: a row that updates a record keeps the
 * stored value. A row that creates a record is validated with the field empty (its type's
 * default value: `""` for text, `null` for a nullable type, `[]` for a multi-select), so a
 * required field refuses the row; the field is still left out of the record written. A field
 * the create form doesn't show (create visibility disabled) is not validated then. Which
 * rows create: see CrudImportProps.updateKey.
 *
 * Every other result, `null`, `""`, `0` and `false` included, is validated in step 3
 * (Validation & Review) and written in step 4 (Import data). Each of the two steps calls the
 * function once per row.
 *
 * The result must be a value of the field's type, or the review refuses the row (and
 * Connect data the script): a string for a text or enum field, an array of strings for a
 * multi-enum, a finite number for a number field (not `NaN`, as `Number("abc")` gives), a
 * valid Date for a date field (not an Invalid Date, as `new Date("n/a")` gives), `true` or
 * `false` for a boolean field. `null` passes, except for a multi-enum. A currency field
 * cannot be imported yet. The field's validators get only a value that passed.
 */
export type ConversionScriptFn = (record: Record<string, unknown>) => unknown;
export interface CrudImportProps<M extends ModelUnknown> {
	/**
	 * The model to import for
	 */
	model: M;
	/**
	 * The importer config
	 * Record<Field, JavaScript>
	 * @remarks Disables step 2
	 */
	importConfig?: Partial<Record<ModelFieldNames<M>, ConversionScriptFn>>;
	/**
	 * The field used to determine an ID of an existing record for purpose of updating that existing record
	 * instead of creating a new record.
	 * @remarks Without it every row creates a record. With it a row without a value for it
	 *          (`undefined`, `null` or `""`) creates a record; a row with a value updates the
	 *          record that has it, and creates one when none does. The review (step 3) doesn't
	 *          look records up, so it validates the fields such a row has no value for (see
	 *          ConversionScriptFn) in step 4, once the row creates: a row that lacks a
	 *          required value fails there and is not written.
	 */
	updateKey?: ModelFieldNames<M>;
	/**
	 * Additional filter parameter for backend index calls
	 */
	updateKeyAdditionalFilters?: Record<string, unknown>;
	/**
	 * How-to information
	 */
	howTo?: (string | React.ReactNode)[];
	/**
	 * Additional validation callback for imported records
	 * @param record The model record the row is written as: every conversion result
	 *        except `undefined` (see ConversionScriptFn), dotted fields nested. It can hold
	 *        a value that is not of its field's type (an Invalid Date, `NaN`, a string for a
	 *        number field): the review refuses that value whatever validate returns for it.
	 * @returns Validation errors
	 */
	validate?: (
		record: Record<string, unknown>,
	) => Promise<ValidationResult> | ValidationResult;
	/**
	 * Guided version
	 */
	guided: boolean;
}

export const IMPORT_STEPS = [
	"backend-components.crud.import.step1",
	"backend-components.crud.import.step2",
	"backend-components.crud.import.step3",
	"backend-components.crud.import.step4",
];

const Wrapper = styled(Grid, { name: "CcCrudImport", slot: "wrapper" })({
	width: "100%",
	height: "100%",
});

const StepContainer = styled(Grid, { name: "CcCrudImport", slot: "step" })({
	// takes the focus on a step change only (tabIndex -1, not a tab stop): no focus ring
	outline: "none",
	// the box the visually hidden heading and status of the step are placed in
	position: "relative",
});

const StepHeading = styled("h2", { name: "CcCrudImport", slot: "stepHeading" })(
	visuallyHidden,
);

const StepStatus = styled("div", { name: "CcCrudImport", slot: "stepStatus" })(
	visuallyHidden,
);

const StepCompleted = styled("span", {
	name: "CcCrudImport",
	slot: "stepCompleted",
})(visuallyHidden);

interface ConversionScript {
	script?: string; // optional string version of scriptFn for eval. stored for text field
	scriptFn: ConversionScriptFn;
	status: "pending" | "okay" | "error";
	error: Error | null;
}

export interface CrudImporterState {
	files: FileData[];
	data: Record<string, unknown>[];
	conversionScripts: Record<string, ConversionScript>;
	validationPassed: boolean;
	importDone: boolean;
}

export interface CrudImporterStepProps {
	model: ModelUnknown;
	updateKey: string | undefined;
	additionalUpdateKeyFilters: Record<string, unknown> | undefined;
	hasImportConfig: boolean;
	validate:
		| undefined
		| ((
				record: Record<string, unknown>,
		  ) => Promise<ValidationResult> | ValidationResult);
	state: CrudImporterState;
	setState: Dispatch<SetStateAction<CrudImporterState>>;
}

export const isFieldImportable = (
	name: string,
	field: ModelFieldDefinitionUnknown,
): boolean => {
	const createVisibility = field.visibility.create;
	const editVisibility = field.visibility.edit;
	const visibilityOkay =
		typeof createVisibility === "function" ||
		typeof editVisibility === "function" ||
		(!createVisibility.disabled && !createVisibility.readOnly) ||
		(!editVisibility.disabled && !editVisibility.readOnly);
	// no images
	const typeOkay = field.type.getFilterType() !== null;
	return name !== "id" && visibilityOkay && typeOkay;
};

/**
 * Whether the element can keep the keyboard focus: it is in the document and not disabled
 * @param el The element
 */
const canHoldFocus = (el: HTMLElement): boolean =>
	el.isConnected && !el.matches(":disabled");

export const useCrudImportLogic = <M extends ModelUnknown>(
	props: CrudImportProps<M>,
) => {
	const { model, importConfig, updateKey } = props;
	const guided = props.guided && importConfig;
	const crudCtx = useCrudDispatchContext();
	const { t } = useCCTranslations();

	if (updateKey && !model.fields[updateKey]?.filterable) {
		throw new Error("Update key not in model or not filterable");
	}

	const [activeStep, setActiveStep] = useState(0);
	const [state, setState] = useState<CrudImporterState>({
		files: [],
		data: [],
		conversionScripts: importConfig
			? Object.fromEntries(
					Object.entries(importConfig).map(([field, scriptFn]) => [
						field,
						{
							scriptFn,
							status: "pending",
							error: null,
						} as ConversionScript,
					]),
				)
			: {},
		validationPassed: false,
		importDone: false,
	});
	const hasImportConfig = !!importConfig;

	// the guided wizard has no Connect data
	const skipsConnectData = !!guided;
	const steps = useMemo(
		() =>
			IMPORT_STEPS.filter(
				(_label, index) => !(skipsConnectData && index === 1),
			),
		[skipsConnectData],
	);
	const stepIndex =
		skipsConnectData && activeStep > 1 ? activeStep - 1 : activeStep;
	const stepHeading = t("backend-components.crud.import.step_heading", {
		INDEX: stepIndex + 1,
		TOTAL: steps.length,
		STEP: t(IMPORT_STEPS[activeStep]),
	});

	// Keyboard focus on a step change. A step change can disable the Back or Next that
	// was pressed (Back on the first step, Next until the review passed, Finish until the
	// import is done), and a disabled button loses the focus to the page. Then the step
	// takes the focus, and the button gets it back once it is enabled again in the same step,
	// unless the focus has moved on.
	const stepRef = useRef<HTMLDivElement>(null);
	// the element that had the focus when the step was changed (the pressed Back or Next)
	const pressedRef = useRef<HTMLElement | null>(null);
	// the button whose focus the step took
	const restoreRef = useRef<HTMLElement | null>(null);
	// The step a status message announces: a step change that leaves the focus where it is
	// (on the pressed Back or Next, which stays enabled) is announced there. When the step
	// takes the focus, screen readers read its name instead, and the message is cleared.
	const [announcedStep, setAnnouncedStep] = useState<number | null>(null);
	// the step of the last commit
	const committedStepRef = useRef(activeStep);
	const rememberFocus = useCallback(() => {
		const doc = stepRef.current?.ownerDocument ?? document;
		const active = doc.activeElement;
		pressedRef.current =
			active instanceof HTMLElement && active !== doc.body ? active : null;
		restoreRef.current = null;
	}, []);
	// every commit: a button can be disabled after the step change (a review run again).
	// It sets the announced step only in a commit that changed the step or in which the step
	// took the focus, neither of which repeats in the commit that update causes.
	// eslint-disable-next-line react-hooks/exhaustive-deps
	useLayoutEffect(() => {
		const stepChanged = committedStepRef.current !== activeStep;
		committedStepRef.current = activeStep;
		const step = stepRef.current;
		const active = step?.ownerDocument.activeElement;
		const pressed = pressedRef.current;
		if (step && pressed && !canHoldFocus(pressed)) {
			pressedRef.current = null;
			// the focus is still on the button (the browser moves it later) or fell to the page
			// or to a container around the wizard; focus the user moved elsewhere stays there
			if (!active || active === pressed || active.contains(step)) {
				step.focus({ preventScroll: true });
				restoreRef.current = pressed.isConnected ? pressed : null;
				setAnnouncedStep(null);
				return;
			}
		} else if (step) {
			const restore = restoreRef.current;
			if (restore && canHoldFocus(restore)) {
				restoreRef.current = null;
				if (active === step) restore.focus();
			}
		}
		if (stepChanged) setAnnouncedStep(activeStep);
	});

	const next = useCallback(() => {
		rememberFocus();
		setActiveStep((prev) => prev + (prev == 0 && guided ? 2 : 1));
	}, [guided, rememberFocus]);
	const prev = useCallback(() => {
		rememberFocus();
		setActiveStep((prev) => prev - (prev == 2 && guided ? 2 : 1));
	}, [guided, rememberFocus]);
	const finish = useCallback(() => {
		crudCtx.showOverview(true);
	}, [crudCtx]);

	return {
		guided,
		activeStep,
		state,
		setState,
		hasImportConfig,
		next,
		prev,
		finish,
		/**
		 * For the element that holds the current step, which takes the keyboard focus when a
		 * step change disables the focused Back or Next (Back on the first step, Next until the
		 * review passed, Finish until the import is done). Give it `tabIndex={-1}`,
		 * `role="group"` and name it by the step's heading (`aria-labelledby` the element
		 * with stepHeading), so screen readers announce the step. Once that Next or Finish is
		 * enabled again, and the focus is still on the step, it gets the focus back. A focused
		 * button that stays enabled keeps the focus, and stepAnnouncement announces the step.
		 * Without the ref, focus is left to the browser.
		 */
		stepRef,
		/**
		 * The translation keys of the steps the stepper shows, in order: IMPORT_STEPS, without
		 * Connect data (`IMPORT_STEPS[1]`) in the guided wizard
		 */
		steps,
		/**
		 * The position of the current step in `steps`, from 0: the stepper's `activeStep`.
		 * Mark that step with `aria-current="step"`, and the steps before it as completed in
		 * text screen readers read (`backend-components.crud.import.step_completed`): the
		 * stepper shows both only to the eye (by color, and a check icon hidden from assistive
		 * technology).
		 */
		stepIndex,
		/**
		 * The heading of the current step, translated: "Step 2 of 4: Connect data", the number
		 * and count of the steps the stepper shows. Render it as the step's heading (an `h2`
		 * in CrudImport, visually hidden: the stepper shows the step), and name the step's
		 * element (stepRef) by it.
		 */
		stepHeading,
		/**
		 * The text of a status message (`role="status"`) that announces a step change which
		 * leaves the keyboard focus on the pressed Back or Next: stepHeading of the new step.
		 * Empty when the wizard opens, and when the step took the focus (screen readers read
		 * its name then). Render the status region all the time, also while it is empty, so
		 * screen readers notice when the text changes.
		 */
		stepAnnouncement: announcedStep === activeStep ? stepHeading : "",
	};
};

const CrudImport = <M extends ModelUnknown>(props: CrudImportProps<M>) => {
	const { t } = useCCTranslations();
	const { updateKeyAdditionalFilters, howTo, model, updateKey, validate } =
		props;
	const {
		guided,
		activeStep,
		state,
		setState,
		hasImportConfig,
		next,
		prev,
		finish,
		stepRef,
		steps,
		stepIndex,
		stepHeading,
		stepAnnouncement,
	} = useCrudImportLogic(props);
	const headingId = useId();

	return (
		<Wrapper
			container
			sx={{
				flexDirection: "column",
				justifyContent: "space-between",
				alignItems: "stretch",
			}}
			spacing={2}
			wrap={"nowrap"}
		>
			<Grid>
				<Stepper activeStep={stepIndex}>
					{steps.map((label, index) => (
						<Step
							key={index.toString(16)}
							aria-current={index === stepIndex ? "step" : undefined}
						>
							<StepLabel>
								{t(label)}
								{index < stepIndex && (
									<>
										{" "}
										<StepCompleted>
											{t("backend-components.crud.import.step_completed")}
										</StepCompleted>
									</>
								)}
							</StepLabel>
						</Step>
					))}
				</Stepper>
			</Grid>
			<StepContainer
				size="grow"
				ref={stepRef}
				tabIndex={-1}
				role="group"
				aria-labelledby={headingId}
			>
				<StepHeading id={headingId}>{stepHeading}</StepHeading>
				{activeStep === 0 && (
					<Step1LoadData
						model={model}
						howTo={guided ? howTo : undefined}
						updateKey={updateKey}
						additionalUpdateKeyFilters={updateKeyAdditionalFilters}
						hasImportConfig={hasImportConfig}
						validate={validate}
						state={state}
						setState={setState}
					/>
				)}
				{activeStep === 1 && (
					<Step2ConnectData
						model={model}
						updateKey={updateKey}
						additionalUpdateKeyFilters={updateKeyAdditionalFilters}
						hasImportConfig={hasImportConfig}
						validate={validate}
						state={state}
						setState={setState}
					/>
				)}
				{activeStep === 2 && (
					<Step3ValidateReview
						model={model}
						updateKey={updateKey}
						additionalUpdateKeyFilters={updateKeyAdditionalFilters}
						hasImportConfig={hasImportConfig}
						validate={validate}
						state={state}
						setState={setState}
					/>
				)}
				{activeStep === 3 && (
					<Step4Import
						model={model}
						updateKey={updateKey}
						additionalUpdateKeyFilters={updateKeyAdditionalFilters}
						hasImportConfig={hasImportConfig}
						validate={validate}
						state={state}
						setState={setState}
					/>
				)}
				<StepStatus role="status">{stepAnnouncement}</StepStatus>
			</StepContainer>
			<Grid>
				<Grid container spacing={2}>
					{activeStep !== 3 && (
						<Grid>
							<Button
								variant={"contained"}
								disabled={activeStep === 0 || activeStep >= 3}
								onClick={prev}
							>
								{t("common.buttons.back")}
							</Button>
						</Grid>
					)}
					<Grid>
						<Button
							variant={"contained"}
							disabled={
								(activeStep === 0 && state.files.length === 0) ||
								(activeStep === 2 && !state.validationPassed) ||
								(activeStep === 3 && !state.importDone)
							}
							onClick={activeStep === 3 ? finish : next}
						>
							{activeStep === 3
								? t("common.buttons.finish")
								: t("common.buttons.next")}
						</Button>
					</Grid>
				</Grid>
			</Grid>
		</Wrapper>
	);
};

export default React.memo(CrudImport) as typeof CrudImport;
export type CrudImportType = typeof CrudImport;
