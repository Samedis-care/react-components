import React, {
	CSSProperties,
	Dispatch,
	FormEvent,
	SetStateAction,
	useCallback,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	ModelFieldNames,
	ModelFieldValues,
	ModelGetResponseRelations,
	ModelRecord,
	ModelRecordPartial,
	ModelUnknown,
	useModelDelete,
	useModelGet,
	useModelMutation,
} from "../../backend-integration/Model/Model";
import Loader from "../../standalone/Loader";
import {
	dotInObject,
	dotSet,
	dotsToObject,
	dotToObject,
	getValueByDot,
} from "../../utils/dotUtils";
import deepAssign from "../../utils/deepAssign";
import deepClone from "../../utils/deepClone";
import withoutUndefined from "../../utils/internal/withoutUndefined";
import isObjectEmpty from "../../utils/isObjectEmpty";
import { Grid, styled, Typography } from "@mui/material";
import { getVisibility } from "../../backend-integration/Model/Visibility";
import { showConfirmDialogBool } from "../../non-standalone";
import useCCTranslations from "../../utils/useCCTranslations";
import { useDialogContext } from "../../framework";
import deepSort from "../../utils/deepSort";
import useDevKeybinds from "../../utils/useDevKeybinds";
import useRefState from "../../utils/useRefState";
import uniqueArray from "../../utils/uniqueArray";
import { hashKey, QueryObserverBaseResult } from "@tanstack/react-query";
import ValidationError from "./ValidationError";
import TypedEventTarget from "../../utils/TypedEventTarget";
import { FormDirtyEvent, FormEvents, FormEventTarget } from "./FormEvents";
import { DirtyStateContext, NO_DIRTY_STATE } from "./DirtyStateContext";
import useFormPageGuard, {
	FormPageGuardContext,
	useConfirmingCustomProps,
} from "./FormPageGuard";
import deepEqual from "../../utils/deepEqual";
import toComparisonJson from "../../utils/toComparisonJson";
import { captureError } from "../../framework/ErrorReporting";
import UnroutedScope from "../../standalone/Routes/UnroutedScope";

/**
 * The messages of a validation by field name, `{ [field]: message }`, as every validate
 * function returns them: validateForm, a custom validation or warning handler, the model's
 * validate, the validate of CrudImport and useCrudSelect. Empty when nothing failed.
 * @remarks It is not an error. To throw it, or to show it with showErrorDialog, wrap it in a
 *          ValidationError: `throw new ValidationError("error", result)`. showErrorDialog
 *          lists the messages of a ValidationError only; a plain object gets the generic
 *          error dialog without details.
 */
export type ValidationResult = Record<string, string>;
/**
 * Pre submit handler for additional validations
 * Throw to cancel submit and display error.
 * Thrown error may be a ValidationError or a normal Error (other error)
 */
export type CustomValidationHandler = () =>
	Promise<ValidationResult> | ValidationResult;
/**
 * Pre submit handler to perform final changes (bypassing validation)
 */
export type PreSubmitHandler = (
	id: string | null,
	submitOptions: FormSubmitOptions,
) => Promise<void> | void;
/**
 * Post submit handler to submit additional data for the submitted record
 */
export type PostSubmitHandler = (
	id: string,
	submitOptions: FormSubmitOptions,
) => Promise<void> | void;

export enum OnlySubmitMountedBehaviour {
	/**
	 * Omit the unmounted values from backend POST/PUT requests entirely
	 */
	OMIT = "omit",
	/**
	 * Replace the unmounted values with their default values on POST/PUT requests
	 */
	DEFAULT = "default",
	/**
	 * Replace the unmounted values with null on POST/PUT requests
	 */
	NULL = "null",
}

export interface PreSubmitParams<M extends ModelUnknown> {
	/**
	 * The remote data
	 */
	readonly serverData: ModelRecord<M>;
	/**
	 * The local data
	 */
	readonly formData: ModelRecord<M>;
	/**
	 * submit options
	 */
	readonly submitOptions: FormSubmitOptions;
	// select form props follow, @see docs in interface FormProps
	readonly deleteOnSubmit: boolean;
	// select helpers follow, @see docs in interface FormContextData
	readonly setFieldValue: FormContextData<M>["setFieldValue"];
}

export interface ErrorComponentProps {
	/**
	 * The last error that happened
	 */
	error: Error | ValidationError;
	/**
	 * The id for the element that shows the error
	 * @remarks Set by a control whose field references the error (`aria-describedby`)
	 *          while it is shown. A component that shows the error elsewhere, like
	 *          DefaultErrorComponent in a dialog, has no such element and ignores it.
	 */
	id?: string;
}

export type FormSubmitOptions = Partial<{
	ignoreWarnings: boolean;
	/**
	 * submit to server instead of staged values (only when using flowEngine mode)
	 */
	submitToServer: boolean;
	/**
	 * submits form to server even if not dirty
	 */
	ignoreDirtyCheck: boolean;
}>;

export interface PageProps<M extends ModelUnknown, CustomPropsT> {
	/**
	 * Indicates if the form is currently being submitted.
	 * All submit buttons should be disabled if "isSubmitting" is true.
	 */
	isSubmitting: boolean;
	/**
	 * Is the form dirty?
	 * @see FormContextData.dirty
	 */
	dirty: boolean;
	/**
	 * Flow mode: do values that stages staged and the flow has not saved yet differ from the
	 * server record?
	 * @see FormContextData.stagedDirty
	 */
	stagedDirty: boolean;
	/**
	 * Has the form disableRouting flag?
	 * @see FormProps disableRouting
	 */
	disableRouting: boolean;
	/**
	 * The values of the form, can be used for conditional rendering.
	 * Only present if renderConditionally is set to true in FormProps
	 */
	values?: ModelRecord<M>;
	/**
	 * Function to trigger form submit
	 * @returns true once the form submitted, false when it submitted nothing
	 * @see FormContextData.submit
	 */
	submit: (
		params?: FormSubmitOptions | React.SyntheticEvent,
	) => Promise<boolean>;
	/**
	 * Function to trigger form submit, swallowing any error
	 * @returns false if submitting failed, true otherwise
	 * @see FormContextData.safeSubmit
	 */
	safeSubmit: (
		params?: FormSubmitOptions | React.SyntheticEvent,
	) => Promise<boolean>;
	/**
	 * Function to trigger form reset
	 */
	reset: () => void;
	/**
	 * The current record id OR null if create new
	 */
	id: string | null;
	/**
	 * Custom props supplied by the parent for the children: FormProps.customProps, with a
	 * goBack function in them replaced by the one that asks "Leave form page?" first
	 * (EnhancedGoBackType)
	 */
	customProps: CustomPropsT;
}

export interface FormProps<M extends ModelUnknown, CustomPropsT> {
	/**
	 * The data model this form follows
	 * @remarks Another model (another model id or other cache keys) starts the form over, like
	 *          another id. A model object created again for the same model id and cache keys
	 *          does not.
	 */
	model: M;
	/**
	 * The current data entry id
	 * @remarks null for a new record. Another id starts the form over, as when it mounts: the
	 *          page is mounted again, and the values, touched state, errors, warnings and custom
	 *          state come from the new record. The validation and submit handlers the previous
	 *          page registered are dropped, also those of a control it no longer showed, so
	 *          nothing queued for the previous record is saved with the new one. A change from
	 *          null to the id of the record the form has just created keeps the form as it is.
	 */
	id: string | null;
	/**
	 * Values a new record starts with, over the model's defaults (e.g. a record created from a
	 * template or a copy, or a link to the record it is created for)
	 * @remarks A model data record: field values as the form's values hold them, a field in dot
	 *          notation (`address.city`) in a nested object. As in JSON, a key set to undefined
	 *          is no value: at the top level or nested, it is no preset, so the field starts at
	 *          the model's default and is no change. `{ tenant_id: tenantId ?? undefined }`
	 *          presets tenant_id only when there is a tenant id. To empty a field whose default
	 *          is something else, set its empty value (e.g. null or "").
	 * @remarks Only applied if ID is null
	 * @remarks Read when the record loads, later changes are ignored
	 * @remarks The fields it sets are changes to the new record: the form's dirty baseline
	 *          (initialValues) is the model's default record, so a field set to another value
	 *          than its default makes the form dirty from the start. Its Save is enabled, the
	 *          leave guard asks, FormAutoSave saves it, the fields are marked with
	 *          showDirtyState, and a nested form makes its parent dirty. A field set to its
	 *          default, or changed back to it, is not a change. Values that should not count
	 *          as a change belong in the model's defaults (a field's getDefaultValue).
	 */
	initialRecord?: ModelRecordPartial<M>;
	/**
	 * The error component that is used to display errors
	 */
	errorComponent: React.ComponentType<ErrorComponentProps>;
	/**
	 * The form contents
	 */
	children: React.ComponentType<PageProps<M, CustomPropsT>>;
	/**
	 * Rerender page props if values changes
	 */
	renderConditionally?: boolean;
	/**
	 * Pre-submit callback to cancel submission
	 * @param params The params provided
	 * @return should cancel? false for continue, true for cancel
	 */
	preSubmit?: (params: PreSubmitParams<M>) => Promise<boolean> | boolean;
	/**
	 * Called upon successful submit
	 * Contains data from server response
	 * @param dataFromServer The data from the server response (model data)
	 * @param submittedData The data submitted by the form
	 * @param previousData The data previously provided by the server
	 */
	onSubmit?: (
		dataFromServer: ModelRecord<M>,
		submittedData: ModelRecord<M>,
		previousData: ModelRecord<M>,
	) => Promise<void> | void;
	/**
	 * The submit stops keeping the form busy when `onSubmit` is called: unless
	 * something else keeps it busy (`addBusyReason`), the fields and buttons are no
	 * longer read-only and the busy overlay is hidden while `onSubmit` runs. A dialog
	 * opened from `onSubmit` can be used without it, as the busy overlay stays below
	 * dialogs. A boolean, or a function that decides per submit and gets the same
	 * arguments as `onSubmit`.
	 * @default false (the form stays busy until `onSubmit` has finished)
	 */
	onSubmitUserInteractive?:
		| boolean
		| ((
				dataFromServer: ModelRecord<M>,
				submittedData: ModelRecord<M>,
				previousData: ModelRecord<M>,
		  ) => boolean);
	/**
	 * Delete the record on submit rather than save it?
	 */
	deleteOnSubmit?: boolean;
	/**
	 * Delete on submit finish callback
	 * @param id The ID of the record which deleteOnSubmit was performed for.
	 *           May be null or empty string, in which case no delete was performed as the record does not even exist
	 */
	onDeleted?: (id: string | null) => void;
	/**
	 * Custom props supplied by the parent for the children
	 * @remarks A goBack function in them (CrudFormProps.goBack) leaves the form. The Form hands
	 *          the customProps on (PageProps, useFormContext, useFormContextLite, the footer of
	 *          a form page) with a goBack that asks "Leave form page?" first while a form page
	 *          guards the form and it holds unsaved changes, wherever it is called from (see
	 *          EnhancedGoBackType); called with forceNavigate it does not ask.
	 */
	customProps: CustomPropsT;
	/**
	 * Only submit mounted fields
	 * @remarks Exempt fields using alwaysSubmitFields
	 * @remarks The controls built on useLazyCrudConnector follow it too: the queued writes of
	 *          one that is not mounted are neither saved nor counted as dirty until it mounts
	 *          again. In flow mode, the queue a submit staged before the control unmounted (a
	 *          stage that was left) is saved like the staged values, see useLazyCrudConnector.
	 *          What counts for such a control is the value when it unmounts: while it is
	 *          mounted its queue keeps the Form dirty and is saved, also when this changes.
	 * @remarks Ignored in flow mode (flowEngine): there it is on unless the shown stage's
	 *          config (useFormFlowEngineStageConfig) turns it off. See flowEngine.
	 * @default false
	 */
	onlySubmitMounted?: boolean;
	/**
	 * Behaviour for "only submit mounted"
	 * @default OnlySubmitMountedBehaviour.OMIT
	 */
	onlySubmitMountedBehaviour?: OnlySubmitMountedBehaviour;
	/**
	 * Fields to always be included during submit, regardless of onlySubmitMounted
	 * @remarks They count as mounted for onlySubmitMounted (the dirty state too) and for
	 *          onlyValidateMounted.
	 * @remarks In flow mode (flowEngine) a stage change also stages them. A value that is set
	 *          from code (setFieldValue, a default, a dialog) for a field the shown stage does
	 *          not render is reset by the stage change unless its field is listed here or in
	 *          the stage config's alwaysSubmitFields. See flowEngine.
	 */
	alwaysSubmitFields?: ModelFieldNames<M>[];
	/**
	 * List of fields which will always trigger validation warning even if onlyWarnChanged is enabled
	 */
	alwaysWarnFields?: ModelFieldNames<M>[];
	/**
	 * Only validate mounted fields (and alwaysSubmitFields)
	 * @remarks Ignored in flow mode (flowEngine): a flow form always validates only the
	 *          fields the shown stage renders and alwaysSubmitFields.
	 * @default false
	 */
	onlyValidateMounted?: boolean;
	/**
	 * Only perform warning validations for mounted fields
	 */
	onlyWarnMounted?: boolean;
	/**
	 * Only perform warning validations for changed fields
	 */
	onlyWarnChanged?: boolean;
	/**
	 * Is the form read-only?
	 * @deprecated use readOnlyReasons
	 */
	readOnly?: boolean;
	/**
	 * Optional read-only reason
	 * @deprecated use readOnlyReasons instead
	 */
	readOnlyReason?: string | null;
	/**
	 * Read only reasons.
	 * @type Record<unique-identifier, human-readable-reason-or-NULL>
	 */
	readOnlyReasons?: Record<string, string | null>;
	/**
	 * Disable Validations
	 */
	disableValidation?: boolean;
	/**
	 * Nested form name
	 * Enables nested form mode if set to non-empty string
	 * Form is submitted with main form submit. Does not support multiple layers of nesting
	 * @remarks While its values differ from its record the parent is dirty (a custom dirty
	 *          field named after it, see FormContextData.setCustomFieldDirty). A nested form
	 *          that unmounts keeps its edits in the parent and gets them back when it mounts
	 *          again; they keep the parent dirty and are saved by the parent's save, unless
	 *          the parent has onlySubmitMounted or this form has onlySubmitNestedIfMounted.
	 * @remarks The parent validates, warns about and saves this form once its record has
	 *          loaded. While the record loads, the parent does not save at all (see
	 *          FormContextData.nestedFormsLoading). When its load failed (deleted meanwhile,
	 *          no permission), the parent saves without it; only the edits an earlier mount
	 *          kept in the parent are saved then.
	 * @remarks In a flow form (the parent's flowEngine), a submit that only stages
	 *          (goToStage without submitToServer) stages the nested form's edits along with
	 *          the values of the shown stage and sends nothing. A nested form that unmounts
	 *          with staged edits, as it does when its stage is left, keeps them for the
	 *          flow's save: they count toward the parent's stagedDirty, and the next submit
	 *          to the server submits the nested form. One hidden within its stage, with
	 *          nothing staged since it mounted, follows the parent's onlySubmitMounted.
	 */
	nestedFormName?: string;
	/**
	 * Disables form submission
	 * @remarks The parent form neither validates nor submits this form then, and its
	 *          changes don't make the parent dirty
	 */
	disableNestedSubmit?: boolean;
	/**
	 * Submit nested form before parent instead of after
	 * @remarks only affects nested forms. Use when the child record must exist before the parent is saved.
	 * The `id` passed to `nestedFormPreSubmitHandler` will be the parent's pre-submit id (null on create).
	 * In a flow form a submit that only stages does not submit the nested form, the flow's
	 * save does (see nestedFormName).
	 * @default false
	 */
	nestedSubmitBeforeParent?: boolean;
	/**
	 * Only submit nested form if it is currently mounted
	 * @remarks only affects nested forms
	 * @remarks Ignored when this form has flowEngine itself: it is off then.
	 * @default false
	 */
	onlySubmitNestedIfMounted?: boolean;
	/**
	 * Submit preparation handler
	 * Called after parent form submit, before this form submit
	 * @param id The ID of the parent form (after submit). Null if nestedSubmitBeforeParent is set and the parent is being created (pre-submit id is null).
	 * @param model The model currently in use (can be used to modify connector endpoints)
	 * @param getFieldValue getFieldValue of this form
	 * @param setFieldValueLite setFieldValueLite of this form
	 */
	nestedFormPreSubmitHandler?: (
		id: string | null,
		model: M,
		getFieldValue: FormContextData<M>["getFieldValue"],
		setFieldValueLite: FormContextData<M>["setFieldValueLite"],
	) => Promise<void> | void;
	/**
	 * CSS class for form styles
	 */
	formClass?: string;
	/**
	 * Disable routing for form
	 * @remarks This is used to prevent errors when using forms in dialogs which don't support routing.
	 *          The URL belongs to the page around the Form: `RoutedTabs` in it keep their open
	 *          tab in state instead of the URL (see `RoutedTabs`), so a tab switch leaves the
	 *          page's URL as it is, and the next Form, e.g. a CRUD's next record, starts on
	 *          the default tab.
	 *          It does not change what the leave guard of a dirty form asks: a navigation that
	 *          keeps the nearest Route around the Form rendered at the same url passes without
	 *          "Leave form page?" (e.g. to a path below it that no entry takes), as the Form
	 *          stays mounted. In a dialog shown with `pushDialog` the dialog decides instead:
	 *          the guard asks before exactly the navigations that close the dialog (see
	 *          `useFormPageGuard`).
	 */
	disableRouting?: boolean;
	/**
	 * List of fields to ignore when calculating form dirty state.
	 * Useful for frontend-only fields. Format: dot notation (e.g. object.sub-object.field OR field)
	 */
	dirtyIgnoreFields?: string[];
	/**
	 * Mark the modified fields, using the form's own per-field dirty state
	 * @remarks Off by default: no control shows the marker unless asked. Where the
	 *          application, not the form engine, decides what counts as modified, wrap the
	 *          fields in a `DirtyStateProvider` instead.
	 * @see DirtyStateContext
	 */
	showDirtyState?: boolean;
	/**
	 * Enable flow engine mode
	 * @remarks The form has two dirty flags then: `dirty` for the values of the shown stage,
	 *          `stagedDirty` for the values that stages staged and the flow has not saved yet.
	 *          See FormContextData.dirty and FormContextData.stagedDirty.
	 * @remarks Every submit stages first (goToStage makes one before it changes the stage): it
	 *          validates the fields the shown stage renders and alwaysSubmitFields (the Form's
	 *          and the stage config's), keeps the values of those fields and of hidden fields
	 *          (Visibility.hidden) as the staged record, and then resets every value of the
	 *          form to the staged record. So a value set from code (setFieldValue, a default, a
	 *          dialog) for a field the shown stage does not render is lost and never saved,
	 *          unless alwaysSubmitFields lists the field. A stage config
	 *          (useFormFlowEngineStageConfig) that turns onlySubmitMounted off stages every
	 *          value instead.
	 * @remarks A submit without submitToServer (goToStage(…, false)) only stages. With it
	 *          (goToStage(…, true), FlowEngineSaveButton) it then saves the staged record: an
	 *          existing record sends the fields stages changed, alwaysSubmitFields and hidden
	 *          fields (every field while the shown stage's config turns onlySubmitMounted off),
	 *          a new record is created with every field.
	 * @remarks The Form's onlySubmitMounted, onlyValidateMounted and onlySubmitNestedIfMounted
	 *          are ignored: onlySubmitMounted is on unless the shown stage's config turns it
	 *          off, onlyValidateMounted is on and onlySubmitNestedIfMounted is off.
	 */
	flowEngine?: boolean;
	/**
	 * Render form as div instead of form
	 */
	renderFormAsDiv?: boolean;
	/**
	 * Custom error renderer, defaults to Typography color=error
	 */
	errorRenderer?: React.ComponentType<FormErrorRendererProps<CustomPropsT>>;
}

export interface FormErrorRendererProps<CustomPropsT> {
	/**
	 * Custom props passed to Form in props, with a goBack function in them replaced by the
	 * one that asks "Leave form page?" first (EnhancedGoBackType)
	 */
	customProps: CustomPropsT;
	/**
	 * The error to render
	 */
	error: Error;
}

export const FormRenderAsDivContext = React.createContext(false);

/**
 * The key of FormContextData.readOnlyReasons under which a form is read-only while it
 * submits or is busy (FormContextData.submitting), with the text "The form is currently
 * being saved". Any other key means the form is read-only for another reason.
 */
export const FORM_SUBMITTING_READ_ONLY_REASON = "submit";

/**
 * The context of a form, typed by the form's model
 * @typeParam M The model of the form, ModelUnknown for code that works with any form
 * @typeParam CustomPropsT The custom props of the form
 */
export interface FormContextData<
	M extends ModelUnknown,
	CustomPropsT = unknown,
> {
	/**
	 * The ID of the currently opened record
	 */
	id: string | null;
	/**
	 * The data model of this form
	 */
	model: M;
	/**
	 * The error component of this form
	 */
	errorComponent: React.ComponentType<ErrorComponentProps>;
	/**
	 * Relations of the model
	 */
	relations: ModelGetResponseRelations<M>;
	/**
	 * Helper function to display errors
	 * @param error The error to display
	 */
	setError: (error: Error) => void;
	/**
	 * Marks the field as mounted
	 * @param field The field name
	 * @param mounted Is mounted?
	 */
	markFieldMounted: (field: string, mounted: boolean) => void;
	/**
	 * Sets the callback to perform hard validation (for custom fields)
	 * @param field custom field name (must not be in model)
	 * @remarks Stays registered until it is removed, also after the component that set it
	 *          unmounted. A Form given another record (id or model) drops it.
	 */
	setCustomValidationHandler: (
		field: string,
		handler: CustomValidationHandler,
	) => void;
	/**
	 * Removes the callback to perform hard validation (for custom fields)
	 * @param field custom field name (must not be in model)
	 */
	removeCustomValidationHandler: (field: string) => void;
	/**
	 * Sets the callback to perform soft validation (for custom fields)
	 * @param field custom field name (must not be in model)
	 * @remarks Stays registered until it is removed, also after the component that set it
	 *          unmounted. A Form given another record (id or model) drops it.
	 */
	setCustomWarningHandler: (
		field: string,
		handler: CustomValidationHandler,
	) => void;
	/**
	 * Removes the callback to perform soft validation (for custom fields)
	 * @param field custom field name (must not be in model)
	 */
	removeCustomWarningHandler: (field: string) => void;
	/**
	 * Sets the pre submit handler (for custom fields)
	 * @param field custom field name (must not be in model)
	 * @remarks Stays registered until it is removed, also after the component that set it
	 *          unmounted. A Form given another record (id or model) drops it.
	 */
	setPreSubmitHandler: (field: string, handler: PreSubmitHandler) => void;
	/**
	 * Removes a pre submit handler (for custom fields)
	 * @param field custom field name (must not be in model)
	 */
	removePreSubmitHandler: (field: string) => void;
	/**
	 * Sets the post submit handler (for custom fields)
	 * @param field custom field name (must not be in model)
	 * @remarks Stays registered until it is removed, also after the component that set it
	 *          unmounted. A Form given another record (id or model) drops it.
	 */
	setPostSubmitHandler: (field: string, handler: PostSubmitHandler) => void;
	/**
	 * Removes a post submit handler (for custom fields)
	 * @param field custom field name (must not be in model)
	 */
	removePostSubmitHandler: (field: string) => void;
	/**
	 * Gets custom field state
	 * @param field custom field name (must not be in model)
	 */
	getCustomState: <T>(field: string) => T | undefined;
	/**
	 * Sets custom field state
	 * @param field custom field name (must not be in model)
	 * @param data the set state action
	 */
	setCustomState: <T>(
		field: string,
		data: Dispatch<SetStateAction<T | undefined>>,
	) => void;
	/**
	 * Tells whether custom field state is stored under the name
	 * @param field custom field name (must not be in model)
	 * @returns true once setCustomState wrote the name, also when it wrote null or
	 *          undefined; false before
	 */
	hasCustomState: (field: string) => boolean;
	/**
	 * Set custom field dirty state
	 * @param field The unique field name
	 * @param dirty The dirty state: true while the field holds changes the form's save
	 *              saves, false once it holds none. "staged" in a flow form
	 *              (FormProps.flowEngine): the changes belong to a stage that was left and
	 *              wait for the flow's save, so they count toward stagedDirty instead of
	 *              dirty, as the staged values of that stage's fields do. Without flowEngine
	 *              "staged" counts like true.
	 * @remarks The same function for the life of the Form, so an effect that lists it (and
	 *          clears its field in the cleanup) doesn't re-run when the Form re-renders.
	 * @remarks The field keeps the last state set until it is set again: whatever sets it
	 *          clears it once its changes are saved or undone.
	 * @see setCustomFieldMounted for the changes of a control that unmounts
	 */
	setCustomFieldDirty: (field: string, dirty: boolean | "staged") => void;
	/**
	 * Tells the form whether the control that holds a custom field's changes is mounted, so
	 * that the field follows onlySubmitMounted like the value of a model field
	 * @param field custom field name (must not be in model)
	 * @param mounted false once the control unmounted, true while it is mounted
	 * @remarks While the form's current onlySubmitMounted is on, a field marked as not
	 *          mounted is left out: its changes (setCustomFieldDirty with true) do not count
	 *          toward dirty, and the save does not call its post submit handler. Once
	 *          onlySubmitMounted is off (the prop, or a flow stage config), they count again
	 *          and the next save calls the handler, as it does once the control is mounted
	 *          again. So the dirty flag and the post submit handler stay set when the control
	 *          unmounts, and the form decides by its onlySubmitMounted at each moment.
	 *
	 *          In a flow form, changes set as "staged" are not left out: like the staged
	 *          values of model fields, they count toward stagedDirty and the save calls the
	 *          post submit handler.
	 *
	 *          A field never marked counts as mounted. A form given another record (id or
	 *          model) forgets the marks.
	 * @remarks The same function for the life of the Form, like setCustomFieldDirty.
	 */
	setCustomFieldMounted: (field: string, mounted: boolean) => void;
	/**
	 * Set form read only
	 * @param ident A unique identifier triggering the read-only state
	 * @param reason Optional reason for user
	 */
	setCustomReadOnly: (ident: string, reason?: string) => void;
	/**
	 * Set form read-write
	 * @param ident The unique identifier that triggered the read-only state
	 * @see setCustomReadOnly
	 */
	removeCustomReadOnly: (ident: string) => void;
	/**
	 * Subscribes to a form engine event
	 * @param type The event type
	 * @param listener The listener to call when the event is dispatched
	 * @remarks Events are dispatched as soon as the form engine knows about the change,
	 *          which may be before React has re-rendered with the new state. Use this
	 *          instead of the rendered state where acting on a stale value is a bug,
	 *          e.g. when navigating away right after awaiting submit.
	 */
	addEventListener: FormEventTarget["addEventListener"];
	/**
	 * Unsubscribes from a form engine event
	 * @param type The event type
	 * @param listener The listener previously passed to addEventListener
	 * @see addEventListener
	 */
	removeEventListener: FormEventTarget["removeEventListener"];
	/**
	 * Is the form dirty? Do the values it submits differ from the server record, is a custom
	 * field dirty (setCustomFieldDirty with true), or is the record deleted on submit
	 * (deleteOnSubmit)?
	 *
	 * The server record is initialValues. For a new record that is the model's default record,
	 * so the fields FormProps.initialRecord sets to another value count as changes.
	 *
	 * In flow mode (FormProps.flowEngine) the values are those the shown stage submits: the
	 * fields it renders, alwaysSubmitFields and hidden fields, or every field when its stage
	 * config turns onlySubmitMounted off. What earlier stages staged (goToStage without
	 * submitToServer) and the stage does not submit again is not counted here but in
	 * stagedDirty. A button that goes on to the next stage without saving (Next) follows this
	 * flag. A button that saves (FlowEngineSaveButton, goToStage with submitToServer) saves the
	 * shown stage's values and the staged ones, so it follows `dirty || stagedDirty`, and so
	 * does every check whether the form holds unsaved changes.
	 * @remarks This is rendered state, so it lags behind by a render. Subscribe to the
	 *          "dirty" event to be notified the moment the form engine sees the change.
	 * @see addEventListener
	 * @see stagedDirty
	 */
	dirty: boolean;
	/**
	 * Flow mode (FormProps.flowEngine): do the values that stages staged (goToStage without
	 * submitToServer) differ from the server record, or does a custom field hold staged
	 * changes (setCustomFieldDirty with "staged", e.g. a nested form in a stage that was left)?
	 * They are what the next save sends besides the values of the shown stage, also while the
	 * stage that renders them is not shown.
	 *
	 * Set from the moment a stage change stages an edit until the flow saves it (goToStage
	 * with submitToServer, FlowEngineSaveButton, submit with submitToServer), or until the
	 * staged value is the server's again. Always false without flowEngine.
	 *
	 * The form holds unsaved changes while `dirty || stagedDirty`: the leave guard asks then
	 * (closing the browser tab, a navigation away, closing a FullFormDialog, the form page's
	 * goBack), and a Save button is enabled then. A Next button follows `dirty` alone.
	 * @remarks This is rendered state, so it lags behind by a render; the "dirty" event
	 *          carries it too.
	 * @see dirty
	 * @see addEventListener
	 */
	stagedDirty: boolean;
	/**
	 * Per-field dirty state: does the field's value differ from the server-side one?
	 * @remarks One entry per model field, and nothing else. Custom (non-model) fields
	 *          are absent on purpose: whatever reports one through setCustomFieldDirty
	 *          already owns that state, and only contributes it to the form-wide flag.
	 *
	 *          An entry is the same flag a type renderer receives as
	 *          `RenderParams.dirty`.
	 */
	dirtyFields: Record<ModelFieldNames<M>, boolean>;
	/**
	 * Was the form asked to mark its modified fields?
	 * @remarks Whether a given field *is* marked is a different question, which a
	 *          `DirtyStateProvider` can answer differently — ask `useDirtyState` for that.
	 *          This is the form-wide switch, for a control which holds dirty state of its
	 *          own and wants to display it on the same terms as the model fields.
	 * @see FormProps.showDirtyState
	 */
	showDirtyState: boolean;
	/**
	 * @see FormProps.onlySubmitMounted
	 */
	onlySubmitMounted: boolean;
	/**
	 * @see FormProps.onlySubmitMountedBehaviour
	 */
	onlySubmitMountedBehaviour: OnlySubmitMountedBehaviour;
	/**
	 * @see FormProps.onlyValidateMounted
	 */
	onlyValidateMounted: boolean;
	/**
	 * @see FormProps.onlyWarnMounted
	 */
	onlyWarnMounted: boolean;
	/**
	 * @see FormProps.onlyWarnChanged
	 */
	onlyWarnChanged: boolean;
	/**
	 * @see FormProps.readOnly
	 */
	readOnly: boolean;
	/**
	 * First read-only reason
	 * @see readOnlyReasons
	 * @deprecated use readOnlyReasons
	 */
	readOnlyReason: string | null | undefined;
	/**
	 * Read only reasons
	 * @see FormProps.readOnlyReasons
	 * @see setCustomReadOnly
	 * @remarks identifier "form-legacy" is used for compatibility
	 * @remarks identifier FORM_SUBMITTING_READ_ONLY_REASON is set while the form submits or is busy
	 */
	readOnlyReasons: Partial<Record<"form-legacy" | string, string | null>>;
	/**
	 * Is the form being submitted, or busy (see addBusyReason)? While it is, the form's
	 * root element (the `<form>`, or the `<div>` of a nested form and with
	 * `renderFormAsDiv`) has `aria-busy="true"`, which tells assistive technology that
	 * its content is changing.
	 */
	submitting: boolean;
	/**
	 * Adds a busy reason, which triggers isSubmitting to become true and form loading overlay to show
	 * @param name The reason identifier
	 * @param promise The promise to await to remove the busy reason
	 * @remarks remove busy reason with removeBusyReason if no promise is set
	 * @see removeBusyReason
	 */
	addBusyReason: (name: string, promise?: Promise<unknown>) => void;
	/**
	 * Removes a busy reason added by addBusyReason
	 * @param name The reason identifier
	 * @see addBusyReason
	 */
	removeBusyReason: (name: string) => void;
	/**
	 * Add a blocker for submitting
	 * This is a feature to hide the form loading overlay when user interaction is required (e.g. a form dialog in a pre-submit handler)
	 * Remove it again with removeSubmittingBlocker
	 * @param name The name of the blocker
	 * @see removeSubmittingBlocker
	 */
	addSubmittingBlocker: (name: string) => void;
	/**
	 * Removes the blocker added by addSubmittingBlocker
	 * @param name The name of the blocker
	 * @see addSubmittingBlocker
	 */
	removeSubmittingBlocker: (name: string) => void;
	/**
	 * Is a nested form of this form (FormProps.nestedFormName), or a form nested in one,
	 * still loading its record? The form does not save meanwhile, so that a save never
	 * leaves out a nested form the user is about to fill in: submit rejects (see submit),
	 * the library's Save buttons (DefaultFormPage's, FlowEngineSaveButton) are disabled and
	 * say why (FormPageSaveButton), and FormAutoSave waits. A Save button of your own should
	 * be disabled while it is true too.
	 *
	 * A nested form whose record failed to load (deleted meanwhile, no permission) does not
	 * count: it shows the error and has nothing to save, so the form saves without it. Nor
	 * does one with disableNestedSubmit, which the form's save does not save.
	 * @remarks This is rendered state, so it lags behind by a render; submit checks the
	 *          nested forms as they are at the call.
	 */
	nestedFormsLoading: boolean;
	/**
	 * Tells the form whether one of its nested forms is still loading (nestedFormsLoading).
	 * Each nested form (FormProps.nestedFormName) calls it for itself.
	 * @param name The nested form's name (FormProps.nestedFormName)
	 * @param loading true while the nested form, or a form nested in it, has not loaded its
	 *                record; false once it has, once its load failed, or when it unmounts
	 * @remarks The same function for the life of the Form.
	 */
	setNestedFormLoading: (name: string, loading: boolean) => void;
	/**
	 * Submit the form
	 * @param params The submit options; an event (the form element's submit) counts as none
	 * @returns true once the form submitted: the record was saved (deleted with
	 *          deleteOnSubmit), in flow mode (FormProps.flowEngine) the values were staged,
	 *          and saved too with FormSubmitOptions.submitToServer. false when it submitted
	 *          nothing: the form was not dirty (outside flow mode, unless
	 *          FormSubmitOptions.ignoreDirtyCheck is set), or FormProps.preSubmit cancelled
	 *          the submit (returned true or threw).
	 * @remarks Rejects when submitting fails, e.g. with a ValidationError
	 * @remarks Rejects without saving while a nested form loads (nestedFormsLoading), with
	 *          an Error whose message is the translated "The form can be saved once it has
	 *          fully loaded", which the errorComponent shows like other submit errors. A
	 *          form that is not dirty (outside flow mode) resolves false then, as always.
	 */
	submit: (
		params?: FormSubmitOptions | React.SyntheticEvent,
	) => Promise<boolean>;
	/**
	 * Submit the form, swallowing any error
	 *
	 * A shortcut for the `try { await submit(); } catch { /* ignore *\/ }` pattern. The error is
	 * still stored and rendered by the form's errorComponent, and it is still passed to the global
	 * error reporting config. This only stops the rejection from escaping.
	 * @param params Same as submit
	 * @returns false if submitting failed, true otherwise
	 * @remarks true does NOT mean the record was saved: submit is a no-op if the form isn't dirty
	 *          (unless FormSubmitOptions.ignoreDirtyCheck is set) and when a preSubmit handler
	 *          cancels submission. Both return true; submit resolves false for them.
	 * @remarks Use submit if you need the error object itself.
	 * @remarks Nested forms (see FormProps.nestedFormName) don't render an errorComponent of their
	 *          own, so prefer submit there and let the error propagate to the parent form.
	 * @see submit
	 * @see configureErrorReporting
	 */
	safeSubmit: (
		params?: FormSubmitOptions | React.SyntheticEvent,
	) => Promise<boolean>;
	/**
	 * Is the form record being deleted on submit
	 */
	deleteOnSubmit: boolean;
	/**
	 * The current form values
	 */
	values: ModelRecord<M>;
	/**
	 * The server record the values are compared with (the dirty baseline): the record as
	 * loaded or last saved. For a new record that the form has not saved yet, the model's
	 * default record, without FormProps.initialRecord, which is applied to the values as a
	 * change. Empty before the record loaded.
	 */
	initialValues: ModelRecord<M>;
	/**
	 * The current validation errors
	 */
	errors: Record<string, string | null>;
	/**
	 * The current validation warnings (aka hints)
	 */
	warnings: Record<string, string | null>;
	/**
	 * The current field touched state
	 */
	touched: Record<string, boolean>;
	/**
	 * Sets a field value
	 */
	setFieldValue: <FieldT extends ModelFieldNames<M>>(
		field: FieldT,
		value: ModelFieldValues<M>[FieldT],
		validate?: boolean,
		triggerOnChange?: boolean,
	) => void;
	/**
	 * Like setFieldValue but doesn't trigger validation
	 * @param field The field
	 * @param value The value
	 * @see setFieldValue
	 */
	setFieldValueLite: <FieldT extends ModelFieldNames<M>>(
		field: FieldT,
		value: ModelFieldValues<M>[FieldT],
	) => void;
	/**
	 * Get a field value
	 * @param field The field name
	 */
	getFieldValue: <FieldT extends ModelFieldNames<M>>(
		field: FieldT,
	) => ModelFieldValues<M>[FieldT];
	/**
	 * Gets all current values
	 */
	getFieldValues: () => ModelRecord<M>;
	/**
	 * Handle input blur events
	 * @remarks Marks the field touched; does not validate. The field is named by the
	 *          first non-empty name, data-name or id attribute of the event's
	 *          currentTarget, then of its target (the element that lost focus, e.g. the
	 *          input inside a wrapper that has the handler). Logs an error when none is
	 *          set. The library's date pickers name their blur event by their `name`.
	 */
	handleBlur: React.FocusEventHandler<HTMLInputElement & HTMLElement>;
	/**
	 * Set field touched state
	 * @param field The field name
	 * @param touched The new touched state
	 * @param validate Should revalidate?
	 */
	setFieldTouched: (
		field: ModelFieldNames<M>,
		touched?: boolean,
		validate?: boolean,
	) => void;
	/**
	 * Like setFieldTouched but doesn't trigger validation
	 * @param field The field name
	 * @param touched The new touched state
	 * @see setFieldTouched
	 */
	setFieldTouchedLite: (field: ModelFieldNames<M>, touched?: boolean) => void;
	/**
	 * Resets the form to server values
	 */
	resetForm: () => void;
	/**
	 * Refetches data from server
	 */
	refetchForm: QueryObserverBaseResult["refetch"];
	/**
	 * Validates the form and returns a list of validation errors
	 * If the returned object is empty no validation errors occurred.
	 */
	validateForm: (
		mode?: "normal" | "hint",
	) => Promise<ValidationResult> | ValidationResult;
	/**
	 * Parent form context (if present and FormProps.nestedFormName is set)
	 */
	parentFormContext: FormContextData<ModelUnknown> | null;
	/**
	 * Custom props passed in props, with a goBack function in them replaced by the one that
	 * asks "Leave form page?" first (EnhancedGoBackType)
	 */
	customProps: CustomPropsT;
	/**
	 * Flow engine mode enabled?
	 */
	flowEngine: boolean;
	/**
	 * Flow engine config
	 */
	flowEngineConfig: React.MutableRefObject<FormFlowEngineStageConfig>;
	/**
	 * Sets or clears the error of an entry that a field's control shows but does not report
	 * as the field's value, such as a date its picker rejects (after its `maxDate`, an
	 * impossible date, a date emptied that cannot be empty)
	 * @param field The field name
	 * @param error What is wrong with the entry, e.g. "Please enter a valid date"; null (or
	 *              "") once the control shows a valid entry or has reported it as the value
	 * @remarks The form holds it for the field until it is cleared, without rendering:
	 *          validateForm reports it as the field's error (not as a warning) in place of
	 *          the model's, which judged the value the form holds rather than the entry the
	 *          field shows, so the save is refused with it. A change validates the form, as
	 *          setFieldTouched(field, touched, true) does; the field shows the error once it
	 *          is touched. A reset or another record does not clear it, the control does once
	 *          its entry gives way. FormField hands it to the field's type as the render
	 *          param `setEntryError`, and clears it when the field unmounts. The same
	 *          function for the life of the Form.
	 */
	setFieldEntryError: (field: string, error: string | null) => void;
}

/**
 * Context which stores information about the current form so it can be used by fields
 */
export const FormContext =
	React.createContext<FormContextData<ModelUnknown> | null>(null);

/**
 * Requires the model type argument of the form context hooks: a call without one doesn't compile
 */
export type FormContextModelTypeRequired<M> = [M] extends [never]
	? [modelTypeArgumentRequired: never]
	: [];

/**
 * The context of the form this component is rendered in
 * @typeParam M The model of the form (required), ModelUnknown for code that works with any form
 * @typeParam CustomPropsT The custom props of the form
 * @remarks M is not checked against the model the form actually uses
 */
export const useFormContext = <
	M extends ModelUnknown = never,
	CustomPropsT = unknown,
>(
	// eslint-disable-next-line @typescript-eslint/no-unused-vars -- only there to require M
	..._modelTypeRequired: FormContextModelTypeRequired<M>
): FormContextData<M, CustomPropsT> => {
	const ctx = useContext(FormContext);
	if (!ctx) throw new Error("Form Context not set. Not using form engine?");
	return ctx as unknown as FormContextData<M, CustomPropsT>;
};

/**
 * The part of the form context that does not change with the form's values: the record, the
 * form's state flags and its stable callbacks, among them those of custom fields (custom
 * state, dirty flag, validation, warning, pre- and post-submit handlers)
 * @typeParam M The model of the form, ModelUnknown for code that works with any form
 * @typeParam CustomPropsT The custom props of the form
 * @remarks Its value changes with id, model, customProps, the read-only reasons, submitting,
 *          nestedFormsLoading, dirty and stagedDirty, but not with a value, an error, a
 *          warning or a touched flag, so a control that reads only this context
 *          (useFormContextLite) does not render again while the user types into another
 *          field. getFieldValue and getFieldValues
 *          read the latest values without subscribing to them.
 */
export type FormContextDataLite<
	M extends ModelUnknown,
	CustomPropsT = unknown,
> = Pick<
	FormContextData<M, CustomPropsT>,
	| "id"
	| "model"
	| "customProps"
	| "onlySubmitMounted"
	| "onlyValidateMounted"
	| "onlyWarnMounted"
	| "onlyWarnChanged"
	| "readOnly"
	| "readOnlyReason"
	| "readOnlyReasons"
	| "errorComponent"
	| "initialValues"
	| "getFieldValue"
	| "getFieldValues"
	| "setFieldValueLite"
	| "setFieldTouchedLite"
	| "setCustomReadOnly"
	| "removeCustomReadOnly"
	| "setCustomValidationHandler"
	| "removeCustomValidationHandler"
	| "setCustomWarningHandler"
	| "removeCustomWarningHandler"
	| "setPreSubmitHandler"
	| "removePreSubmitHandler"
	| "setPostSubmitHandler"
	| "removePostSubmitHandler"
	| "getCustomState"
	| "setCustomState"
	| "hasCustomState"
	| "setCustomFieldDirty"
	| "setCustomFieldMounted"
	| "addEventListener"
	| "removeEventListener"
	| "flowEngine"
	| "submit"
	| "safeSubmit"
	| "submitting"
	| "nestedFormsLoading"
	| "dirty"
	| "stagedDirty"
	| "showDirtyState"
	| "flowEngineConfig"
	| "refetchForm"
	| "setFieldEntryError"
>;
export const FormContextLite =
	React.createContext<FormContextDataLite<ModelUnknown> | null>(null);

/**
 * The lite context of the form this component is rendered in
 * @see useFormContext
 */
export const useFormContextLite = <
	M extends ModelUnknown = never,
	CustomPropsT = unknown,
>(
	// eslint-disable-next-line @typescript-eslint/no-unused-vars -- only there to require M
	..._modelTypeRequired: FormContextModelTypeRequired<M>
): FormContextDataLite<M, CustomPropsT> => {
	const ctx = useContext(FormContextLite);
	if (!ctx)
		throw new Error("Form Context (Lite) not set. Not using form engine?");
	return ctx as unknown as FormContextDataLite<M, CustomPropsT>;
};

export interface FormNestedState {
	valuesStaged: Record<string, unknown>;
	valuesStagedModified: Record<string, boolean>;
	values: Record<string, unknown>;
	touched: Record<string, boolean>;
	errors: Record<string, string | null>;
	warnings: Record<string, string | null>;
}

/**
 * The settings of the shown stage of a flow form (FormProps.flowEngine), set with
 * useFormFlowEngineStageConfig while the stage is shown. They decide what a stage change
 * keeps, see FormProps.flowEngine.
 */
export type FormFlowEngineStageConfig = Partial<{
	/**
	 * Stage and count for the dirty state only the fields the stage renders,
	 * alwaysSubmitFields and hidden fields. A stage change resets every other value to the
	 * staged record, also a value set from code, and the flow's save of an existing record
	 * sends the fields stages changed, alwaysSubmitFields and hidden fields. false: a stage
	 * change stages every value, and the save sends every field. A new record is created
	 * with every field either way.
	 * @remarks false does not change what is validated: the fields the stage renders and
	 *          alwaysSubmitFields.
	 * @default true; the Form's onlySubmitMounted does not apply in flow mode
	 */
	onlySubmitMounted: boolean;
	/**
	 * What a stage change stages, and the flow's save sends, for the fields that
	 * onlySubmitMounted leaves out. OMIT: a stage change keeps their staged value and the
	 * save leaves them out. NULL, DEFAULT: a stage change stages null or the field's default
	 * value for each of them, also for a field an earlier stage staged, and the save sends it.
	 * @remarks A stage change uses this one only (OMIT while unset), not the Form's
	 *          onlySubmitMountedBehaviour; the flow's save uses this one, else the Form's.
	 */
	onlySubmitMountedBehaviour: OnlySubmitMountedBehaviour;
	/**
	 * Added to the Form's alwaysSubmitFields while the stage is shown: staged, validated and
	 * counted for the dirty state although the stage does not render them. List the fields
	 * whose values the stage sets from code, or its stage change resets them.
	 * @remarks Dot paths of model fields
	 */
	alwaysSubmitFields: string[];
	/**
	 * Added to the Form's alwaysWarnFields while the stage is shown
	 */
	alwaysWarnFields: string[];
}>;

/**
 * Sets the config of the shown stage of a flow form (FormFlowEngineStageConfig) while the
 * calling component is mounted; call it in the stage component
 * @param config The stage's config
 */
export const useFormFlowEngineStageConfig = (
	config: FormFlowEngineStageConfig,
) => {
	const { flowEngineConfig } = useFormContextLite<ModelUnknown>();
	useEffect(() => {
		flowEngineConfig.current = config;
		return () => {
			flowEngineConfig.current = {};
		};
	}, [config, flowEngineConfig]);
};

const loaderContainerStyles: CSSProperties = {
	height: 320,
	width: 320,
	margin: "auto",
};

interface DirtyDetectionConfig {
	/**
	 * List of fields to ignore (nulled internally)
	 */
	ignoreFields: string[] | undefined | null;
	/**
	 * The model
	 */
	model: ModelUnknown;
	/**
	 * only submit mounted config
	 */
	onlySubmitMounted: boolean;
	onlySubmitMountedBehaviour: OnlySubmitMountedBehaviour;
	alwaysSubmitFields: string[];
	defaultRecord: Record<string, unknown>;
	/**
	 * mounted fields
	 */
	mountedFields: Record<string, boolean>;
}

const getUpdateData = (
	values: Record<string, unknown>,
	model: ModelUnknown,
	onlySubmitMounted: boolean,
	onlySubmitMountedBehaviour: OnlySubmitMountedBehaviour,
	alwaysSubmitFields: string[],
	mountedFields: Record<string, boolean>,
	defaultRecord: Record<string, unknown>,
	id: string | null,
) => {
	const isMounted = (key: string): boolean =>
		key === "id" ||
		alwaysSubmitFields.includes(key) ||
		mountedFields[key] ||
		getVisibility(
			model.fields[key].visibility[id ? "edit" : "create"],
			values,
			values,
		).hidden;

	const data = !onlySubmitMounted
		? values
		: (() => {
				const result: Record<string, unknown> = {};
				const behaviour = onlySubmitMountedBehaviour;
				for (const field in model.fields) {
					const mounted = isMounted(field);
					if (mounted) {
						result[field] = getValueByDot(field, values);
						continue;
					}
					if (behaviour === OnlySubmitMountedBehaviour.OMIT) {
						// no action
					} else if (behaviour === OnlySubmitMountedBehaviour.NULL) {
						result[field] = null;
					} else if (behaviour === OnlySubmitMountedBehaviour.DEFAULT) {
						result[field] = getValueByDot(field, defaultRecord);
					} else {
						throw new Error(
							`Invalid onlySubmitMountedBehaviour ${behaviour as string}`,
						);
					}
				}
				return dotsToObject(result);
			})();
	if (id === "singleton") return { ...data, id };
	return data;
};

/**
 * Normalizes data for validation to ensure dirty flag matches user perception
 * @param data The data to normalize
 * @param config The config
 */
const normalizeValues = <T,>(data: T, config: DirtyDetectionConfig): T => {
	if (typeof data !== "object")
		throw new Error("Only Record<string, unknown> supported");

	const {
		ignoreFields,
		model,
		onlySubmitMounted,
		onlySubmitMountedBehaviour,
		alwaysSubmitFields,
		mountedFields,
		defaultRecord,
	} = config;

	data = getUpdateData(
		data as unknown as Record<string, unknown>,
		model,
		onlySubmitMounted,
		onlySubmitMountedBehaviour,
		alwaysSubmitFields,
		mountedFields,
		defaultRecord,
		(data as unknown as Record<"id", string | null>).id,
	) as T;

	let normalizedData: Record<string, unknown> = {};
	Object.entries(data as Record<string, unknown>).forEach(([k, v]) => {
		const shouldBeNulled = v === "" || (Array.isArray(v) && v.length === 0);
		normalizedData[k] = shouldBeNulled ? null : v;
	});
	if (ignoreFields) {
		ignoreFields.forEach((field) => {
			normalizedData = dotSet(field, normalizedData, null);
		});
	}

	return deepSort(normalizedData) as T;
};

const setAllTouched = (
	touched: Record<string, boolean>,
	set: boolean,
): Record<string, boolean> =>
	Object.fromEntries(Object.keys(touched).map((field) => [field, set]));

const StyledForm = styled("form", { name: "CcForm", slot: "root" })({});
const StyledFormDiv = styled("div", { name: "CcForm", slot: "root" })({});

export type FormClassKey = "root";

/**
 * Types data of the form engine as a record of the form's model: the deserialized server data
 * and the values built from it
 */
const asModelRecord = <M extends ModelUnknown>(data: Record<string, unknown>) =>
	data as ModelRecord<M>;

/**
 * The custom fields that hold changes the form has not saved, by name, with the dirty state
 * FormContextData.setCustomFieldDirty set (true or "staged")
 */
type CustomDirtyFields = Record<string, true | "staged">;

/**
 * The custom fields whose control is not mounted (FormContextData.setCustomFieldMounted),
 * by name; a field that is absent counts as mounted
 */
type CustomUnmountedFields = Record<string, true>;

/**
 * Does the form leave a custom field out, as it leaves out the value of an unmounted model
 * field?
 * @param field The custom field
 * @param state Its dirty state (FormContextData.setCustomFieldDirty)
 * @param flowEngine Is the form a flow form? Only there are "staged" changes kept
 * @param unmounted The custom fields whose control is not mounted, undefined while the
 *        form's onlySubmitMounted is off
 * @see FormContextData.setCustomFieldMounted
 */
const isCustomFieldLeftOut = (
	field: string,
	state: true | "staged" | undefined,
	flowEngine: boolean,
	unmounted: CustomUnmountedFields | undefined,
) => !!unmounted?.[field] && !(flowEngine && state === "staged");

/**
 * Does a custom field hold changes that count toward the given flag?
 * @param fields The custom fields that hold changes
 * @param flowEngine Is the form a flow form? Without it "staged" counts toward dirty
 * @param staged true: the flag stagedDirty, false: the flag dirty
 * @param unmounted The custom fields whose control is not mounted, while the form's
 *        onlySubmitMounted is on: their changes do not count (staged ones do)
 */
const hasCustomDirty = (
	fields: CustomDirtyFields,
	flowEngine: boolean,
	staged: boolean,
	unmounted?: CustomUnmountedFields,
) =>
	Object.entries(fields).some(
		([field, state]) =>
			(flowEngine && state === "staged") === staged &&
			!isCustomFieldLeftOut(field, state, flowEngine, unmounted),
	);

const Form = <M extends ModelUnknown, CustomPropsT>(
	props: FormProps<M, CustomPropsT>,
) => {
	const {
		model: formModel,
		id,
		children,
		onSubmit,
		onSubmitUserInteractive,
		customProps,
		onlyWarnMounted,
		onlyWarnChanged,
		readOnly: readOnlyProp,
		readOnlyReason: readOnlyReasonProp,
		readOnlyReasons: readOnlyReasonsProp,
		disableValidation,
		nestedFormName,
		disableNestedSubmit,
		nestedSubmitBeforeParent,
		nestedFormPreSubmitHandler,
		deleteOnSubmit,
		onDeleted,
		initialRecord,
		formClass,
		preSubmit,
		dirtyIgnoreFields,
		showDirtyState,
		flowEngine,
		renderFormAsDiv: renderFormAsDivProp,
		errorRenderer: ErrorRenderer,
	} = props;
	// the form engine itself works with any model, the typing is for the props and the context
	const model: ModelUnknown = formModel;
	const renderFormAsDiv =
		useContext(FormRenderAsDivContext) || renderFormAsDivProp;
	// flow engine mode defaults
	const flowEngineConfig = useRef<FormFlowEngineStageConfig>({});
	const onlyValidateMounted = flowEngine ? true : props.onlyValidateMounted;
	const onlySubmitNestedIfMounted = flowEngine
		? false
		: props.onlySubmitNestedIfMounted;
	const onlySubmitMounted = flowEngine
		? (flowEngineConfig.current.onlySubmitMounted ?? true)
		: props.onlySubmitMounted;

	//
	const onlySubmitMountedBehaviour =
		flowEngineConfig.current.onlySubmitMountedBehaviour ??
		props.onlySubmitMountedBehaviour ??
		OnlySubmitMountedBehaviour.OMIT;
	const ErrorComponent = props.errorComponent;
	const { t } = useCCTranslations();
	const [pushDialog] = useDialogContext();

	// form engine events
	// a ref rather than a useMemo: useMemo is a cache React is free to discard, and a
	// fresh event target would silently drop every listener registered so far. Assigning
	// lazily keeps re-renders from allocating one just to throw it away.
	const formEventsRef = useRef<FormEventTarget | null>(null);
	if (!formEventsRef.current) {
		formEventsRef.current = new TypedEventTarget<FormEvents>();
	}
	const formEvents = formEventsRef.current;

	// custom fields - dirty state
	const {
		get: getCustomDirtyFields,
		set: setCustomDirtyFields,
		state: customDirtyFields,
	} = useRefState<CustomDirtyFields>({});
	// custom fields - mounted state, for onlySubmitMounted. Read through the ref (the dirty
	// state and the save read it), the state only makes the form render again
	const { get: getCustomUnmountedFields, set: setCustomUnmountedFields } =
		useRefState<CustomUnmountedFields>({});
	// setCustomFieldDirty and setCustomFieldMounted live further down, next to the dirty
	// state events they announce

	// custom fields - pre submit handlers
	const preSubmitHandlers = useRef<Record<string, PreSubmitHandler>>({});
	const setPreSubmitHandler = useCallback(
		(field: string, handler: PreSubmitHandler) => {
			preSubmitHandlers.current[field] = handler;
		},
		[],
	);
	const removePreSubmitHandler = useCallback((field: string) => {
		delete preSubmitHandlers.current[field];
	}, []);
	// custom fields - custom validation handlers
	const customValidationHandlers = useRef<
		Record<string, CustomValidationHandler>
	>({});
	const setCustomValidationHandler = useCallback(
		(field: string, handler: CustomValidationHandler) => {
			customValidationHandlers.current[field] = handler;
		},
		[],
	);
	const removeCustomValidationHandler = useCallback((field: string) => {
		delete customValidationHandlers.current[field];
	}, []);
	// custom fields - custom warning handlers
	const customWarningHandlers = useRef<Record<string, CustomValidationHandler>>(
		{},
	);
	const setCustomWarningHandler = useCallback(
		(field: string, handler: CustomValidationHandler) => {
			customWarningHandlers.current[field] = handler;
		},
		[],
	);
	const removeCustomWarningHandler = useCallback((field: string) => {
		delete customWarningHandlers.current[field];
	}, []);

	// custom fields - post submit handlers
	const postSubmitHandlers = useRef<Record<string, PostSubmitHandler>>({});
	const setPostSubmitHandler = useCallback(
		(field: string, handler: PostSubmitHandler) => {
			postSubmitHandlers.current[field] = handler;
		},
		[],
	);
	const removePostSubmitHandler = useCallback((field: string) => {
		delete postSubmitHandlers.current[field];
	}, []);

	// custom fields - state
	const customFieldState = useRef<Record<string, unknown>>({});
	const getCustomState = useCallback(
		<T,>(field: string): T => customFieldState.current[field] as T,
		[],
	);
	const setCustomState = useCallback(
		<T,>(field: string, value: Dispatch<SetStateAction<T | undefined>>) => {
			customFieldState.current[field] =
				typeof value === "function"
					? value(customFieldState.current[field] as T | undefined)
					: value;
		},
		[],
	);
	const hasCustomState = useCallback(
		(field: string) =>
			Object.prototype.hasOwnProperty.call(customFieldState.current, field),
		[],
	);

	// custom read-only
	const [customReadOnlyReasons, setCustomReadOnlyReasons] = useState<
		Record<string, string | null>
	>({});
	const setCustomReadOnly = useCallback(
		(ident: string, reason?: string | null) => {
			setCustomReadOnlyReasons((prev) => {
				return {
					...prev,
					[ident]: reason ?? null,
				};
			});
		},
		[],
	);
	const removeCustomReadOnly = useCallback((ident: string) => {
		setCustomReadOnlyReasons((prev) => {
			const newReaons = { ...prev };
			delete newReaons[ident];
			return newReaons;
		});
	}, []);

	// main form handling
	const {
		get: getDeleted,
		set: setDeleted,
		state: deleted,
	} = useRefState(false);
	useEffect(() => {
		// clear deleted state upon id change
		setDeleted(false);
	}, [id, setDeleted]);
	const {
		isLoading,
		error,
		data: serverData,
		refetch,
	} = useModelGet(model, deleted ? null : id || null);
	const { mutateAsync: updateData } = useModelMutation(model);
	const { mutateAsync: deleteRecord } = useModelDelete(model);
	const {
		isLoading: isDefaultRecordLoading,
		data: defaultRecord,
		error: defaultRecordError,
	} = useModelGet(model, null);
	const getDefaultTouched = useCallback(
		() =>
			Object.fromEntries(Object.keys(model.fields).map((key) => [key, false])),
		[model],
	);

	const [updateError, setUpdateError] = useState<
		Error | ValidationError | null
	>(null);
	const valuesStagedRef = useRef<Record<string, unknown>>({});
	const [valuesStaged, setValuesStaged] = useState<Record<string, unknown>>({});
	const valuesStagedModifiedRef = useRef<Record<string, boolean>>({});
	const [valuesStagedModified, setValuesStagedModified] = useState<
		Record<string, boolean>
	>({});
	const valuesRef = useRef<Record<string, unknown>>({});
	const [values, setValues] = useState<Record<string, unknown>>({});
	const prevServerDataRef = useRef<Record<string, unknown> | null>(null);
	const touchedRef = useRef<Record<string, boolean>>({});
	const [touched, setTouched] = useState<Record<string, boolean>>({});
	const [errors, setErrors] = useState<Record<string, string | null>>({});
	const [warnings, setWarnings] = useState<Record<string, string | null>>({});
	const [submittingForm, setSubmittingForm] = useState(false);
	const [submittingOther, setSubmittingOther] = useState<string[]>([]);
	const removeBusyReason = useCallback((name: string) => {
		setSubmittingOther((prev) => prev.filter((e) => e !== name));
	}, []);
	const addBusyReason = useCallback(
		(name: string, promise?: Promise<unknown>) => {
			setSubmittingOther((prev) => [...prev, name]);
			if (promise) void promise.finally(() => removeBusyReason(name));
		},
		[removeBusyReason],
	);
	const [submittingBlocked, setSubmittingBlocked] = useState(false);
	const [submittingBlocker, setSubmittingBlocker] = useState<string[]>([]);
	const addSubmittingBlocker = useCallback((name: string) => {
		setSubmittingBlocker((prev) => [...prev, name]);
	}, []);
	const removeSubmittingBlocker = useCallback((name: string) => {
		setSubmittingBlocker((prev) => prev.filter((entry) => entry !== name));
	}, []);
	const submitting =
		(submittingForm || submittingOther.length > 0) &&
		!submittingBlocked &&
		submittingBlocker.length === 0;
	// the nested forms that are still loading (FormContextData.nestedFormsLoading), by name:
	// the ref for submit, which checks them as they are at the call, the state for rendering
	const nestedLoadingRef = useRef<Set<string>>(new Set());
	const [nestedFormsLoading, setNestedFormsLoading] = useState(false);
	const setNestedFormLoading = useCallback((name: string, loading: boolean) => {
		if (loading) nestedLoadingRef.current.add(name);
		else nestedLoadingRef.current.delete(name);
		setNestedFormsLoading(nestedLoadingRef.current.size > 0);
	}, []);

	// main form handling - read-only
	const readOnlyReasons = useMemo((): Record<string, string | null> => {
		const legacy: Record<string, string | null> = readOnlyProp
			? { "form-legacy": readOnlyReasonProp ?? null }
			: {};
		const submitReadOnly: Record<string, string | null> = submitting
			? {
					[FORM_SUBMITTING_READ_ONLY_REASON]:
						t("backend-components.form.read-only.submitting") ?? null,
				}
			: {};
		return {
			...legacy,
			...submitReadOnly,
			...readOnlyReasonsProp,
			...customReadOnlyReasons,
		};
	}, [
		readOnlyProp,
		readOnlyReasonProp,
		readOnlyReasonsProp,
		customReadOnlyReasons,
		submitting,
		t,
	]);
	const readOnly = !isObjectEmpty(readOnlyReasons);

	// main form handling - validation disable toggle
	useEffect(() => {
		if (!disableValidation) return;
		setErrors({});
		setWarnings({});
	}, [disableValidation]);

	// main form handling - mounted state tracking
	const [mountedFields, setMountedFields] = useState(() =>
		Object.fromEntries(
			Object.keys(model.fields).map((field) => [field, false]),
		),
	);
	const markFieldMounted = useCallback((field: string, mounted: boolean) => {
		setMountedFields((prev) => ({ ...prev, [field]: mounted }));
	}, []);

	// main form handling - dirty state
	const {
		get: getInitialValues,
		set: setInitialValues,
		state: initialValuesState,
	} = useRefState<Record<string, unknown> | undefined>(undefined);
	// the dirty baseline is the server record: for a new record (a record without an id) the
	// model's default record. It is a copy, as the server data is the react-query cache entry
	// that every create form of the model starts from
	useEffect(() => {
		setInitialValues(serverData ? deepClone(serverData[0]) : undefined);
	}, [serverData, setInitialValues]);
	// the values a record's form starts with: the server record, plus initialRecord for a new
	// record. initialRecord is a change to the new record, not a part of its baseline, so the
	// fields it sets to other values than the model's defaults make the form dirty.
	// initialRecord is applied when the server data loads, not when it changes: the form
	// data was seeded from it then. Its keys set to undefined are no preset: those fields keep
	// the model's defaults
	const initialRecordRef = useRef(initialRecord);
	initialRecordRef.current = initialRecord;
	const seedValues = useCallback(
		(data: Record<string, unknown>): Record<string, unknown> =>
			deepAssign(
				deepClone(data),
				data.id || !initialRecordRef.current
					? {}
					: withoutUndefined(initialRecordRef.current),
			),
		[],
	);
	const alwaysSubmitFields = useMemo(
		() =>
			uniqueArray([
				...(props.alwaysSubmitFields ?? []),
				...(flowEngineConfig.current.alwaysSubmitFields ?? []),
			]),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[props.alwaysSubmitFields, flowEngineConfig.current.alwaysSubmitFields],
	);
	/**
	 * Normalizes the values and the baseline for the dirty comparison
	 * @param values The values (defaults to the current values)
	 * @param initialValuesOverride The baseline (defaults to initialValues)
	 * @param countedFields The fields that count as mounted for onlySubmitMounted
	 *                      (defaults to the mounted fields)
	 * @returns The normalized values and the normalized baseline
	 */
	const getNormalizedData = useCallback(
		(
			values?: Record<string, unknown>,
			initialValuesOverride?: Record<string, unknown>,
			countedFields?: Record<string, boolean>,
		): [
			localData: Record<string, unknown>,
			remoteData: Record<string, unknown>,
		] => {
			const initialValues = initialValuesOverride ?? getInitialValues();
			if (!initialValues) {
				throw new Error("No server data (initialValues)");
			}
			if (!defaultRecord) {
				throw new Error("No default record");
			}
			const localData = normalizeValues(values ?? valuesRef.current, {
				ignoreFields: dirtyIgnoreFields,
				model,
				defaultRecord: defaultRecord[0],
				onlySubmitMountedBehaviour,
				onlySubmitMounted: onlySubmitMounted ?? false,
				alwaysSubmitFields,
				mountedFields: countedFields ?? mountedFields,
			});

			const remoteData = normalizeValues(initialValues, {
				ignoreFields: dirtyIgnoreFields,
				model,
				defaultRecord: defaultRecord[0],
				onlySubmitMountedBehaviour,
				onlySubmitMounted: onlySubmitMounted ?? false,
				alwaysSubmitFields,
				mountedFields: countedFields ?? mountedFields,
			});
			return [localData, remoteData];
		},
		[
			getInitialValues,
			defaultRecord,
			dirtyIgnoreFields,
			model,
			onlySubmitMountedBehaviour,
			onlySubmitMounted,
			alwaysSubmitFields,
			mountedFields,
		],
	);

	const getFormDirty = useCallback(
		(values: Record<string, unknown>) =>
			// getNormalizedData needs both the baseline and the default record; the
			// two load independently, so guard against defaultRecord not being ready
			initialValuesState && defaultRecord
				? (() => {
						const [local, remote] = getNormalizedData(values);
						return toComparisonJson(local) !== toComparisonJson(remote);
					})()
				: false,
		[initialValuesState, defaultRecord, getNormalizedData],
	);
	/**
	 * Computes per-field dirty state (value differs from the given baseline).
	 * @param values The current form values to check
	 * @param baseline The baseline to compare against (defaults to initialValues)
	 * @param countedFields The fields that count as mounted for onlySubmitMounted
	 *                      (defaults to the mounted fields)
	 * @returns A map of field name to modified (true) / unmodified (false)
	 */
	const getDirtyFields = useCallback(
		(
			values: Record<string, unknown>,
			baseline?: Record<string, unknown>,
			countedFields?: Record<string, boolean>,
		): Record<string, boolean> => {
			const initialValues = baseline ?? getInitialValues();
			// getNormalizedData needs both the baseline and the default record; if
			// either isn't available yet nothing has been modified (first load)
			if (!initialValues || !defaultRecord) {
				return Object.fromEntries(
					Object.keys(model.fields).map((field) => [field, false]),
				);
			}
			const [localData, remoteData] = getNormalizedData(
				values,
				initialValues,
				countedFields,
			);
			return Object.fromEntries(
				Object.keys(model.fields).map((field) => [
					field,
					toComparisonJson(getValueByDot(field, localData)) !==
						toComparisonJson(getValueByDot(field, remoteData)),
				]),
			);
		},
		[getNormalizedData, getInitialValues, defaultRecord, model.fields],
	);
	const formDirty = useMemo(() => getFormDirty(values), [getFormDirty, values]);
	/**
	 * @see FormContextData.dirtyFields
	 */
	const dirtyFields = useMemo(
		// the baseline is passed as the state rather than left to getDirtyFields'
		// getInitialValues() ref read, so that replacing it — after a save, or a
		// refetch — actually recomputes the map
		() => getDirtyFields(values, initialValuesState),
		[getDirtyFields, values, initialValuesState],
	);
	/**
	 * The custom fields the form leaves out now: those whose control is not mounted, while
	 * onlySubmitMounted is on
	 * @see FormContextData.setCustomFieldMounted
	 */
	const getLeftOutCustomFields = useCallback(
		() => (onlySubmitMounted ? getCustomUnmountedFields() : undefined),
		[onlySubmitMounted, getCustomUnmountedFields],
	);
	const getDirty = useCallback(
		(formDirty: boolean) =>
			formDirty ||
			hasCustomDirty(
				getCustomDirtyFields(),
				!!flowEngine,
				false,
				getLeftOutCustomFields(),
			) ||
			!!(id && !getDeleted() && deleteOnSubmit),
		[
			getCustomDirtyFields,
			flowEngine,
			getLeftOutCustomFields,
			getDeleted,
			deleteOnSubmit,
			id,
		],
	);
	const dirty = getDirty(formDirty);
	/**
	 * Do the staged values differ from the baseline, or does a custom field hold staged
	 * changes? Compares the fields the flow's save sends, as the save picks them: those a
	 * stage staged as modified, alwaysSubmitFields and hidden fields, every field of a new
	 * record
	 * @param staged The staged values
	 * @param stagedModified The fields a stage staged as modified
	 * @param baseline The server record (initialValues), undefined before it loaded
	 * @param customFields The custom fields that hold changes
	 * @returns false without flowEngine; before the baseline and the default record loaded
	 *          only a custom field counts
	 * @see FormContextData.stagedDirty
	 */
	const getStagedDirty = useCallback(
		(
			staged: Record<string, unknown>,
			stagedModified: Record<string, boolean>,
			baseline: Record<string, unknown> | undefined,
			customFields: CustomDirtyFields,
		): boolean => {
			if (!flowEngine) return false;
			if (hasCustomDirty(customFields, true, true)) return true;
			if (!baseline || !defaultRecord) return false;
			const config: DirtyDetectionConfig = {
				ignoreFields: dirtyIgnoreFields,
				model,
				defaultRecord: defaultRecord[0],
				onlySubmitMountedBehaviour,
				onlySubmitMounted: id === null ? false : (onlySubmitMounted ?? false),
				alwaysSubmitFields,
				mountedFields: stagedModified,
			};
			return (
				toComparisonJson(normalizeValues(staged, config)) !==
				toComparisonJson(normalizeValues(baseline, config))
			);
		},
		[
			flowEngine,
			defaultRecord,
			dirtyIgnoreFields,
			model,
			onlySubmitMountedBehaviour,
			id,
			onlySubmitMounted,
			alwaysSubmitFields,
		],
	);
	/**
	 * @see FormContextData.stagedDirty
	 */
	const stagedDirty = useMemo(
		// the baseline and the custom fields are passed as the state, like for dirtyFields, so
		// that replacing them (after a save, a refetch, a custom field's change) recomputes it
		() =>
			getStagedDirty(
				valuesStaged,
				valuesStagedModified,
				initialValuesState,
				customDirtyFields,
			),
		[
			getStagedDirty,
			valuesStaged,
			valuesStagedModified,
			initialValuesState,
			customDirtyFields,
		],
	);

	// main form handling - dirty state events
	// dirty is derived from state, so a listener relying on the rendered flag only learns
	// about a change one render late. That's too late for "submit, then navigate away":
	// the form is clean the moment submit resolves, but React hasn't re-rendered yet.
	// So the last dispatched value is kept in a ref and compared against the freshly
	// computed one, which lets the form engine announce the change right when it happens.
	const dispatchedDirtyRef = useRef<FormDirtyEvent | null>(null);
	const dispatchDirtyEvent = useCallback(
		(dirty: boolean, stagedDirty: boolean) => {
			const dispatched = dispatchedDirtyRef.current;
			if (
				dispatched &&
				dispatched.dirty === dirty &&
				dispatched.stagedDirty === stagedDirty
			)
				return;
			const event: FormDirtyEvent = { dirty, stagedDirty };
			dispatchedDirtyRef.current = event;
			formEvents.dispatchEvent("dirty", event);
		},
		[formEvents],
	);
	/**
	 * Recomputes the dirty state (dirty and stagedDirty) from the refs and dispatches the
	 * dirty event if it changed
	 * @remarks Call this after synchronously mutating values/staged values/initial values, to
	 *          notify listeners without waiting for the re-render.
	 */
	const syncDirtyState = useCallback(() => {
		dispatchDirtyEvent(
			getDirty(getFormDirty(valuesRef.current)),
			getStagedDirty(
				valuesStagedRef.current,
				valuesStagedModifiedRef.current,
				getInitialValues(),
				getCustomDirtyFields(),
			),
		);
	}, [
		dispatchDirtyEvent,
		getDirty,
		getFormDirty,
		getStagedDirty,
		getInitialValues,
		getCustomDirtyFields,
	]);
	// catch-all for every dirty change that isn't announced by an explicit syncDirtyState
	useEffect(() => {
		dispatchDirtyEvent(dirty, stagedDirty);
	}, [dirty, stagedDirty, dispatchDirtyEvent]);
	// syncDirtyState changes with the dirty baseline (initial values, mounted fields, a flow
	// stage's alwaysSubmitFields), setCustomFieldDirty must not
	const syncDirtyStateRef = useRef(syncDirtyState);
	syncDirtyStateRef.current = syncDirtyState;
	/**
	 * @see FormContextData.setCustomFieldDirty
	 */
	const setCustomFieldDirty = useCallback(
		(field: string, dirty: boolean | "staged") => {
			setCustomDirtyFields((prev) => {
				const prevDirty = Object.prototype.hasOwnProperty.call(prev, field)
					? prev[field]
					: false;
				if (prevDirty === dirty) return prev; // no changes
				const next = { ...prev };
				if (dirty) next[field] = dirty;
				else delete next[field];
				return next;
			});
			// a custom field is the one dirty source the form engine doesn't compute itself,
			// so announce it here - a caller which clears its field and then navigates away
			// must not be stopped by the render which hasn't happened yet
			syncDirtyStateRef.current();
		},
		[setCustomDirtyFields],
	);
	/**
	 * @see FormContextData.setCustomFieldMounted
	 */
	const setCustomFieldMounted = useCallback(
		(field: string, mounted: boolean) => {
			setCustomUnmountedFields((prev) => {
				if (!!prev[field] === !mounted) return prev; // no changes
				const next = { ...prev };
				if (mounted) delete next[field];
				else next[field] = true;
				return next;
			});
			// announced right away, like a custom field's dirty state
			syncDirtyStateRef.current();
		},
		[setCustomUnmountedFields],
	);

	// main form handling - dispatch
	const alwaysWarnFields = useMemo(
		() =>
			(props.alwaysWarnFields ?? []).concat(
				flowEngineConfig.current.alwaysWarnFields ?? [],
			),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[props.alwaysSubmitFields, flowEngineConfig.current.alwaysWarnFields],
	);
	// the errors of entries that the fields' controls show but did not report as the value,
	// see FormContextData.setFieldEntryError
	const entryErrorsRef = useRef<Record<string, string>>({});
	const validateForm = useCallback(
		async (
			mode: "normal" | "hint" = "normal",
			valuesOverride?: Record<string, unknown>,
		) => {
			const values = valuesOverride ?? valuesRef.current;
			if (disableValidation) return {};

			let fieldsToValidate: string[] = Object.keys(model.fields);
			if (onlyValidateMounted || (mode === "hint" && onlyWarnMounted)) {
				fieldsToValidate = fieldsToValidate.filter(
					(field) =>
						(field in mountedFields && mountedFields[field]) ||
						alwaysSubmitFields.includes(field),
				);
			}
			if (mode === "hint" && onlyWarnChanged) {
				const [localData, remoteData] = getNormalizedData(values);
				fieldsToValidate = fieldsToValidate.filter(
					(field) =>
						alwaysWarnFields.includes(field) ||
						toComparisonJson(getValueByDot(field, localData)) !==
							toComparisonJson(getValueByDot(field, remoteData)),
				);
			}

			const errors = await model.validate(
				values,
				id ? "edit" : "create",
				fieldsToValidate,
				mode,
			);
			// the model judged the value the form holds, while the field shows another entry
			if (mode === "normal") Object.assign(errors, entryErrorsRef.current);
			await Promise.all(
				Object.entries(
					mode === "normal"
						? customValidationHandlers.current
						: customWarningHandlers.current,
				).map(async ([name, handler]) => {
					const customErrors = await handler();
					for (const key in customErrors) {
						if (!Object.prototype.hasOwnProperty.call(customErrors, key))
							continue;
						errors[name + "_" + key] = customErrors[key];
					}
				}),
			);
			return errors;
		},
		[
			disableValidation,
			model,
			onlyValidateMounted,
			onlyWarnMounted,
			onlyWarnChanged,
			id,
			mountedFields,
			alwaysSubmitFields,
			getNormalizedData,
			alwaysWarnFields,
		],
	);
	const validateField = useCallback(
		async (field: string, value?: unknown) => {
			const values =
				value !== undefined
					? deepAssign({}, valuesRef.current, dotToObject(field, value))
					: undefined;
			const errors = await validateForm("normal", values);
			const warnings = await validateForm("hint", values);
			setErrors(errors);
			setWarnings(warnings);
		},
		[validateForm],
	);
	const setFieldTouchedLite = useCallback(
		(field: string, newTouched = false) => {
			if (touchedRef.current[field] !== newTouched) {
				touchedRef.current = { ...touchedRef.current, [field]: newTouched };
				setTouched(touchedRef.current);
			}
		},
		[],
	);
	const setFieldTouched = useCallback(
		(field: string, newTouched = true, validate = false) => {
			setFieldTouchedLite(field, newTouched);
			if (validate) void validateField(field);
		},
		[setFieldTouchedLite, validateField],
	);
	// the latest validateField, so that setFieldEntryError stays the same function
	const validateFieldRef = useRef(validateField);
	validateFieldRef.current = validateField;
	// false once the Form unmounts, so a field going with it clears its entry error without
	// validating the form. A layout effect: true before the fields' controls report from their
	// effects, false before the fields clean theirs up
	const formMountedRef = useRef(false);
	useLayoutEffect(() => {
		formMountedRef.current = true;
		return () => {
			formMountedRef.current = false;
		};
	}, []);
	const setFieldEntryError = useCallback(
		(field: string, error: string | null) => {
			const prev = entryErrorsRef.current;
			if ((prev[field] ?? null) === (error || null)) return;
			const next = { ...prev };
			if (error) next[field] = error;
			else delete next[field];
			entryErrorsRef.current = next;
			if (formMountedRef.current) void validateFieldRef.current(field);
		},
		[],
	);
	const getFieldValue = useCallback((field: string): unknown => {
		return getValueByDot(field, valuesRef.current);
	}, []);
	const getFieldValues = useCallback((): Record<string, unknown> => {
		return valuesRef.current;
	}, []);

	const setFieldValue = useCallback(
		(
			field: string,
			value: unknown,
			validate = true,
			triggerOnChange = false, // default false to prevent recursion
		) => {
			if (triggerOnChange) {
				const fieldDef = model.fields[field];
				if (fieldDef.onChange) {
					value = fieldDef.onChange(value, model, setFieldValue, getFieldValue);
					if (value === undefined && process.env.NODE_ENV === "development") {
						// eslint-disable-next-line no-console
						console.error(
							`[Components-Care] [Form] onChange handler for field '${field}' returned undefined. Missing return?`,
						);
					}
				}
			}
			setFieldTouched(field, true, false);
			valuesRef.current = dotSet(field, valuesRef.current, value);
			setValues(valuesRef.current);
			if (validate) void validateField(field, value);
		},
		[setFieldTouched, validateField, model, getFieldValue],
	);
	const setFieldValueLite = useCallback(
		(field: string, value: unknown) => {
			setFieldTouchedLite(field, true);
			valuesRef.current = dotSet(field, valuesRef.current, value);
			setValues(valuesRef.current);
		},
		[setFieldTouchedLite],
	);
	const resetForm = useCallback(() => {
		if (!serverData || !serverData[0]) return;
		valuesRef.current = deepClone(serverData[0]);
		setValues(valuesRef.current);
		valuesStagedRef.current = deepClone(serverData[0]);
		setValuesStaged(valuesStagedRef.current);
		syncDirtyState();
	}, [serverData, syncDirtyState]);
	const handleBlur = useCallback(
		(evt: React.FocusEvent<HTMLInputElement & HTMLElement>) => {
			// an input's name and every element's id are "" when not set: an empty
			// value names nothing, so the search goes on to the next attribute and on
			// to the element that lost focus (e.g. the input inside a wrapper)
			const fieldName =
				evt.currentTarget?.name ||
				evt.currentTarget?.getAttribute("data-name") ||
				evt.currentTarget?.id ||
				evt.target?.name ||
				evt.target?.getAttribute("data-name") ||
				evt.target?.id;
			if (!fieldName) {
				// eslint-disable-next-line no-console
				console.error(
					"[Components-Care] [Form] Handling on blur event for element without name. Please set form name via one of these attributes: name, data-name or id",
					evt,
				);
				return;
			}
			setFieldTouched(fieldName);
		},
		[setFieldTouched],
	);

	// whether the form data was initialized from the current load. React may run the
	// init effect again without a new load and with all state kept (StrictMode when a
	// Suspense boundary shows the form again, Activity when it shows a hidden subtree):
	// that must keep what was entered, only the next load initializes again
	const initializedRef = useRef(false);
	// the server data the form data was last updated from. A re-run of the refetch effect
	// below with the same data (see initializedRef) has nothing to apply, and must not take
	// fields of a flow engine stage that is no longer mounted for unmodified ones
	const appliedServerDataRef = useRef<typeof serverData>(undefined);

	// the record the form data belongs to: its model, by query key (a model object created
	// again for the same data is the same model), and its id. Another record starts the form
	// over, as on a fresh mount: the page shows the loader for a render, so it is mounted
	// again, and the init effect below fills the form from the new record. The id a create
	// form is given for the record it has just saved is that same record
	const modelKey = useMemo(
		() => hashKey(model.getReactQueryKey(null, false)),
		[model],
	);
	const recordId = id || null;
	const [dataRecord, setDataRecord] = useState({ modelKey, id: recordId });
	const recordChanged =
		dataRecord.modelKey !== modelKey || dataRecord.id !== recordId;
	const recordSwitched =
		recordChanged &&
		!(
			dataRecord.modelKey === modelKey &&
			dataRecord.id === null &&
			recordId !== null &&
			values.id === recordId
		);
	useEffect(() => {
		if (!recordChanged) return;
		setDataRecord({ modelKey, id: recordId });
		if (!recordSwitched) return;
		initializedRef.current = false;
		prevServerDataRef.current = null;
		appliedServerDataRef.current = undefined;
		customFieldState.current = {};
		// the previous page has unmounted by now. What it left registered (the save or the
		// validation of a hidden control or nested form) belongs to the previous record; the
		// page mounted for the new record registers its own
		preSubmitHandlers.current = {};
		postSubmitHandlers.current = {};
		customValidationHandlers.current = {};
		customWarningHandlers.current = {};
		setCustomDirtyFields({});
		setCustomUnmountedFields({});
		setErrors({});
		setWarnings({});
		setUpdateError(null);
	}, [
		recordChanged,
		recordSwitched,
		modelKey,
		recordId,
		setCustomDirtyFields,
		setCustomUnmountedFields,
	]);

	// init data structs after a load, or after a switch to another record (which may be
	// cached, then nothing loads)
	useEffect(() => {
		if (isLoading) {
			initializedRef.current = false;
			return;
		}
		if (initializedRef.current || !serverData || !serverData[0]) return;
		initializedRef.current = true;

		valuesRef.current = deepClone(seedValues(serverData[0]));
		setValues(valuesRef.current);
		touchedRef.current = getDefaultTouched();
		setTouched(touchedRef.current);

		valuesStagedRef.current = deepClone(valuesRef.current);
		setValuesStaged(valuesStagedRef.current);
		valuesStagedModifiedRef.current = deepClone(touchedRef.current);
		setValuesStagedModified(valuesStagedModifiedRef.current);

		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isLoading, serverData]);

	// update data struct after background fetch
	useEffect(() => {
		if (isLoading || !serverData || !serverData[0]) return;
		if (appliedServerDataRef.current === serverData) return;
		appliedServerDataRef.current = serverData;
		const serverRecord = deepClone(serverData[0]);
		// the very first load is fully handled by the init effect above (including
		// initialRecord); only record the baseline so later refetches can diff
		if (!prevServerDataRef.current) {
			prevServerDataRef.current = serverRecord;
			return;
		}
		// a field the user has not changed takes the server's value as it is: an object value
		// is replaced, not merged into the old one, which would keep the keys the server
		// removed. dotSet copies the objects on a dotted field's path, so the fields next to
		// it keep their values
		const updateUnmodified = (
			data: Record<string, unknown>,
			modifiedValues: Record<string, boolean>,
		): Record<string, unknown> =>
			Object.entries(modifiedValues)
				.filter(
					([field, modified]) => !modified && dotInObject(field, serverRecord),
				)
				.reduce(
					(newValues, [field]) =>
						dotSet(
							field,
							newValues,
							deepClone(getValueByDot(field, serverRecord)),
						),
					data,
				);

		const combineModified = (
			...modified: Record<string, boolean>[]
		): Record<string, boolean> => {
			const arrays: [string, boolean][] = modified
				.map((t) => Object.entries(t))
				.flat();
			const fieldKeys = arrays.map((arr) => arr[0]);
			const combined = Object.fromEntries(
				fieldKeys.map((field) => [field, false]),
			);
			arrays.forEach(([field, isModified]) => {
				if (isModified) combined[field] = true;
			});
			return combined;
		};

		// decide which fields to update from server data based on per-field dirty
		// state (value differs from the previous server data), not touched state.
		// The staged values count wherever the flow's save sends them (the staged
		// modified fields), also when the stage that staged them is no longer shown
		const baseline = prevServerDataRef.current;
		const mainDirty = getDirtyFields(valuesRef.current, baseline);
		const stagedDirty = getDirtyFields(
			valuesStagedRef.current,
			baseline,
			flowEngine
				? combineModified(mountedFields, valuesStagedModifiedRef.current)
				: undefined,
		);

		valuesRef.current = updateUnmodified(
			valuesRef.current,
			flowEngine ? combineModified(stagedDirty, mainDirty) : mainDirty,
		);
		valuesStagedRef.current = updateUnmodified(
			valuesStagedRef.current,
			stagedDirty,
		);
		setValues(valuesRef.current);
		setValuesStaged(valuesStagedRef.current);
		prevServerDataRef.current = serverRecord;
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [serverData]);

	// main form - submit handler
	const submitForm = useCallback(
		async (
			params?: FormSubmitOptions | React.SyntheticEvent,
		): Promise<boolean> => {
			if (params && "nativeEvent" in params) params = undefined;
			if (!params) params = {};

			if (!serverData) throw new Error("serverData is null"); // should never happen
			if (!defaultRecord) throw new Error("default record is null"); // should never happen
			if (
				!getDirty(getFormDirty(valuesRef.current)) &&
				!flowEngine &&
				!params.ignoreDirtyCheck
			)
				return false; // when form isn't dirty we don't have to submit unless it's flow engine and nothing has changed yet (to trigger validations)

			// a nested form that has not loaded yet would be left out of the save, and the
			// user may be about to fill it in: the form saves once every nested form has loaded
			if (nestedLoadingRef.current.size > 0) {
				const refusal = new Error(t("backend-components.form.nested-loading"));
				setUpdateError(refusal);
				throw refusal;
			}

			if (preSubmit) {
				let cancelSubmit: boolean;
				try {
					cancelSubmit = await preSubmit({
						serverData: asModelRecord<M>(
							(serverData && serverData[0]) ?? valuesRef.current,
						),
						formData: asModelRecord<M>(valuesRef.current),
						submitOptions: params,
						deleteOnSubmit: !!deleteOnSubmit,
						setFieldValue,
					});
				} catch (e) {
					captureError(e, { source: "FormEngine.preSubmit" });
					// eslint-disable-next-line no-console
					console.error(
						"[Components-Care] [FormEngine] Pre-submit handler threw exception",
						e,
					);
					cancelSubmit = true;
				}
				if (cancelSubmit) {
					return false;
				}
			}
			setSubmittingForm(true);
			touchedRef.current = setAllTouched(touchedRef.current, true);
			setTouched(touchedRef.current);
			if (deleteOnSubmit) {
				try {
					const id = (valuesRef.current as Record<"id", string | null>).id;
					if (id) {
						setDeleted(true);
						await deleteRecord(id);
					}
					// the record is gone, so there is nothing left to save. Announce it before
					// handing over control, so onDeleted can navigate away without being blocked
					syncDirtyState();
					if (onDeleted) onDeleted(id);
				} catch (e) {
					setDeleted(false);
					if (e instanceof Error) {
						setUpdateError(e);
					}
					if (!nestedFormName)
						captureError(e, {
							source: "FormEngine.submitDelete",
							extra: { modelId: model.modelId, recordId: id },
						});
					throw e;
				} finally {
					setSubmittingForm(false);
					// whatever happened above (including the rollback in catch), listeners
					// leave this call knowing the real dirty state
					syncDirtyState();
				}
				return true;
			}

			let throwIsWarning = false;
			try {
				const validationHints = await validateForm("hint");
				setWarnings(validationHints);
				const validation = await validateForm("normal");
				setErrors(validation);
				if (!isObjectEmpty(validation)) {
					// noinspection ExceptionCaughtLocallyJS
					throw new ValidationError("error", validation);
				}

				if (
					!isObjectEmpty(validationHints) &&
					!params.ignoreWarnings &&
					!nestedFormName
				) {
					setSubmittingBlocked(true);
					const continueSubmit = await showConfirmDialogBool(pushDialog, {
						title: t("backend-components.form.submit-with-warnings.title"),
						message: (
							<Grid container spacing={2}>
								<Grid size={12}>
									{t("backend-components.form.submit-with-warnings.message")}
								</Grid>
								<Grid size={12}>
									<ul>
										{Object.entries(validationHints).map(([key, value]) => (
											<li key={key}>{value}</li>
										))}
									</ul>
								</Grid>
							</Grid>
						),
						textButtonYes: t(
							"backend-components.form.submit-with-warnings.yes",
						),
						textButtonNo: t("backend-components.form.submit-with-warnings.no"),
					});
					setSubmittingBlocked(false);
					if (!continueSubmit) {
						throwIsWarning = true;
						// noinspection ExceptionCaughtLocallyJS
						throw new ValidationError("warn", validationHints);
					}
				}

				await Promise.all(
					Object.values(preSubmitHandlers.current).map((handler) =>
						Promise.resolve(handler(id, params)),
					),
				);

				if (flowEngine) {
					// flow engine staged submit
					const updateData = getUpdateData(
						valuesRef.current,
						model,
						flowEngineConfig.current.onlySubmitMounted ?? true,
						flowEngineConfig.current.onlySubmitMountedBehaviour ??
							OnlySubmitMountedBehaviour.OMIT,
						alwaysSubmitFields,
						mountedFields,
						defaultRecord[0],
						id,
					);
					const originalStaged = deepClone(valuesStagedRef.current);
					for (const field in model.fields) {
						if (!dotInObject(field, updateData)) continue;
						const value = getValueByDot(field, updateData);
						valuesStagedRef.current = dotSet(
							field,
							valuesStagedRef.current,
							value,
						);
					}
					setValuesStaged(valuesStagedRef.current);
					valuesStagedModifiedRef.current = Object.fromEntries(
						Object.entries(valuesStagedModifiedRef.current).map(
							([key, modified]) => [
								key,
								modified ||
									!deepEqual(
										getValueByDot(key, originalStaged),
										getValueByDot(key, valuesStagedRef.current),
									),
							],
						),
					);
					setValuesStagedModified(valuesStagedModifiedRef.current);
					touchedRef.current = setAllTouched(touchedRef.current, false);
					setTouched(touchedRef.current);
					valuesRef.current = deepClone(valuesStagedRef.current);
					setValues(valuesRef.current);
				}

				if (!flowEngine || params.submitToServer) {
					const submitValues = valuesRef.current;
					const oldValues = serverData[0];

					const result = await updateData(
						getUpdateData(
							flowEngine ? valuesStagedRef.current : valuesRef.current,
							model,
							flowEngine && id === null ? false : (onlySubmitMounted ?? false),
							onlySubmitMountedBehaviour,
							alwaysSubmitFields,
							flowEngine ? valuesStagedModifiedRef.current : mountedFields,
							defaultRecord[0],
							id,
						),
					);

					const newValues = deepClone(result[0]);
					valuesRef.current = newValues;
					valuesStagedRef.current = deepClone(result[0]);
					setInitialValues(deepClone(result[0]));

					touchedRef.current = setAllTouched(touchedRef.current, false);
					setTouched(touchedRef.current);
					valuesStagedModifiedRef.current = setAllTouched(
						valuesStagedModifiedRef.current,
						false,
					);
					setValuesStagedModified(valuesStagedModifiedRef.current);

					// like the values of unmounted model fields, the custom fields of unmounted
					// controls are left out while onlySubmitMounted is on
					const leftOut = getLeftOutCustomFields();
					const customDirty = getCustomDirtyFields();
					await Promise.all(
						Object.entries(postSubmitHandlers.current)
							.filter(
								([field]) =>
									!isCustomFieldLeftOut(
										field,
										customDirty[field],
										!!flowEngine,
										leftOut,
									),
							)
							.map(([, handler]) =>
								Promise.resolve(
									handler((newValues as Record<"id", string>).id, params),
								),
							),
					);

					// re-render after post submit handler, this way we avoid mounting new components before the form is fully saved
					setValues(valuesRef.current);
					setValuesStaged(valuesStagedRef.current);
					// the record was saved, so its model fields are clean again. Announce it once
					// the post submit handlers have had their say, and before onSubmit, so it
					// (and the caller awaiting submit) can navigate away without hitting the
					// dirty guard. A custom dirty field counts until its control clears it; one
					// that does so in an effect catches up only once the save has rendered
					syncDirtyState();

					if (onSubmit) {
						const interactive =
							typeof onSubmitUserInteractive === "function"
								? onSubmitUserInteractive(
										asModelRecord<M>(newValues),
										asModelRecord<M>(submitValues),
										asModelRecord<M>(oldValues),
									)
								: onSubmitUserInteractive;
						if (interactive) setSubmittingForm(false);
						await onSubmit(
							asModelRecord<M>(newValues),
							asModelRecord<M>(submitValues),
							asModelRecord<M>(oldValues),
						);
						// setSubmittingForm(true); // disabled because this is the last thing that happens in this handler
					}
				}
			} catch (e) {
				// don't use this for validation errors
				if (!throwIsWarning) setUpdateError(e as Error);
				// nested forms rethrow into the parent form's submit, which reports it there, so
				// reporting here as well would report the same error twice
				// note: ValidationErrors (including the "warn" one thrown when the user declines the
				// warnings dialog) are not reported, see DefaultUnreportedErrorNames
				if (!nestedFormName)
					captureError(e, {
						source: "FormEngine.submit",
						extra: { modelId: model.modelId, recordId: id },
					});
				throw e;
			} finally {
				setSubmittingForm(false);
				// catch-all for the paths which don't announce themselves, e.g. a flow
				// engine stage which only staged its values
				syncDirtyState();
			}
			return true;
		},
		[
			serverData,
			defaultRecord,
			getDirty,
			getFormDirty,
			flowEngine,
			preSubmit,
			deleteOnSubmit,
			setFieldValue,
			onDeleted,
			deleteRecord,
			validateForm,
			nestedFormName,
			pushDialog,
			t,
			id,
			model,
			alwaysSubmitFields,
			mountedFields,
			updateData,
			onlySubmitMounted,
			onlySubmitMountedBehaviour,
			getLeftOutCustomFields,
			getCustomDirtyFields,
			setInitialValues,
			setDeleted,
			syncDirtyState,
			onSubmit,
			onSubmitUserInteractive,
		],
	);
	const submitFormRef = useRef<typeof submitForm>(submitForm);
	submitFormRef.current = submitForm;
	const submitFormReferenced: typeof submitForm = useCallback(
		(p1: Parameters<typeof submitForm>[0]) => {
			return submitFormRef.current(p1);
		},
		[],
	);

	const safeSubmitForm = useCallback(
		async (
			params?: FormSubmitOptions | React.SyntheticEvent,
		): Promise<boolean> => {
			try {
				await submitFormRef.current(params);
				return true;
			} catch {
				// ignore, shown to user via ErrorComponent and reported via captureError in submitForm
				return false;
			}
		},
		[],
	);

	const handleSubmit = useCallback(
		async (evt: FormEvent<HTMLFormElement>) => {
			evt.preventDefault();
			evt.stopPropagation();
			await safeSubmitForm();
		},
		[safeSubmitForm],
	);

	// nested forms
	const parentFormContext = useContext(FormContext);
	if (nestedFormName && !parentFormContext)
		throw new Error("Nested form mode wanted, but no parent context found");

	// nested forms - loading
	useEffect(() => {
		if (!parentFormContext || !nestedFormName) return;
		const state =
			parentFormContext.getCustomState<FormNestedState>(nestedFormName);
		if (!state) return;
		if (!isObjectEmpty(state.values)) {
			valuesRef.current = state.values;
			setValues(state.values);
			setErrors(state.errors);
			setWarnings(state.warnings);
			setTouched(state.touched);
		}
		if (!isObjectEmpty(state.valuesStaged)) {
			valuesStagedRef.current = state.valuesStaged;
			setValuesStaged(state.valuesStaged);
			valuesStagedModifiedRef.current = state.valuesStagedModified;
			setValuesStagedModified(state.valuesStagedModified);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// nested forms - saving
	useEffect(() => {
		if (!parentFormContext || !nestedFormName) return;
		parentFormContext.setCustomState<FormNestedState>(nestedFormName, () => ({
			values,
			errors,
			warnings,
			touched,
			valuesStaged,
			valuesStagedModified,
		}));

		return () => {
			// clear nested state if record was deleted
			if (!deleted) return;
			parentFormContext.setCustomState<FormNestedState>(
				nestedFormName,
				() => undefined,
			);
		};

		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [
		values,
		errors,
		warnings,
		touched,
		parentFormContext?.setCustomState,
		nestedFormName,
		deleted,
	]);

	// nested forms - staged by the parent's flow
	/**
	 * Has a submit of the parent's flow staged this form's edits since the form mounted?
	 * @remarks Set by every submit of a flow parent (goToStage makes one before it changes
	 *          the stage), as it stages the values of the shown stage; cleared once this form
	 *          saved
	 */
	const nestedStagedRef = useRef(false);
	/**
	 * What becomes of this form's edits when it unmounts, as of the latest render
	 * @returns "staged": they wait for the save of the parent's flow, which staged them (its
	 *          stage was left). "dropped": they are neither counted nor saved (the parent's
	 *          onlySubmitMounted, onlySubmitNestedIfMounted, disableNestedSubmit). "kept": they
	 *          keep the parent dirty and are saved by its save.
	 * @see FormProps.nestedFormName
	 */
	const nestedLeftOnUnmount = (): "staged" | "dropped" | "kept" => {
		if (disableNestedSubmit || onlySubmitNestedIfMounted) return "dropped";
		if (parentFormContext?.flowEngine && nestedStagedRef.current && dirty)
			return "staged";
		return parentFormContext?.onlySubmitMounted ? "dropped" : "kept";
	};
	// read when the form unmounts, which renders nothing more
	const nestedLeftOnUnmountRef = useRef(nestedLeftOnUnmount);
	nestedLeftOnUnmountRef.current = nestedLeftOnUnmount;

	// nested forms - dirty state
	useEffect(() => {
		if (!parentFormContext || !nestedFormName) return;
		// a nested form the parent doesn't submit has nothing the parent's save could save
		parentFormContext.setCustomFieldDirty(
			nestedFormName,
			dirty && !disableNestedSubmit,
		);
		// parentFormContext omitted from deps: its identity changes often (formContextData useMemo), but setCustomFieldDirty is stable
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [dirty, disableNestedSubmit, nestedFormName]);
	// what the form's unmount leaves of its dirty state, in one call: staged edits move from
	// the parent's dirty to its stagedDirty without the parent looking clean in between
	useEffect(() => {
		if (!parentFormContext || !nestedFormName) return;
		const { setCustomFieldDirty } = parentFormContext;
		return () => {
			const left = nestedLeftOnUnmountRef.current();
			if (left === "staged") setCustomFieldDirty(nestedFormName, "staged");
			else if (left === "dropped") setCustomFieldDirty(nestedFormName, false);
		};
		// setCustomFieldDirty is stable, see above
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [nestedFormName]);

	// nested forms - submitting blocker
	useEffect(() => {
		if (!parentFormContext || !nestedFormName || !submittingBlocked) return;

		parentFormContext.addSubmittingBlocker(nestedFormName);
		return () => {
			parentFormContext.removeSubmittingBlocker(nestedFormName);
		};
	}, [nestedFormName, parentFormContext, submittingBlocked]);

	// nested forms - validation and submit hook
	// a nested form takes part in the parent's validation, warnings and save once its record
	// has loaded. Before that (still loading, or the load failed) it has nothing to validate
	// or save, and its handlers would fail the parent's save for want of a record
	const nestedRecordLoaded = !!serverData && !!defaultRecord;
	// until then the parent does not save (FormContextData.nestedFormsLoading), nor while a
	// form nested in this one loads, whose save this one's runs. A load that failed holds
	// nothing up: the form shows the error and has nothing to save
	const nestedLoading =
		!error &&
		!defaultRecordError &&
		(!nestedRecordLoaded || nestedFormsLoading);
	useEffect(() => {
		if (!parentFormContext || !nestedFormName) return;
		if (disableNestedSubmit || !nestedLoading) return;
		const { setNestedFormLoading } = parentFormContext;
		setNestedFormLoading(nestedFormName, true);
		return () => setNestedFormLoading(nestedFormName, false);
		// parentFormContext omitted from deps: its identity changes often, but
		// setNestedFormLoading is stable
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [nestedLoading, disableNestedSubmit, nestedFormName]);
	// whether the handlers in the parent are this form's, registered for a loaded record
	const nestedRegisteredRef = useRef(false);
	useEffect(() => {
		if (!parentFormContext || !nestedFormName) return;
		if (!nestedRecordLoaded) {
			// this form's handlers belong to the record it showed before switching to one that
			// has not loaded. Handlers an earlier mount of the form left (its edits, which the
			// parent saves) stay until this one has loaded and replaces them
			if (nestedRegisteredRef.current) {
				nestedRegisteredRef.current = false;
				parentFormContext.removeCustomValidationHandler(nestedFormName);
				parentFormContext.removeCustomWarningHandler(nestedFormName);
				parentFormContext.removePreSubmitHandler(nestedFormName);
				parentFormContext.removePostSubmitHandler(nestedFormName);
			}
			return;
		}
		nestedRegisteredRef.current = true;
		const validateNestedForm = () => {
			touchedRef.current = setAllTouched(touchedRef.current, true);
			setTouched(touchedRef.current);
			return validateForm("normal");
		};
		const validateNestedFormWarn = () => {
			touchedRef.current = setAllTouched(touchedRef.current, true);
			setTouched(touchedRef.current);
			return validateForm("hint");
		};
		const submitNestedForm = async (
			id: string | null,
			params: FormSubmitOptions,
		) => {
			if (nestedFormPreSubmitHandler) {
				await nestedFormPreSubmitHandler(
					id,
					formModel,
					getFieldValue as FormContextData<M>["getFieldValue"],
					setFieldValueLite,
				);
			}
			await submitForm(params);
			nestedStagedRef.current = false;
			parentFormContext.setCustomFieldDirty(nestedFormName, false);
		};
		const flowParent = parentFormContext.flowEngine;
		const preSubmitNestedForm = async (
			id: string | null,
			params: FormSubmitOptions,
		) => {
			if (flowParent) {
				// a submit of the parent's flow stages the values of the shown stage, and this
				// form's edits with them. One that only stages sends nothing: the edits wait
				// for the flow's save
				nestedStagedRef.current = true;
				if (!params.submitToServer) return;
			}
			if (nestedSubmitBeforeParent) await submitNestedForm(id, params);
		};
		const hasPreSubmitHandler = nestedSubmitBeforeParent || flowParent;

		if (!disableNestedSubmit) {
			parentFormContext.setCustomValidationHandler(
				nestedFormName,
				validateNestedForm,
			);
			parentFormContext.setCustomWarningHandler(
				nestedFormName,
				validateNestedFormWarn,
			);
			if (hasPreSubmitHandler) {
				parentFormContext.setPreSubmitHandler(
					nestedFormName,
					preSubmitNestedForm,
				);
			}
			if (!nestedSubmitBeforeParent) {
				parentFormContext.setPostSubmitHandler(
					nestedFormName,
					submitNestedForm,
				);
			}
		}
		return () => {
			if (
				parentFormContext.onlyValidateMounted ||
				onlySubmitNestedIfMounted ||
				disableValidation ||
				disableNestedSubmit
			) {
				parentFormContext.removeCustomValidationHandler(nestedFormName);
				parentFormContext.removeCustomWarningHandler(nestedFormName);
			}
			// staged edits are saved by the flow's save, also once the form unmounted
			if (
				nestedLeftOnUnmountRef.current() !== "staged" &&
				(parentFormContext.onlySubmitMounted ||
					onlySubmitNestedIfMounted ||
					disableNestedSubmit)
			) {
				if (hasPreSubmitHandler) {
					parentFormContext.removePreSubmitHandler(nestedFormName);
				}
				if (!nestedSubmitBeforeParent) {
					parentFormContext.removePostSubmitHandler(nestedFormName);
				}
			}
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [
		parentFormContext?.setCustomValidationHandler,
		parentFormContext?.setCustomWarningHandler,
		parentFormContext?.onlyValidateMounted,
		parentFormContext?.onlySubmitMounted,
		parentFormContext?.flowEngine,
		parentFormContext?.setCustomFieldDirty,
		nestedRecordLoaded,
		validateForm,
		disableValidation,
		nestedFormPreSubmitHandler,
		submitForm,
		nestedFormName,
		disableNestedSubmit,
		nestedSubmitBeforeParent,
		onlySubmitNestedIfMounted,
	]);

	// Debug Helper (for React Devtools)
	const debugDirty = useCallback(
		(onlyDirty?: boolean) => {
			/* eslint-disable no-console */
			if (!serverData) {
				console.log("Can't determine Dirty State, No server data present");
				return;
			}
			if (!defaultRecord) {
				console.log("Can't determine Dirty State, No default data present");
				return;
			}
			// normalize data
			const [localData, remoteData] = getNormalizedData();

			console.log("Form Dirty Flag State:");
			console.log(
				"Form Dirty State (exact):",
				toComparisonJson(localData) !== toComparisonJson(remoteData),
			);
			console.log(
				"Form Dirty State:",
				toComparisonJson(localData) !== toComparisonJson(remoteData),
			);
			console.log(
				"Custom Dirty State:",
				hasCustomDirty(
					getCustomDirtyFields(),
					!!flowEngine,
					false,
					getLeftOutCustomFields(),
				),
			);
			console.log("Custom Dirty Fields:", getCustomDirtyFields());
			console.log("Custom Unmounted Fields:", getCustomUnmountedFields());
			console.log(
				"Staged Dirty State:",
				getStagedDirty(
					valuesStagedRef.current,
					valuesStagedModifiedRef.current,
					getInitialValues(),
					getCustomDirtyFields(),
				),
			);

			console.log("Server Data:", remoteData);
			console.log("Form Data:", localData);
			console.log("Staged Data:", valuesStagedRef.current);

			const dirtyFields = getDirtyFields(valuesRef.current);
			Object.keys(model.fields).forEach((key) => {
				const server: unknown = getValueByDot(key, remoteData);
				const form = getValueByDot(key, localData);
				const dirty = dirtyFields[key];
				if (onlyDirty && !dirty) return;
				console.log(
					"Dirty[",
					key,
					"]: ByRef:",
					server !== form,
					"ByJSON:",
					dirty,
					"Value Server:",
					server,
					"Value Form:",
					form,
				);
			});
			/* eslint-enable no-console */
		},
		[
			serverData,
			defaultRecord,
			getNormalizedData,
			getDirtyFields,
			getCustomDirtyFields,
			getLeftOutCustomFields,
			getCustomUnmountedFields,
			flowEngine,
			getStagedDirty,
			getInitialValues,
			model.fields,
		],
	);
	useDevKeybinds(
		useMemo(() => ({ "ccform dirty?": () => debugDirty(true) }), [debugDirty]),
	);

	// the leave guard which the form pages switch on. The Form holds it, so it lasts as long
	// as the changes do, also while no form page is mounted (one in a routed tab panel when
	// another tab is open). A save makes the form read-only too, but its changes are unsaved
	// until it succeeds, so only a form which is read-only for another reason goes unguarded.
	// The changes are the shown values and, in flow mode, the staged ones.
	const pageGuard = useFormPageGuard({
		readOnlyBesidesSaving: Object.keys(readOnlyReasons).some(
			(reason) => reason !== FORM_SUBMITTING_READ_ONLY_REASON,
		),
		unsaved: dirty || stagedDirty,
		addEventListener: formEvents.addEventListener,
		removeEventListener: formEvents.removeEventListener,
	});
	// the customProps as the Form hands them on: a goBack in them asks "Leave form page?"
	// first while a form page guards the form, wherever it is called from
	const pageCustomProps = useConfirmingCustomProps(customProps, pageGuard);

	// context and rendering
	const Children = useMemo(() => React.memo(children), [children]);
	const setError = useCallback(
		(error: Error) => {
			setUpdateError(error);
		},
		[setUpdateError],
	);

	const formContextData: FormContextData<ModelUnknown> = useMemo(
		() => ({
			id,
			model,
			errorComponent: ErrorComponent,
			relations: serverData && serverData[1] ? serverData[1] : {},
			setError,
			markFieldMounted,
			setCustomFieldDirty,
			setCustomFieldMounted,
			dirty,
			stagedDirty,
			dirtyFields,
			showDirtyState: !!showDirtyState,
			getCustomState,
			setCustomState,
			hasCustomState,
			setPreSubmitHandler,
			removePreSubmitHandler,
			setPostSubmitHandler,
			removePostSubmitHandler,
			setCustomValidationHandler,
			removeCustomValidationHandler,
			setCustomWarningHandler,
			removeCustomWarningHandler,
			setCustomReadOnly,
			removeCustomReadOnly,
			addEventListener: formEvents.addEventListener,
			removeEventListener: formEvents.removeEventListener,
			onlySubmitMounted: !!onlySubmitMounted,
			onlySubmitMountedBehaviour,
			onlyValidateMounted: !!onlyValidateMounted,
			onlyWarnMounted: !!onlyWarnMounted,
			onlyWarnChanged: !!onlyWarnChanged,
			submitting,
			addBusyReason,
			removeBusyReason,
			addSubmittingBlocker,
			removeSubmittingBlocker,
			nestedFormsLoading,
			setNestedFormLoading,
			submit: submitFormReferenced,
			safeSubmit: safeSubmitForm,
			deleteOnSubmit: !!deleteOnSubmit,
			values,
			initialValues: initialValuesState ?? {},
			touched,
			errors,
			warnings,
			setFieldValue,
			setFieldValueLite,
			setFieldTouchedLite,
			getFieldValue,
			getFieldValues,
			handleBlur,
			setFieldTouched,
			resetForm,
			refetchForm: refetch,
			validateForm,
			parentFormContext: nestedFormName ? parentFormContext : null,
			customProps: pageCustomProps,
			readOnly: readOnly,
			readOnlyReason: readOnlyReasons[0],
			readOnlyReasons: readOnlyReasons,
			flowEngine: !!flowEngine,
			flowEngineConfig,
			setFieldEntryError,
		}),
		[
			id,
			model,
			ErrorComponent,
			serverData,
			setError,
			markFieldMounted,
			setCustomFieldDirty,
			setCustomFieldMounted,
			dirty,
			stagedDirty,
			dirtyFields,
			showDirtyState,
			getCustomState,
			setCustomState,
			hasCustomState,
			setPreSubmitHandler,
			removePreSubmitHandler,
			setPostSubmitHandler,
			removePostSubmitHandler,
			setCustomValidationHandler,
			removeCustomValidationHandler,
			setCustomWarningHandler,
			removeCustomWarningHandler,
			setCustomReadOnly,
			removeCustomReadOnly,
			formEvents,
			onlySubmitMounted,
			onlySubmitMountedBehaviour,
			onlyValidateMounted,
			onlyWarnMounted,
			onlyWarnChanged,
			submitting,
			addBusyReason,
			removeBusyReason,
			addSubmittingBlocker,
			removeSubmittingBlocker,
			nestedFormsLoading,
			setNestedFormLoading,
			submitFormReferenced,
			safeSubmitForm,
			deleteOnSubmit,
			values,
			initialValuesState,
			touched,
			errors,
			warnings,
			setFieldValue,
			setFieldValueLite,
			setFieldTouchedLite,
			getFieldValue,
			getFieldValues,
			handleBlur,
			setFieldTouched,
			resetForm,
			refetch,
			validateForm,
			nestedFormName,
			parentFormContext,
			pageCustomProps,
			readOnly,
			readOnlyReasons,
			flowEngine,
			setFieldEntryError,
		],
	);

	const formContextDataLite: FormContextDataLite<ModelUnknown> = useMemo(
		() => ({
			id,
			model,
			customProps: pageCustomProps,
			errorComponent: ErrorComponent,
			onlySubmitMounted: !!onlySubmitMounted,
			onlyValidateMounted: !!onlyValidateMounted,
			onlyWarnMounted: !!onlyWarnMounted,
			onlyWarnChanged: !!onlyWarnChanged,
			readOnly: readOnly,
			readOnlyReason: readOnlyReasons[0],
			readOnlyReasons: readOnlyReasons,
			initialValues: initialValuesState ?? {},
			getFieldValue,
			getFieldValues,
			setFieldValueLite,
			setFieldTouchedLite,
			setCustomReadOnly,
			removeCustomReadOnly,
			setCustomValidationHandler,
			removeCustomValidationHandler,
			setCustomWarningHandler,
			removeCustomWarningHandler,
			setPreSubmitHandler,
			removePreSubmitHandler,
			setPostSubmitHandler,
			removePostSubmitHandler,
			getCustomState,
			setCustomState,
			hasCustomState,
			setCustomFieldDirty,
			setCustomFieldMounted,
			addEventListener: formEvents.addEventListener,
			removeEventListener: formEvents.removeEventListener,
			flowEngine: !!flowEngine,
			submit: submitFormReferenced,
			safeSubmit: safeSubmitForm,
			submitting,
			nestedFormsLoading,
			dirty,
			stagedDirty,
			showDirtyState: !!showDirtyState,
			flowEngineConfig,
			refetchForm: refetch,
			setFieldEntryError,
		}),
		[
			id,
			model,
			pageCustomProps,
			ErrorComponent,
			onlySubmitMounted,
			onlyValidateMounted,
			onlyWarnMounted,
			onlyWarnChanged,
			readOnly,
			readOnlyReasons,
			initialValuesState,
			getFieldValue,
			getFieldValues,
			setFieldValueLite,
			setFieldTouchedLite,
			setCustomReadOnly,
			removeCustomReadOnly,
			setCustomValidationHandler,
			removeCustomValidationHandler,
			setCustomWarningHandler,
			removeCustomWarningHandler,
			setPreSubmitHandler,
			removePreSubmitHandler,
			setPostSubmitHandler,
			removePostSubmitHandler,
			getCustomState,
			setCustomState,
			hasCustomState,
			setCustomFieldDirty,
			setCustomFieldMounted,
			formEvents,
			flowEngine,
			submitFormReferenced,
			safeSubmitForm,
			submitting,
			nestedFormsLoading,
			dirty,
			stagedDirty,
			showDirtyState,
			refetch,
			setFieldEntryError,
		],
	);

	if (error) {
		if (ErrorRenderer)
			return <ErrorRenderer customProps={pageCustomProps} error={error} />;
		return <Typography color={"error"}>{error.message}</Typography>;
	}
	if (
		isLoading ||
		isDefaultRecordLoading ||
		isObjectEmpty(values) ||
		recordSwitched
	) {
		return <Loader />;
	}

	const displayError: Error | ValidationError | null =
		defaultRecordError || updateError;

	if (!serverData || serverData.length !== 2 || isObjectEmpty(serverData[0])) {
		// eslint-disable-next-line no-console
		console.error(
			"[Components-Care] [FormEngine] Data is faulty",
			serverData ? JSON.stringify(serverData, undefined, 4) : null,
		);
		throw new Error("Data is not present, this should never happen");
	}

	// rendered in an UnroutedScope: with disableRouting the URL belongs to the page around
	// the Form, so routed tabs in it keep their tab in state
	const innerForm = () => (
		// always set, even when nothing is marked: that is what keeps a nested form from
		// inheriting the marks of the form around it
		<DirtyStateContext.Provider
			value={showDirtyState ? dirtyFields : NO_DIRTY_STATE}
		>
			{displayError && !nestedFormName && (
				<ErrorComponent error={displayError} />
			)}
			{isLoading ? (
				<div style={loaderContainerStyles}>
					<Loader />
				</div>
			) : (
				<FormPageGuardContext.Provider value={pageGuard}>
					<Children
						isSubmitting={submitting}
						values={
							props.renderConditionally ? asModelRecord<M>(values) : undefined
						}
						submit={submitForm}
						safeSubmit={safeSubmitForm}
						reset={resetForm}
						dirty={dirty}
						stagedDirty={stagedDirty}
						id={id}
						customProps={pageCustomProps}
						disableRouting={!!props.disableRouting}
					/>
				</FormPageGuardContext.Provider>
			)}
		</DirtyStateContext.Provider>
	);

	return (
		<FormContextLite.Provider value={formContextDataLite}>
			<FormContext.Provider value={formContextData}>
				{!parentFormContext && !renderFormAsDiv ? (
					<StyledForm
						onSubmit={handleSubmit}
						className={formClass}
						aria-busy={submitting || undefined}
						data-form-submitting={submitting}
						data-form-dirty={dirty}
						data-form-recordid={id}
						data-form-modelid={model.modelId}
					>
						<UnroutedScope active={!!props.disableRouting}>
							{innerForm()}
						</UnroutedScope>
					</StyledForm>
				) : (
					<StyledFormDiv
						className={formClass}
						aria-busy={submitting || undefined}
						data-form-submitting={submitting}
						data-form-dirty={dirty}
						data-form-recordid={id}
						data-form-modelid={model.modelId}
					>
						<UnroutedScope active={!!props.disableRouting}>
							{innerForm()}
						</UnroutedScope>
					</StyledFormDiv>
				)}
			</FormContext.Provider>
		</FormContextLite.Provider>
	);
};

export default React.memo(Form) as typeof Form;
