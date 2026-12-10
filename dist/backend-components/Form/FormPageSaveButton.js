import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import React, { useId, useMemo } from "react";
import { Tooltip } from "@mui/material";
// deep import, not the standalone barrel: this module is reached through the Form barrel
// (see DefaultFormPageButtons)
import ActionButton from "../../standalone/UIKit/ActionButton";
import { useFormContextLite } from "./Form";
import useCCTranslations from "../../utils/useCCTranslations";
import combineClassNames from "../../utils/combineClassNames";
import FormPageSaveButtonTransition from "./FormPageSaveButtonTransition";
// the reason tooltip's transition, which keeps the reason while the tooltip closes
const TOOLTIP_SLOTS = { transition: FormPageSaveButtonTransition };
/**
 * The Save button of a form page's footer, as DefaultFormPage and FlowEngineSaveButton
 * render it: an ActionButton that says why the form is read-only, or cannot be saved yet.
 *
 * While the Form is read-only and at least one of its read-only reasons has a text
 * (FormProps.readOnlyReasons, a CRUD's editPermissionHint or newPermissionHint, "The form
 * is currently being saved" while it saves), and while a nested form of it is still
 * loading ("The form can be saved once it has fully loaded", see
 * FormContextData.nestedFormsLoading), those texts, joined with ", ", are the button's
 * accessible description and show in a tooltip while the pointer is on the button.
 * Reasons without a text are left out; with none left, the button has no description and
 * no tooltip. A tooltip that is open when its reasons go away (a save ends, the nested
 * form has loaded) closes, and keeps its text while it fades out.
 *
 * It neither saves nor disables itself: pass `onClick` and `disabled` (DefaultFormPage and
 * FlowEngineSaveButton disable it while the form has nothing to save, saves, is read-only
 * or a nested form of it is still loading). A
 * disabled Save stays focusable (see `disabled`), so keyboard focus stays on it during and
 * after a save, and keyboard users reach the reasons too: the tooltip also shows while the
 * button has keyboard focus. An `aria-describedby` of the caller is kept, before the
 * reasons. Render it inside a Form.
 * @remarks The button sits in a `span` that takes the pointer events a disabled button
 *          does not get (MUI's way to put a tooltip on a disabled button), also while the
 *          form is editable, so the button is not mounted again when the form turns
 *          read-only for a save.
 */
const FormPageSaveButton = (props) => {
    const { children, disabled, onClick, className, ...buttonProps } = props;
    const { t } = useCCTranslations();
    const { readOnlyReasons, nestedFormsLoading } = useFormContextLite();
    const descriptionId = useId();
    const reason = useMemo(() => [
        ...Object.values(readOnlyReasons),
        nestedFormsLoading ? t("backend-components.form.nested-loading") : null,
    ]
        .filter((text) => !!text)
        .join(", "), [readOnlyReasons, nestedFormsLoading, t]);
    const describedBy = reason
        ? [buttonProps["aria-describedby"], descriptionId].filter(Boolean).join(" ")
        : buttonProps["aria-describedby"];
    return (_jsx(Tooltip, { title: reason ? _jsx(_Fragment, { children: reason }) : "", describeChild: true, slots: TOOLTIP_SLOTS, children: _jsxs("span", { children: [_jsx(ActionButton, { ...buttonProps, "aria-disabled": disabled || undefined, className: combineClassNames([className, disabled && "Mui-disabled"]), onClick: disabled ? undefined : onClick, "aria-describedby": describedBy, children: children ?? t("common.buttons.save") }), reason && (_jsx("span", { id: descriptionId, hidden: true, children: reason }))] }) }));
};
export default React.memo(FormPageSaveButton);
