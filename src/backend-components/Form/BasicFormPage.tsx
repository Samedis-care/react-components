import React, {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useState,
} from "react";
import { FormContextData, PageProps, useFormContextLite } from "../Form";
import { FormPageGuardContext } from "./FormPageGuard";
import { useDialogContext } from "../../framework/DialogContextProvider";
import { captureError } from "../../framework/ErrorReporting";
import { ModelUnknown } from "../../backend-integration/Model/Model";
import { showErrorDialog } from "../../non-standalone/Dialog/Utils";
import FormPageLayout, {
	FormPageLayoutProps,
} from "../../standalone/Form/FormPageLayout";
import FormLoaderOverlay from "../../standalone/Form/FormLoaderOverlay";
import useCCTranslations from "../../utils/useCCTranslations";
import { RouteContext } from "../../standalone/Routes/Route";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import { CrudFormProps } from "../CRUD";

export interface BasicFormPageRendererProps<CustomPropsT> extends Omit<
	PageProps<ModelUnknown, CustomPropsT>,
	"submit" | "safeSubmit" | "dirty"
> {
	/**
	 * Function to submit everything
	 * @remarks throws if submitting fails
	 */
	submit: () => Promise<void>;
	/**
	 * Function to submit everything, swallowing any error
	 * @returns false if submitting failed, true otherwise
	 * @see FormContextData.safeSubmit
	 */
	safeSubmit: () => Promise<boolean>;
	/**
	 * Is the form dirty?
	 * @see FormContextData.dirty
	 */
	dirty: boolean;
	/**
	 * Is the form read-only
	 */
	readOnly: boolean;
	/**
	 * Optional read-only reasons
	 */
	readOnlyReasons: FormContextData<ModelUnknown>["readOnlyReasons"];
	/**
	 * Show back button only when not enough permission
	 */
	showBackButtonOnly?: boolean;
	/**
	 * Automatically go back after submit
	 */
	autoBack?: boolean;
	/**
	 * Confirm dialog message
	 */
	confirmDialogMessage?: string;
}

/**
 * The goBack of the customProps a Form hands on (FormProps.customProps): to its page
 * component (PageProps), in useFormContext and useFormContextLite, and so to the footer of
 * BasicFormPage. Every back action in a form page gets it: the footer's Back, a button in the
 * page body, FlowEngineBackButton, the back action of an app's page layout.
 */
export type EnhancedGoBackType = {
	/**
	 * Closes the form page, asking the user for confirmation if the form holds unsaved changes
	 * (dirty or, in flow mode, stagedDirty) at the call, as the form engine sees them: also
	 * right after a save resolved, before React re-rendered, and for a change a control made in
	 * its mount effect. It asks only while a form page (BasicFormPage, DefaultFormPage,
	 * EditOnlyFormPage) guards the form, which it does from the first time one mounted in the
	 * Form on; a Form without a form page is left without asking, as it takes no leave guard.
	 * @param forceRefresh Force a refresh of the CRUD data grid after navigating back? (default false)
	 * @param forceNavigate Skip the unsaved changes confirmation dialog and navigate back immediately? (default false).
	 *                      Has no effect if the form isn't dirty or is read-only for a reason other than a
	 *                      pending save, as no dialog is shown then.
	 * @returns A promise which resolves once the user confirmed (or the dialog was skipped) and navigation happened.
	 *          Resolves without navigating if the user cancelled the confirmation dialog (No, Escape, a
	 *          backdrop click). An error thrown by the goBack passed to the Form does not reject it: the
	 *          error is reported (captureError, source "BasicFormPage.goBack") and shown in an error
	 *          dialog, and the promise resolves once that dialog is closed.
	 * @remarks Enhances CrudFormProps.goBack, which only takes forceRefresh and shows no confirmation dialog.
	 *          A navigation the goBack passed to the Form starts synchronously (CRUD's goBack does)
	 *          passes without asking about this form again, and so does a close of the FullFormDialog
	 *          the form is in (FormDialogDispatch.close); either asks once about other dirty forms it
	 *          leaves. A navigation it starts later asks again. When goBack does not leave the form,
	 *          the form stays guarded.
	 * @see CrudFormProps.goBack
	 */
	goBack: (
		forceRefresh?: boolean,
		forceNavigate?: boolean,
	) => Promise<void> | void;
};
/**
 * The customProps as a Form hands them on: to its page component (PageProps.customProps), in
 * useFormContext and useFormContextLite, and to the footer of BasicFormPage, which gets the
 * customProps its page passes it. Without a goBack function they are the customProps passed
 * to the Form themselves. With one, they are a copy whose goBack is the confirming one
 * (EnhancedGoBackType): the copy has the prototype of those customProps (a class instance's
 * methods stay), and their own properties, getters as getters. The copy is made again when
 * the Form's customProps change, and its goBack stays the same function for the life of the
 * Form: when called, it calls the goBack of the latest customProps passed to the Form, as
 * their method (a goBack method keeps its this). PageProps and the form contexts type them
 * as the Form's customProps type: cast them to this type to pass forceNavigate.
 */
export type EnhancedCustomProps<T> =
	T extends Pick<CrudFormProps, "goBack">
		? Omit<T, "goBack"> & EnhancedGoBackType
		: T;

export interface BasicFormPageProps<
	RendererPropsT,
	CustomPropsT,
> extends PageProps<ModelUnknown, CustomPropsT> {
	/**
	 * Called after submit successfully completed
	 */
	postSubmitHandler?: () => Promise<void> | void;
	/**
	 * The form page contents renderer
	 */
	children: React.ComponentType<
		BasicFormPageRendererProps<EnhancedCustomProps<CustomPropsT>> &
			RendererPropsT
	>;
	/**
	 * Additional props passed to children
	 */
	childrenProps: RendererPropsT;
	/**
	 * Actual form
	 */
	form: React.ReactNode;
	/**
	 * read only mode?
	 */
	showBackButtonOnly?: boolean;
	/**
	 * custom form page layout component
	 */
	formPageLayoutComponent?: React.ComponentType<FormPageLayoutProps>;
}

/**
 * Tells a form page (BasicFormPage, DefaultFormPage, EditOnlyFormPage) about the form pages in
 * its body: a form page sets it for its body, and a form page in that body calls it with true
 * when it mounts and with false when it unmounts. The outer page hides its footer and its busy
 * overlay while at least one is mounted. null outside a form page. Provide it yourself, with a
 * function that counts these calls, to give another layout the same behavior. A FullFormDialog
 * provides null to its content: a form page in a dialog, pushed or rendered in a page's body, is
 * not nested in that page and leaves its footer as it is.
 */
export const BasicFormPageNestingContext = createContext<
	((active: boolean) => void) | null
>(null);

const BasicFormPage = <RendererPropsT, CustomPropsT>(
	inProps: BasicFormPageProps<RendererPropsT, CustomPropsT>,
) => {
	const props = useCCThemeProps({ props: inProps, name: "CcBasicFormPage" });
	const {
		submit,
		// eslint-disable-next-line @typescript-eslint/no-unused-vars
		safeSubmit: unusedSafeSubmit, // replaced by handleSafeSubmit below, must not reach the renderer
		dirty,
		stagedDirty,
		disableRouting,
		postSubmitHandler,
		isSubmitting,
		children: FormButtons,
		form,
		childrenProps,
		customProps,
		formPageLayoutComponent,
		...otherProps
	} = props;
	const { t } = useCCTranslations();
	const { readOnly, readOnlyReasons } = useFormContextLite<ModelUnknown>();
	const [childActiveCount, setChildActiveCount] = useState(0);
	const childActive = childActiveCount > 0;
	const setChildActive = useCallback((active: boolean) => {
		setChildActiveCount((c) => c + (active ? 1 : -1));
	}, []);
	const hideParent = useContext(BasicFormPageNestingContext);
	useEffect(() => {
		if (!hideParent) return;
		hideParent(true);
		return () => hideParent(false);
	}, [hideParent]);
	const [pushDialog] = useDialogContext();
	const routeCtx = useContext(RouteContext);
	if (!disableRouting && !routeCtx) throw new Error("no route match");
	// the leave guard belongs to the Form, which keeps the changes also while this page is
	// not mounted (a page in a routed tab panel when another tab is open): this page only
	// switches it on, for the rest of the Form's life
	const pageGuard = useContext(FormPageGuardContext);
	useEffect(() => {
		pageGuard?.enable();
	}, [pageGuard]);

	// the customProps the page got from the Form have the confirming goBack already (the Form
	// hands them on that way), so the footer gets them as the page passes them
	const footerCustomProps = customProps as EnhancedCustomProps<CustomPropsT>;

	const handleSubmit = useCallback(async () => {
		await submit();
		if (postSubmitHandler) {
			try {
				await postSubmitHandler();
			} catch (e) {
				captureError(e, { source: "BasicFormPage.postSubmitHandler" });
				await showErrorDialog(pushDialog, e);
			}
		}
	}, [submit, postSubmitHandler, pushDialog]);

	// note: a postSubmitHandler which throws doesn't make this return false, the record was saved
	// either way and the failure is shown to the user by handleSubmit itself
	const handleSafeSubmit = useCallback(async (): Promise<boolean> => {
		try {
			await handleSubmit();
			return true;
		} catch {
			// ignore, shown to user via ErrorComponent and reported via captureError in submitForm
			return false;
		}
	}, [handleSubmit]);

	const UsedFormPageLayout = formPageLayoutComponent ?? FormPageLayout;

	return (
		<BasicFormPageNestingContext.Provider value={setChildActive}>
			<UsedFormPageLayout
				body={form}
				footer={
					childActive ? null : (
						<FormButtons
							{...childrenProps}
							{...otherProps}
							showBackButtonOnly={
								otherProps.showBackButtonOnly ||
								(readOnly && !Object.values(readOnlyReasons).find((e) => !!e))
							}
							readOnly={readOnly}
							readOnlyReasons={readOnlyReasons}
							isSubmitting={isSubmitting}
							dirty={dirty}
							stagedDirty={stagedDirty}
							disableRouting={disableRouting}
							submit={handleSubmit}
							safeSubmit={handleSafeSubmit}
							customProps={footerCustomProps}
						/>
					)
				}
				other={
					childActive ? undefined : (
						<FormLoaderOverlay
							visible={isSubmitting}
							message={t("backend-components.form.read-only.submitting")}
						/>
					)
				}
			/>
		</BasicFormPageNestingContext.Provider>
	);
};

export default React.memo(BasicFormPage) as typeof BasicFormPage;
