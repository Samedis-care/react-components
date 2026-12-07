import React, {
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
} from "react";
import { Action, Transition } from "history";
import { FormDirtyEvent, FormEventTarget } from "./FormEvents";
import { FormDialogDispatchContext } from "./FormDialog";
import type { EnhancedGoBackType } from "./BasicFormPage";
import type { CrudFormProps } from "../CRUD";
import { UnsafeToLeaveDispatch } from "../../framework/UnsafeToLeave";
import { captureError } from "../../framework/ErrorReporting";
import {
	NavigationGuard,
	NavigationGuardContext,
	NavigationGuardEntry,
} from "../../framework/NavigationGuard";
import {
	leadsToAnotherPath,
	PushedDialogHistoryContext,
	useDialogContext,
} from "../../framework/DialogContextProvider";
import { FrameworkHistory } from "../../framework/History";
import {
	showConfirmDialogBool,
	showErrorDialog,
} from "../../non-standalone/Dialog/Utils";
import { RouteContext } from "../../standalone/Routes/Route";
import matchPath, { decodeSegment } from "../../standalone/Routes/matchPath";
import useCCTranslations from "../../utils/useCCTranslations";

/**
 * The leave guard of a Form, which its form pages switch on
 * @see useFormPageGuard
 */
export interface FormPageGuard {
	/**
	 * Guards the form's unsaved changes from now on, until the Form unmounts. A form page
	 * calls it when it mounts; calling it again does nothing.
	 */
	enable: () => void;
	/**
	 * Leaves the form through go the way a form page's Back does (the Form's goBack, see
	 * EnhancedGoBackType): while the guard is on (enable) and the form holds unsaved changes
	 * (dirty or, in flow mode, stagedDirty) as the form engine sees them at the call, asks
	 * "Leave form page?" first, and runs go only after Yes. The changes are current before
	 * React re-renders (a save that has just resolved), and also for a change a control made
	 * in its mount effect. A form that is read-only for a reason other than a save is left
	 * without asking, as it takes no guard. A navigation go starts passes without asking about
	 * this form's changes again, and so does a close of the FullFormDialog the form is in
	 * (FormDialogDispatch.close); either still asks about the changes of other dirty forms it
	 * leaves. A confirmLeave of this form that go calls, such as the view switch of a
	 * disableRouting CRUD that its goBack starts, runs its own go at once, without asking
	 * again. When go does not leave the form, the form stays guarded. Only the user's No
	 * (Escape, a backdrop click) cancels: an error thrown by go or by the question is reported
	 * (captureError, source "BasicFormPage.goBack") and shown in an error dialog.
	 * @param go Leaves the form, e.g. the goBack of the customProps passed to the Form; a
	 *           navigation or a close of the dialog it starts counts as confirmed only while
	 *           it runs, so it starts them synchronously
	 * @param force Skip the question? (default false)
	 * @returns Resolves once go ran, the user chose to stay, or the error dialog was closed;
	 *          never rejects
	 */
	confirmLeave: (go: () => void, force?: boolean) => Promise<void>;
}

/**
 * The leave guard of the Form a form page is rendered in; null outside of a Form's page
 */
export const FormPageGuardContext = React.createContext<FormPageGuard | null>(
	null,
);

export interface UseFormPageGuardParams {
	/**
	 * Is the form read-only for a reason other than a save? Then it takes no guard.
	 */
	readOnlyBesidesSaving: boolean;
	/**
	 * Does the Form hold unsaved changes (its rendered dirty || stagedDirty)? Read once as
	 * the start value; the "dirty" event keeps the guard current from then on
	 */
	unsaved: boolean;
	/**
	 * The Form's addEventListener
	 */
	addEventListener: FormEventTarget["addEventListener"];
	/**
	 * The Form's removeEventListener
	 */
	removeEventListener: FormEventTarget["removeEventListener"];
}

/**
 * The history state of a navigation that moves a form page to another url rather than
 * leaving it: CRUD's REPLACE from the create form to the record it has just saved
 * (<url>/new → <url>/<id>), which keeps the Form and everything on it. The leave guard lets
 * it pass, whatever the form's dirty state, and keeps guarding the page at its new url.
 */
export const FORM_PAGE_MOVE_STATE = Object.freeze({
	formPageMove: true,
});

/**
 * Do two urls of a Route name the same location, whatever their percent-encoding? A browser
 * history keeps its location encoded (/%C3%BCber/a%20b), while the target of a navigation is
 * the path as the app wrote it (/über/a b). Compared segment by segment, each decoded as
 * matchPath decodes it, so an encoded slash stays inside its segment (a%2Fb is not a/b).
 * @param a A Route's url, as matchPath gives it (no empty segments)
 * @param b Another url of the same Route
 * @returns true if both have the same segments once decoded
 */
const isSameUrl = (a: string, b: string): boolean => {
	const aSegments = a.split("/");
	const bSegments = b.split("/");
	return (
		aSegments.length === bSegments.length &&
		aSegments.every(
			(segment, index) =>
				decodeSegment(segment) === decodeSegment(bSegments[index]),
		)
	);
};

/**
 * Does a navigation to pathname stay inside the form page (routed tab panels, a routed
 * stepper)? It does when the Form's nearest Route is still rendered at pathname, so the
 * Form stays mounted, with the same url: the url itself or a path below it
 * (/rec/1 → /rec/1/more), not one that only starts with the same characters (/rec/10,
 * /rec/1-archive). The url is the same whatever its percent-encoding: under a browser history
 * at /%C3%BCber/1, a navigation to /über/1/more stays inside the page.
 * A Route "/" renders only at "/", so every other path leaves the page. A Route "/*", such
 * as the default panel of routed tabs (tab("", …)), renders at every path below its parent,
 * except where the Routes it is an entry of renders a more specific entry: opening another
 * tab unmounts a Form in the default panel, so that leaves the page.
 * The nearest Route of a disableRouting Form is the one of the page around it, as the Form
 * has no url of its own; it stays mounted all the same while that Route is rendered, e.g.
 * on a navigation to a path below it that no entry takes (routed tabs in its form page keep
 * their tab in state and do not navigate). A Form outside of every Route has none, so
 * every navigation leaves it. The leave guard of a Form in a pushed dialog does not use this:
 * the dialog decides (see useFormPageGuard).
 * @param routePath The full path of the Form's nearest Route (RouteContext path)
 * @param routeUrl The url the Route currently matches (RouteContext url)
 * @param routeRendersAt Is the Route rendered at a pathname (RouteContext rendersAt)
 * @param pathname The navigation's target
 */
const isInsideFormPage = (
	routePath: string,
	routeUrl: string,
	routeRendersAt: (pathname: string) => boolean,
	pathname: string,
): boolean => {
	if (!routeRendersAt(pathname)) return false;
	const match = matchPath({ path: routePath }, pathname);
	return !!match && isSameUrl(match.url, routeUrl);
};

/**
 * The leave guard of a Form's unsaved changes: while the form is dirty or, in flow mode,
 * holds staged changes (FormContextData.stagedDirty), a navigation asks
 * "Leave form page?" (a navigation that keeps the form's Route rendered at the same url
 * passes, also for a disableRouting Form, and so does a move of the page marked with
 * FORM_PAGE_MOVE_STATE; in a dialog shown with pushDialog, exactly the navigations that close
 * the dialog ask, those to another path, see DialogContextProvider),
 * closing the browser tab asks (UnsafeToLeave), and so does closing the FullFormDialog the
 * Form is in, and the Form's goBack (FormPageGuard.confirmLeave, useConfirmingCustomProps). A
 * form that is read-only for a reason other than a save takes no guard.
 *
 * The Form holds it, because the changes are the Form's: once a form page has switched it on
 * (FormPageGuard.enable), it lasts until the Form unmounts, also while no form page is
 * mounted (a form page in a routed tab panel when another tab is open).
 *
 * The guards of all Forms in a Framework, those in pushed dialogs included, block the history
 * together (the Framework's NavigationGuard): a navigation that leaves several dirty forms asks
 * once, and after "Yes" the forms it did not leave stay guarded. A Form outside of a Framework
 * blocks the history on its own.
 * @param params The Form's state
 * @returns The guard, which the Form provides to its pages through FormPageGuardContext
 */
const useFormPageGuard = (params: UseFormPageGuardParams): FormPageGuard => {
	const {
		readOnlyBesidesSaving,
		unsaved,
		addEventListener,
		removeEventListener,
	} = params;
	const { t } = useCCTranslations();
	const [pushDialog] = useDialogContext();
	const formDialog = useContext(FormDialogDispatchContext);
	const frameworkNavigationGuard = useContext(NavigationGuardContext);
	const navigationGuard = useMemo(
		() => frameworkNavigationGuard ?? new NavigationGuard(),
		[frameworkNavigationGuard],
	);
	// set in a dialog shown with pushDialog: a navigation of this history to another path closes
	// the dialog
	const dialogHistory = useContext(PushedDialogHistoryContext);
	const routeCtx = useContext(RouteContext);
	const routeUrl = routeCtx ? routeCtx.url : null;
	const routePath = routeCtx ? routeCtx.path : null;
	const routeRendersAt = routeCtx ? routeCtx.rendersAt : null;
	// the rendered dirty state is one render behind the form engine, which breaks "submit,
	// then navigate away": the record is saved, but the guards below still see a dirty form.
	// The dirty event fires as soon as the form engine sees the change, so this ref is
	// current even while a re-render is still pending. The Form subscribes when it mounts,
	// before it renders its pages (its loader comes first), so the ref also has what a page's
	// controls announce in their mount effects, which run before the page's own effects could
	// subscribe (FormPageGuard.isUnsaved).
	const dirtyRef = useRef(unsaved);
	useEffect(() => {
		const handleDirtyChange = (event: FormDirtyEvent) => {
			dirtyRef.current = event.dirty || event.stagedDirty;
		};
		addEventListener("dirty", handleDirtyChange);
		return () => removeEventListener("dirty", handleDirtyChange);
	}, [addEventListener, removeEventListener]);
	// switched on by the first form page, for the rest of the Form's life
	const enabled = useRef(false);
	// applies or releases the guards; null while the form takes none
	const applyGuardsRef = useRef<((isDirty: boolean) => void) | null>(null);
	// how many runs of leave are in progress: the user has confirmed leaving the form then,
	// so the form lets the FullFormDialog it is in close without asking about it, and a
	// confirmLeave called meanwhile does not ask again
	const leaving = useRef(0);
	// holds the FullFormDialog from closing without asking while the form is guarded, and
	// lets it go while leave runs; null while the form takes no guard
	const holdDialogRef = useRef<(() => void) | null>(null);
	// what confirmLeave reads when it is called: the state of the latest render
	const latest = useRef({ readOnlyBesidesSaving, pushDialog, t });
	latest.current = { readOnlyBesidesSaving, pushDialog, t };
	// the form's entry in the navigation guard; null while the form takes no guard
	const entryRef = useRef<NavigationGuardEntry | null>(null);

	useEffect(() => {
		// if the form is read-only, don't annoy the user
		if (readOnlyBesidesSaving) return;
		// does a navigation leave the form's unsaved changes behind?
		const leaves = (transition: Transition): boolean => {
			// the form may have gone clean since the guards were applied (a submit resolves
			// before React re-renders), so never ask about changes which no longer exist
			if (!dirtyRef.current) return false;
			// the form page moves to another url and stays (CRUD's move to the saved record):
			// nothing is left, even if a control's own dirty state lags behind the save. Only
			// the REPLACE counts: a later POP back to that history entry carries the state too.
			if (
				transition.action === Action.Replace &&
				transition.location.state === FORM_PAGE_MOVE_STATE
			) {
				return false;
			}
			// in a pushed dialog, whose provider follows the history the guard blocks: the dialog
			// closes on a navigation to another path, also one inside the page around it, and stays
			// on one that keeps the path (only the search or the hash change). Exactly the
			// navigations that close it leave the form, whatever Routes are around it.
			if (dialogHistory === FrameworkHistory) {
				return leadsToAnotherPath(
					dialogHistory.location.pathname,
					transition.location.pathname,
				);
			}
			// special handling: routing inside form page (e.g. routed tab panels, routed stepper)
			if (
				routePath != null &&
				routeUrl != null &&
				routeRendersAt != null &&
				isInsideFormPage(
					routePath,
					routeUrl,
					routeRendersAt,
					transition.location.pathname,
				)
			) {
				return false;
			}
			// otherwise the navigation leaves the form page
			return true;
		};
		// set while the navigation guard has the entry
		let removeEntry: (() => void) | null = null;
		const entry: NavigationGuardEntry = {
			leaves,
			ask: () =>
				showConfirmDialogBool(pushDialog, {
					title: t("backend-components.form.back-on-dirty.title"),
					message: t("backend-components.form.back-on-dirty.message"),
					textButtonYes: t("backend-components.form.back-on-dirty.yes"),
					textButtonNo: t("backend-components.form.back-on-dirty.no"),
				}),
			// a navigation the user confirmed has left the changes: the entry is added again by
			// the form's next change of dirty state
			onLeft: () => {
				removeEntry = null;
			},
		};
		entryRef.current = entry;
		// the guards are driven by the form engine's dirty event rather than by rendered
		// state, so that submitting and then leaving in one go isn't stopped by a dirty
		// flag which a pending re-render would have cleared. Idempotent in both directions.
		// set while closing the browser tab asks
		let releaseUnloadLock: (() => void) | null = null;
		// does the form hold the FullFormDialog it is in from closing without asking?
		let dialogHeld = false;
		// holds the dialog while the form is guarded, except while leave runs
		const holdDialog = () => {
			if (!formDialog) return;
			const hold = releaseUnloadLock !== null && leaving.current === 0;
			if (hold === dialogHeld) return;
			dialogHeld = hold;
			if (hold) formDialog.blockClosing();
			else formDialog.unblockClosing();
		};
		const applyGuards = (isDirty: boolean) => {
			if (isDirty) {
				if (!removeEntry) removeEntry = navigationGuard.add(entry);
				if (!releaseUnloadLock)
					releaseUnloadLock = UnsafeToLeaveDispatch.lock("form-dirty");
			} else {
				if (removeEntry) {
					removeEntry();
					removeEntry = null;
				}
				if (releaseUnloadLock) {
					releaseUnloadLock();
					releaseUnloadLock = null;
				}
			}
			holdDialog();
		};
		const handleDirtyChange = (event: FormDirtyEvent) => {
			if (enabled.current) applyGuards(event.dirty || event.stagedDirty);
		};
		applyGuardsRef.current = applyGuards;
		holdDialogRef.current = holdDialog;
		if (enabled.current) applyGuards(dirtyRef.current);
		addEventListener("dirty", handleDirtyChange);
		return () => {
			removeEventListener("dirty", handleDirtyChange);
			applyGuardsRef.current = null;
			holdDialogRef.current = null;
			if (entryRef.current === entry) entryRef.current = null;
			applyGuards(false);
		};
	}, [
		readOnlyBesidesSaving,
		t,
		formDialog,
		dialogHistory,
		routePath,
		routeUrl,
		routeRendersAt,
		pushDialog,
		addEventListener,
		removeEventListener,
		navigationGuard,
	]);

	const enable = useCallback(() => {
		if (enabled.current) return;
		enabled.current = true;
		// a page mounts before the Form's effects run when both mount together; the effect
		// above applies the guards then
		applyGuardsRef.current?.(dirtyRef.current);
	}, []);

	// runs go, which leaves the form after the user has confirmed it: a navigation go starts
	// passes without asking about this form again, and so does a close of its FullFormDialog
	const leave = useCallback(
		(go: () => void) => {
			leaving.current += 1;
			holdDialogRef.current?.();
			try {
				navigationGuard.leave(entryRef.current, go);
			} finally {
				leaving.current -= 1;
				holdDialogRef.current?.();
			}
		},
		[navigationGuard],
	);

	const confirmLeave = useCallback(
		async (go: () => void, force?: boolean) => {
			const state = latest.current;
			try {
				if (
					enabled.current &&
					dirtyRef.current &&
					!state.readOnlyBesidesSaving &&
					!force &&
					// not while go of a confirmed leave runs: the user has confirmed leaving
					leaving.current === 0
				) {
					// the question is closed once this resumes, so a goBack which closes the top
					// dialog (popDialog) closes the form's dialog
					const leaveForm = await showConfirmDialogBool(state.pushDialog, {
						title: state.t("backend-components.form.back-on-dirty.title"),
						message: state.t("backend-components.form.back-on-dirty.message"),
						textButtonYes: state.t("backend-components.form.back-on-dirty.yes"),
						textButtonNo: state.t("backend-components.form.back-on-dirty.no"),
					});
					// the user stays on the form page
					if (!leaveForm) return;
				}
				leave(go);
			} catch (e) {
				// only the user's "No" cancels: an error of go (or of the question) is
				// reported, and shown, so that going back never fails without a word
				captureError(e, { source: "BasicFormPage.goBack" });
				await showErrorDialog(latest.current.pushDialog, e);
			}
		},
		[leave],
	);

	return useMemo(
		(): FormPageGuard => ({ enable, confirmLeave }),
		[enable, confirmLeave],
	);
};

/**
 * Do the customProps have a goBack function to replace?
 */
const hasGoBack = (
	customProps: unknown,
): customProps is Pick<CrudFormProps, "goBack"> =>
	typeof customProps === "object" &&
	customProps !== null &&
	typeof (customProps as Partial<CrudFormProps>).goBack === "function";

/**
 * The customProps with their goBack replaced, or themselves when they have no goBack function
 * @param customProps The customProps passed to the Form
 * @param goBack The goBack replacing theirs
 * @returns A copy with the prototype and the own properties of customProps and the given
 *          goBack, or customProps themselves
 */
const replaceGoBack = <CustomPropsT>(
	customProps: CustomPropsT,
	goBack: EnhancedGoBackType["goBack"],
): CustomPropsT => {
	if (!hasGoBack(customProps)) return customProps;
	return Object.create(Object.getPrototypeOf(customProps) as object | null, {
		...Object.getOwnPropertyDescriptors(customProps),
		goBack: {
			value: goBack,
			writable: true,
			enumerable: true,
			configurable: true,
		},
	}) as CustomPropsT;
};

/**
 * The customProps as a Form hands them on (EnhancedCustomProps): to its page component, in
 * its form contexts (useFormContext, useFormContextLite) and so to the footer of
 * BasicFormPage. A goBack function in them is replaced by the one that asks "Leave form
 * page?" first (FormPageGuard.confirmLeave, EnhancedGoBackType), wherever it is called from.
 * @param customProps The customProps passed to the Form
 * @param guard The Form's leave guard
 * @returns The customProps themselves when they have no goBack function. Else a copy with
 *          their prototype (a class instance's methods stay) and their own properties,
 *          getters as getters, whose goBack is the confirming one. The copy is made again
 *          when the customProps change; its goBack stays the same function for the life of
 *          the Form and, when called, calls the goBack of the latest customProps, as their
 *          method (a goBack method keeps its this).
 */
export const useConfirmingCustomProps = <CustomPropsT>(
	customProps: CustomPropsT,
	guard: FormPageGuard,
): CustomPropsT => {
	// the goBack reads the customProps of the latest render when it is called
	const latestCustomProps = useRef(customProps);
	latestCustomProps.current = customProps;
	const goBack = useCallback(
		(forceRefresh?: boolean, forceNavigate?: boolean) =>
			guard.confirmLeave(() => {
				const current = latestCustomProps.current;
				if (hasGoBack(current)) current.goBack(forceRefresh);
			}, forceNavigate),
		[guard],
	);
	return useMemo(
		() => replaceGoBack(customProps, goBack),
		[customProps, goBack],
	);
};

export default useFormPageGuard;
