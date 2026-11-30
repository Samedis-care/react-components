import { jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
import React, { useCallback, useContext } from "react";
import { useFormContextLite } from "../Form";
import { BackActionButton } from "../DefaultFormPageButtons";
import { IsInFormDialogContext } from "../FormDialog";
export const useShouldRenderFlowEngineBackButton = () => {
    const { customProps } = useFormContextLite();
    const custProps = customProps;
    const isInDialog = useContext(IsInFormDialogContext);
    const goBack = custProps?.goBack;
    const hasCustomCloseHandler = custProps?.hasCustomSubmitHandler;
    return goBack && !(isInDialog && hasCustomCloseHandler);
};
/**
 * A back button that leaves the whole flow through the Form's goBack, as DefaultFormPage's
 * Back does: on unsaved changes it asks "Leave form page?" first, and an error of goBack is
 * reported and shown (EnhancedGoBackType)
 * @remarks Should only be rendered if useShouldRenderFlowEngineBackButton() returns true
 * @param props The props
 */
const FlowEngineBackButton = (props) => {
    const { customProps, submitting } = useFormContextLite();
    const custProps = customProps;
    const isInDialog = useContext(IsInFormDialogContext);
    const goBack = custProps?.goBack;
    const hasCustomCloseHandler = custProps?.hasCustomSubmitHandler;
    const handleBack = useCallback(() => {
        if (goBack)
            void goBack();
    }, [goBack]);
    return (_jsx(_Fragment, { children: goBack && !(isInDialog && hasCustomCloseHandler) && (_jsx(BackActionButton, { ...props, disabled: props.disabled || submitting, onClick: handleBack, children: props.children })) }));
};
export default React.memo(FlowEngineBackButton);
