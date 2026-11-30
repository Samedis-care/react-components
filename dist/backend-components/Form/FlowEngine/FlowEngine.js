import { jsx as _jsx } from "react/jsx-runtime";
import React, { useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, } from "react";
import { styled, useThemeProps } from "@mui/material";
import { useFormContextLite } from "../Form";
import { captureError } from "../../../framework/ErrorReporting";
import focusContainer from "../../../utils/internal/focusContainer";
export const FlowStageContext = React.createContext(null);
/**
 * The stage API of the nearest FlowEngine, for components below a stage (a stepper,
 * buttons deeper in the tree)
 * @typeParam StageT The FlowEngine's union of stage names. It is not checked against the
 *            FlowEngine, and without it any string compiles; goToStage rejects a name
 *            that has no stage.
 * @throws Error "FlowStageContext not set" outside a FlowEngine
 */
export const useFlowStageContext = () => {
    const ctx = useContext(FlowStageContext);
    if (!ctx)
        throw new Error("FlowStageContext not set");
    return ctx;
};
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
const isStartScrolledAway = (el) => {
    // tolerance for subpixel positions
    const top = el.getBoundingClientRect().top + 1;
    if (top < 0)
        return true;
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
        if (getComputedStyle(parent).overflowY === "visible")
            continue;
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
const getStageComponent = (children, stage) => Object.prototype.hasOwnProperty.call(children, stage)
    ? (children[stage] ?? undefined)
    : undefined;
/**
 * The error for a stage name without a component in FlowEngineProps.children
 * @param stage The stage name
 */
const unknownStageError = (stage) => new Error(`FlowEngine: children has no component for stage "${stage}"`);
/**
 * The error for a stage change that goToStage refuses because another one still runs
 * @param stage The stage the refused call asked for
 */
const stageChangeRunningError = (stage) => new Error(`FlowEngine: the change to stage "${stage}" was refused, another stage change is still running`);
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
const FlowEngine = (inProps) => {
    const props = useThemeProps({ props: inProps, name: "CcFlowEngine" });
    const { defaultStage, formProps, children, stageLabels, disableAutoFocus } = props;
    const [stage, setStage] = useState(defaultStage);
    const { flowEngine, submit: formSubmit } = useFormContextLite();
    if (!flowEngine)
        throw new Error("Form not configured for flowEngine");
    // the stages of the latest render, so goToStage checks a name against them and keeps
    // its identity when the app passes a new object
    const childrenRef = useRef(children);
    childrenRef.current = children;
    // whether a stage change is running: set while the submit of a goToStage runs
    const changingRef = useRef(false);
    // the Form's submit for goToStage, which marks the stage change as running until the
    // submit settled. It is released before goToStage sets the stage, so the new stage can
    // change the stage once it mounted.
    const submit = useCallback(async (params) => {
        changingRef.current = true;
        try {
            return await formSubmit(params);
        }
        finally {
            changingRef.current = false;
        }
    }, [formSubmit]);
    const goToStage = useCallback(async (nextStage, submitToServer, options) => {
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
        if (changingRef.current)
            throw stageChangeRunningError(nextStage);
        // false: the Form's preSubmit cancelled the submit, nothing was staged or saved, so
        // the stage stays
        if (!(await submit({ ...options, submitToServer })))
            return false;
        setStage(nextStage);
        return true;
    }, [submit]);
    const safeGoToStage = useCallback(async (nextStage, submitToServer, options) => {
        try {
            return await goToStage(nextStage, submitToServer, options);
        }
        catch {
            // ignore, error is shown regardless
            return false;
        }
    }, [goToStage]);
    const context = useMemo(() => ({
        goToStage,
        safeGoToStage,
        stage,
    }), [goToStage, safeGoToStage, stage]);
    // after a stage change: the old stage's elements are gone, and with them the focus of
    // the button that changed the stage. A layout effect, so it runs before the browser paints
    // the old scroll position and before a dialog's focus trap takes the focus back, and after
    // the new stage's autoFocus.
    const rootRef = useRef(null);
    const shownStage = useRef(stage);
    useLayoutEffect(() => {
        if (shownStage.current === stage)
            return;
        shownStage.current = stage;
        const root = rootRef.current;
        if (disableAutoFocus || !root)
            return;
        const active = root.ownerDocument.activeElement;
        // the focus fell to the page or to a container around the flow (a dialog's); focus
        // in the new stage or elsewhere outside the flow stays where it is
        if (active && !active.contains(root))
            return;
        focusContainer(root);
        if (isStartScrolledAway(root))
            root.scrollIntoView({ block: "start" });
    }, [stage, disableAutoFocus]);
    const StageComp = getStageComponent(children, stage);
    if (!StageComp)
        throw unknownStageError(stage);
    const stageLabel = stageLabels?.[stage];
    return (_jsx(FlowStageContext.Provider, { value: context, children: _jsx(FlowEngineRoot, { ref: rootRef, role: stageLabel ? "group" : undefined, "aria-label": stageLabel, children: _jsx(StageComp, { formProps: formProps, goToStage: goToStage, safeGoToStage: safeGoToStage, stage: stage }) }) }));
};
export default React.memo(FlowEngine);
