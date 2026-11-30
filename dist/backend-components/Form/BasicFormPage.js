import { jsx as _jsx } from "react/jsx-runtime";
import React, { createContext, useCallback, useContext, useEffect, useState, } from "react";
import { useFormContextLite } from "../Form";
import { FormPageGuardContext } from "./FormPageGuard";
import { useDialogContext } from "../../framework/DialogContextProvider";
import { captureError } from "../../framework/ErrorReporting";
import { showErrorDialog } from "../../non-standalone/Dialog/Utils";
import FormPageLayout from "../../standalone/Form/FormPageLayout";
import FormLoaderOverlay from "../../standalone/Form/FormLoaderOverlay";
import useCCTranslations from "../../utils/useCCTranslations";
import { RouteContext } from "../../standalone/Routes/Route";
import { useThemeProps } from "@mui/material";
export const BasicFormPageNestingContext = createContext(null);
const BasicFormPage = (inProps) => {
    const props = useThemeProps({ props: inProps, name: "CcBasicFormPage" });
    const { submit, 
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    safeSubmit: unusedSafeSubmit, // replaced by handleSafeSubmit below, must not reach the renderer
    dirty, stagedDirty, disableRouting, postSubmitHandler, isSubmitting, children: FormButtons, form, childrenProps, customProps, formPageLayoutComponent, ...otherProps } = props;
    const { t } = useCCTranslations();
    const { readOnly, readOnlyReasons } = useFormContextLite();
    const [childActiveCount, setChildActiveCount] = useState(0);
    const childActive = childActiveCount > 0;
    const setChildActive = useCallback((active) => {
        setChildActiveCount((c) => c + (active ? 1 : -1));
    }, []);
    const hideParent = useContext(BasicFormPageNestingContext);
    useEffect(() => {
        if (!hideParent)
            return;
        hideParent(true);
        return () => hideParent(false);
    }, [hideParent]);
    const [pushDialog] = useDialogContext();
    const routeCtx = useContext(RouteContext);
    if (!disableRouting && !routeCtx)
        throw new Error("no route match");
    // the leave guard belongs to the Form, which keeps the changes also while this page is
    // not mounted (a page in a routed tab panel when another tab is open): this page only
    // switches it on, for the rest of the Form's life
    const pageGuard = useContext(FormPageGuardContext);
    useEffect(() => {
        pageGuard?.enable();
    }, [pageGuard]);
    // the customProps the page got from the Form have the confirming goBack already (the Form
    // hands them on that way), so the footer gets them as the page passes them
    const footerCustomProps = customProps;
    const handleSubmit = useCallback(async () => {
        await submit();
        if (postSubmitHandler) {
            try {
                await postSubmitHandler();
            }
            catch (e) {
                captureError(e, { source: "BasicFormPage.postSubmitHandler" });
                await showErrorDialog(pushDialog, e);
            }
        }
    }, [submit, postSubmitHandler, pushDialog]);
    // note: a postSubmitHandler which throws doesn't make this return false, the record was saved
    // either way and the failure is shown to the user by handleSubmit itself
    const handleSafeSubmit = useCallback(async () => {
        try {
            await handleSubmit();
            return true;
        }
        catch {
            // ignore, shown to user via ErrorComponent and reported via captureError in submitForm
            return false;
        }
    }, [handleSubmit]);
    const UsedFormPageLayout = formPageLayoutComponent ?? FormPageLayout;
    return (_jsx(BasicFormPageNestingContext.Provider, { value: setChildActive, children: _jsx(UsedFormPageLayout, { body: form, footer: childActive ? null : (_jsx(FormButtons, { ...childrenProps, ...otherProps, showBackButtonOnly: otherProps.showBackButtonOnly ||
                    (readOnly && !Object.values(readOnlyReasons).find((e) => !!e)), readOnly: readOnly, readOnlyReasons: readOnlyReasons, isSubmitting: isSubmitting, dirty: dirty, stagedDirty: stagedDirty, disableRouting: disableRouting, submit: handleSubmit, safeSubmit: handleSafeSubmit, customProps: footerCustomProps })), other: childActive ? undefined : (_jsx(FormLoaderOverlay, { visible: isSubmitting, message: t("backend-components.form.read-only.submitting") })) }) }));
};
export default React.memo(BasicFormPage);
