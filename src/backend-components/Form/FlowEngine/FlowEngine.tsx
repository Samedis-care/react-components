import React, {
	useCallback,
	useContext,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { styled } from "@mui/material";
import useCCThemeProps from "../../../utils/internal/useCCThemeProps";
import { FormSubmitOptions, PageProps, useFormContextLite } from "../Form";
import { ModelUnknown } from "../../../backend-integration";
import { captureError } from "../../../framework/ErrorReporting";
import focusContainer from "../../../utils/internal/focusContainer";

export interface FlowEngineFormProps {
	buttons: React.ReactNode;
}

export type FlowFormProps<M extends ModelUnknown, CustomPropsT> = PageProps<
	M,
	FlowEngineFormProps & CustomPropsT
>;

export interface FlowStageProps<
	M extends ModelUnknown,
	StageT extends string,
	CustomPropsT,
> extends FlowStageContextType<StageT> {
	formProps: PageProps<M, CustomPropsT>;
}

/**
 * The options of the submit a stage change makes, besides submitToServer
 */
export type FlowStageSubmitOptions = Omit<FormSubmitOptions, "submitToServer">;

export interface FlowStageContextType<StageT extends string> {
	/**
	 * Go to next stage (or current stage to submit)
	 * @param nextStage The next stage, a key of FlowEngineProps.children
	 * @param submitToServer Submit to server?
	 * @param options The submit's further options, e.g. ignoreWarnings when the
	 *                warnings were already confirmed by a submit just before
	 * @returns true once the stage changed (or, for the current stage, its values were
	 *          submitted); false when the Form's preSubmit cancelled the submit (returned
	 *          true or threw): nothing was staged or saved, and the stage stays
	 * @throws ValidationError
	 * @throws Error that names nextStage when FlowEngineProps.children has no component for
	 *         it. Nothing is submitted then, the stage stays, and the error is reported via
	 *         the global error reporting config and logged to the console.
	 * @throws Error that names nextStage when another stage change of this FlowEngine still
	 *         runs (a goToStage or safeGoToStage call that has not settled, e.g. one that
	 *         saves): the call is refused. Nothing is submitted, the form stays busy until the
	 *         running stage change finished, and that one's stage is shown. The error is
	 *         neither shown by the form's errorComponent nor reported.
	 * @remarks this calls FormEngine submitForm and if it submitted sets the stage
	 * @remarks The submit validates the fields the shown stage renders and alwaysSubmitFields,
	 *          stages their values and those of hidden fields, and resets every other value
	 *          to the staged record. A value set from code for a field the shown stage does
	 *          not render is lost then and never saved, unless alwaysSubmitFields (the Form's
	 *          or the stage config's) lists the field or the stage config turns
	 *          onlySubmitMounted off. See FormProps.flowEngine and FormFlowEngineStageConfig.
	 */
	goToStage: (
		nextStage: StageT,
		submitToServer: boolean,
		options?: FlowStageSubmitOptions,
	) => Promise<boolean>;
	/**
	 * Like goToStage, but swallows the error instead of throwing
	 * @param nextStage The next stage
	 * @param submitToServer Submit to server?
	 * @param options The submit's further options, see goToStage
	 * @returns false if submitting failed, the Form's preSubmit cancelled it, or nextStage has
	 *          no component, true otherwise
	 * @remarks if submitting fails or is cancelled the stage is left unchanged. The error is
	 *          shown by the form's errorComponent and reported via the global error reporting
	 *          config regardless. A nextStage without a component is reported and logged, see
	 *          goToStage.
	 *          A call while another stage change runs resolves false too: it is refused, and
	 *          nothing is shown or reported, see goToStage.
	 * @see goToStage
	 * @see FormContextData.safeSubmit
	 */
	safeGoToStage: (
		nextStage: StageT,
		submitToServer: boolean,
		options?: FlowStageSubmitOptions,
	) => Promise<boolean>;
	/**
	 * the current stage
	 */
	stage: StageT;
}

export const FlowStageContext =
	React.createContext<FlowStageContextType<string> | null>(null);
/**
 * The stage API of the nearest FlowEngine, for components below a stage (a stepper,
 * buttons deeper in the tree)
 * @typeParam StageT The FlowEngine's union of stage names. It is not checked against the
 *            FlowEngine, and without it any string compiles; goToStage rejects a name
 *            that has no stage.
 * @throws Error "FlowStageContext not set" outside a FlowEngine
 */
export const useFlowStageContext = <StageT extends string>() => {
	const ctx = useContext(FlowStageContext);
	if (!ctx) throw new Error("FlowStageContext not set");
	return ctx as unknown as FlowStageContextType<StageT>;
};

export interface FlowEngineProps<
	M extends ModelUnknown,
	StageT extends string,
	CustomPropsT,
> {
	/**
	 * The stage shown first, a key of children; also the stage after a reload, as the stage
	 * is not kept in the URL or the browser history (see FlowEngine)
	 * @remarks A name without a component in children fails the render with the error
	 *          goToStage rejects with for it.
	 */
	defaultStage: StageT;
	formProps: PageProps<M, CustomPropsT>;
	/**
	 * One component per stage, keyed by stage name
	 * @remarks Only the object's own keys are stages, and only those with a component.
	 */
	children: Record<
		StageT,
		React.ComponentType<FlowStageProps<M, StageT, CustomPropsT>>
	>;
	/**
	 * The name of each stage for assistive technology, translated: the step title the user
	 * sees, e.g. `{ contact: "Step 2 of 4: Contact" }`.
	 *
	 * The stage is rendered in a container that is a `group` with this name. A stage change
	 * moves the focus to that container (see disableAutoFocus), so screen readers announce
	 * the name. A stage without a name gets a container without a role or name, and its
	 * stage change is not announced.
	 * @remarks Pass a module constant or a memoized object, so FlowEngine does not render
	 *          again for a new object with the same names.
	 * @default undefined (no stage has a name)
	 */
	stageLabels?: Partial<Record<StageT, string>>;
	/**
	 * Leaves the focus and the scroll position as they are after a stage change, for an app
	 * that moves the focus itself.
	 *
	 * Without it, after a stage change the new stage's container takes the focus (it shows
	 * no focus ring; the next Tab goes to the first control of the stage), and if the start
	 * of the new stage is scrolled out of view, it is scrolled to the top of its scroll area
	 * (the window, a dialog's content). The container is focusable only while it holds that
	 * focus: it is never a tab stop, and a click on blank space in the stage does not focus
	 * it, so the next Tab goes on from the point clicked. Nothing changes when the new stage focused a control
	 * itself (`autoFocus`) or when the focus is on an element outside the FlowEngine, e.g. a
	 * stepper around it. The first stage after mount is never focused or scrolled, and
	 * neither is the shown stage when goToStage stays on it.
	 * @default false
	 */
	disableAutoFocus?: boolean;
}

/**
 * The FlowEngine props a theme can set (`components.CcFlowEngine.defaultProps`)
 */
export type FlowEngineThemeProps = Pick<
	FlowEngineProps<ModelUnknown, string, unknown>,
	"disableAutoFocus"
>;

/**
 * The theme slots of FlowEngine (`components.CcFlowEngine.styleOverrides`): `root` is the
 * container of the stage (a flex column that grows, so a stage that fills its parent still
 * does; no outline when it has the focus)
 */
export type FlowEngineClassKey = "root";

const FlowEngineRoot = styled("div", { name: "CcFlowEngine", slot: "root" })({
	display: "flex",
	flexDirection: "column",
	flexGrow: 1,
	outline: "none",
});

/**
 * Whether the top edge of the element is above the visible area of the window or of an
 * ancestor that clips it (a scroll area)
 * @param el The element
 */
const isStartScrolledAway = (el: HTMLElement): boolean => {
	// tolerance for subpixel positions
	const top = el.getBoundingClientRect().top + 1;
	if (top < 0) return true;
	for (let parent = el.parentElement; parent; parent = parent.parentElement) {
		if (getComputedStyle(parent).overflowY === "visible") continue;
		if (top < parent.getBoundingClientRect().top + parent.clientTop)
			return true;
	}
	return false;
};

/**
 * The component of a stage
 * @param children FlowEngineProps.children
 * @param stage The stage name
 * @returns The component, or undefined if children has none for the name (also for a name
 *          every object inherits, such as "constructor")
 */
const getStageComponent = <C,>(
	children: Record<string, C | null | undefined>,
	stage: string,
): C | undefined =>
	Object.prototype.hasOwnProperty.call(children, stage)
		? (children[stage] ?? undefined)
		: undefined;

/**
 * The error for a stage name without a component in FlowEngineProps.children
 * @param stage The stage name
 */
const unknownStageError = (stage: string): Error =>
	new Error(`FlowEngine: children has no component for stage "${stage}"`);

/**
 * The error for a stage change that goToStage refuses because another one still runs
 * @param stage The stage the refused call asked for
 */
const stageChangeRunningError = (stage: string): Error =>
	new Error(
		`FlowEngine: the change to stage "${stage}" was refused, another stage change is still running`,
	);

/**
 * Multi-step form: renders the component of the current stage from `children` and gives it
 * the stage API (goToStage, safeGoToStage, stage) and the page props; useFlowStageContext
 * gives the components below it the same API. Render it in the page component of a Form
 * with `flowEngine`.
 *
 * It runs one stage change at a time: a goToStage call while another one runs (e.g. saves)
 * is refused, so the form stays busy until the running one finished and shows its stage.
 *
 * The stage is component state, like the active step of MUI's Stepper: it is not in the
 * URL, and a stage change adds no entry to the browser history. The browser's Back and
 * Forward therefore never go to another stage: they leave the page the Form is on, guarded
 * like any other navigation away from the Form (a form page's leave guard asks first while
 * the form is dirty). A reload or a new mount starts at defaultStage again; what the stages
 * staged and did not save is gone then, as every unsaved value of a Form is. An app that
 * wants its steps in the history puts them on routes below the Form's route instead of
 * stages: the leave guard lets a navigation inside the Form's route through.
 */
const FlowEngine = <
	M extends ModelUnknown,
	StageT extends string,
	CustomPropsT,
>(
	inProps: FlowEngineProps<M, StageT, CustomPropsT>,
) => {
	const props = useCCThemeProps({ props: inProps, name: "CcFlowEngine" });
	const { defaultStage, formProps, children, stageLabels, disableAutoFocus } =
		props;
	const [stage, setStage] = useState(defaultStage);
	const { flowEngine, submit: formSubmit } = useFormContextLite<ModelUnknown>();
	if (!flowEngine) throw new Error("Form not configured for flowEngine");
	// the stages of the latest render, so goToStage checks a name against them and keeps
	// its identity when the app passes a new object
	const childrenRef = useRef(children);
	childrenRef.current = children;
	// whether a stage change is running: set while the submit of a goToStage runs
	const changingRef = useRef(false);
	// the Form's submit for goToStage, which marks the stage change as running until the
	// submit settled. It is released before goToStage sets the stage, so the new stage can
	// change the stage once it mounted.
	const submit = useCallback(
		async (params: FormSubmitOptions): Promise<boolean> => {
			changingRef.current = true;
			try {
				return await formSubmit(params);
			} finally {
				changingRef.current = false;
			}
		},
		[formSubmit],
	);

	const goToStage = useCallback(
		async (
			nextStage: StageT,
			submitToServer: boolean,
			options?: FlowStageSubmitOptions,
		): Promise<boolean> => {
			// checked before the submit, so an unknown name neither stages nor saves anything,
			// and the render below never gets a stage without a component
			if (!getStageComponent(childrenRef.current, nextStage)) {
				const error = unknownStageError(nextStage);
				captureError(error, { source: "FlowEngine.goToStage" });
				// safeGoToStage swallows the error, so the developer would not see it otherwise
				// eslint-disable-next-line no-console
				console.error("[Components-Care] [FlowEngine]", error);
				throw error;
			}
			// one stage change at a time: a second submit would end the form's busy state while
			// the first one still saves, and the first one's stage would replace this one's
			if (changingRef.current) throw stageChangeRunningError(nextStage);
			// false: the Form's preSubmit cancelled the submit, nothing was staged or saved, so
			// the stage stays
			if (!(await submit({ ...options, submitToServer }))) return false;
			setStage(nextStage);
			return true;
		},
		[submit],
	);

	const safeGoToStage = useCallback(
		async (
			nextStage: StageT,
			submitToServer: boolean,
			options?: FlowStageSubmitOptions,
		): Promise<boolean> => {
			try {
				return await goToStage(nextStage, submitToServer, options);
			} catch {
				// ignore, error is shown regardless
				return false;
			}
		},
		[goToStage],
	);

	const context = useMemo(
		(): FlowStageContextType<StageT> => ({
			goToStage,
			safeGoToStage,
			stage,
		}),
		[goToStage, safeGoToStage, stage],
	);

	// after a stage change: the old stage's elements are gone, and with them the focus of
	// the button that changed the stage. A layout effect, so it runs before the browser paints
	// the old scroll position and before a dialog's focus trap takes the focus back, and after
	// the new stage's autoFocus.
	const rootRef = useRef<HTMLDivElement>(null);
	const shownStage = useRef(stage);
	useLayoutEffect(() => {
		if (shownStage.current === stage) return;
		shownStage.current = stage;
		const root = rootRef.current;
		if (disableAutoFocus || !root) return;
		const active = root.ownerDocument.activeElement;
		// the focus fell to the page or to a container around the flow (a dialog's); focus
		// in the new stage or elsewhere outside the flow stays where it is
		if (active && !active.contains(root)) return;
		focusContainer(root);
		if (isStartScrolledAway(root)) root.scrollIntoView({ block: "start" });
	}, [stage, disableAutoFocus]);

	const StageComp = getStageComponent(children, stage);
	if (!StageComp) throw unknownStageError(stage);
	const stageLabel = stageLabels?.[stage];
	return (
		<FlowStageContext.Provider
			value={context as unknown as FlowStageContextType<string>}
		>
			<FlowEngineRoot
				ref={rootRef}
				role={stageLabel ? "group" : undefined}
				aria-label={stageLabel}
			>
				<StageComp
					formProps={formProps}
					goToStage={goToStage}
					safeGoToStage={safeGoToStage}
					stage={stage}
				/>
			</FlowEngineRoot>
		</FlowStageContext.Provider>
	);
};

export default React.memo(FlowEngine) as typeof FlowEngine;
