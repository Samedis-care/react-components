import React from "react";
import { FormEventTarget } from "./FormEvents";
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
export declare const FormPageGuardContext: React.Context<FormPageGuard | null>;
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
export declare const FORM_PAGE_MOVE_STATE: Readonly<{
    formPageMove: true;
}>;
/**
 * The leave guard of a Form's unsaved changes: while the form is dirty or, in flow mode,
 * holds staged changes (FormContextData.stagedDirty), a navigation asks
 * "Leave form page?" (a navigation that keeps the form's Route rendered at the same url
 * passes, also for a disableRouting Form, and so does a move of the page marked with
 * FORM_PAGE_MOVE_STATE),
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
declare const useFormPageGuard: (params: UseFormPageGuardParams) => FormPageGuard;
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
export declare const useConfirmingCustomProps: <CustomPropsT>(customProps: CustomPropsT, guard: FormPageGuard) => CustomPropsT;
export default useFormPageGuard;
