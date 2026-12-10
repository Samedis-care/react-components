import type { ModelFieldName, ModelUnknown } from "./Model";
import type Visibility from "./Visibility";
import type React from "react";
import { FormContextData } from "../../backend-components";

export interface RenderParams<T> {
	/**
	 * The field the value belongs to
	 */
	field: ModelFieldName;
	/**
	 * The id of the field's control
	 * @remarks Set by `FormField`: its `id` prop, else an id generated for the field, unique
	 *          in the document. Give it to the element the user operates — the input, the
	 *          checkbox, the group of a radio field or of several inputs — so labels and
	 *          links can point to it.
	 *          undefined where there is no form behind the control (data grid cells, import
	 *          previews).
	 */
	id?: string;
	/**
	 * The id to give the element that shows `errorMsg` or `warningMsg`
	 * @remarks Set by `FormField` (`<id>-message`). undefined where there is no form behind
	 *          the control.
	 */
	messageId?: string;
	/**
	 * The control's `aria-describedby`: ids separated by spaces
	 * @remarks The ids of `FormField`'s `aria-describedby`, followed by `messageId` while
	 *          `errorMsg` or `warningMsg` is shown, so a screen reader reads the message when
	 *          the user reaches the control. Give it to the element that gets `id`.
	 *          undefined when nothing describes the control.
	 */
	describedBy?: string;
	/**
	 * The value to render
	 */
	value: T;
	/**
	 * The initial value (server side value)
	 * @remarks In a form, the field's value in the form's initial values (the record as
	 *          loaded or last saved), read like `value` (dot notation for nested fields);
	 *          what the user types does not change it.
	 */
	initialValue: T;
	/**
	 * The label of the field
	 */
	label: string;
	/**
	 * The accessible name of a control rendered in a data grid cell: the field's label
	 * and the row's label, e.g. "Active, example.com"
	 * @remarks Set for a field edited in its cell by `InlineEditCell` (components-care's
	 *          data grids), from the row's label (`DataGridProps.getRowLabel`), so that a
	 *          screen reader user can tell which row the control edits; a control in a
	 *          grid cell has no label element to point at it. In the grid branch give it
	 *          to the control as its `aria-label`, falling back to `label`
	 *          (`gridCellLabel ?? label`). undefined where there is no grid row behind
	 *          the control (forms, import previews) and for a field shown read-only in
	 *          the cell: then the control is named by `label` as usual.
	 */
	gridCellLabel?: string;
	/**
	 * Has the field been touched before?
	 */
	touched: boolean;
	/**
	 * Should the field be marked as modified?
	 * @remarks Display state rather than a diff of its own, and false unless the
	 *          application asked for the marker: with `FormProps.showDirtyState` this is
	 *          the form engine's per-field dirty state, which is independent of touched —
	 *          a value set programmatically is dirty without the user ever having focused
	 *          the field — and a `DirtyStateProvider` can set it to whatever the
	 *          application means by modified instead. Always false where there is no form
	 *          behind the control (data grid cells, import previews).
	 */
	dirty: boolean;
	/**
	 * Should the control take the focus as it mounts?
	 * @remarks Set by `FormField`'s `autoFocus` prop, and true only while the field
	 *          mounts: it turns false right after, so a control that remounts its input
	 *          later does not take the focus again. Hand it to the control's own
	 *          `autoFocus` in the editable branch, after any spread options, and render
	 *          that input right away. A control with several inputs gives it to the one
	 *          where typing starts, e.g. the empty entry at the end of a list. Always
	 *          false where there is no form behind the control (data grid cells, import
	 *          previews).
	 */
	autoFocus: boolean;
	/**
	 * The visibility to render the value at
	 */
	visibility: Visibility;
	/**
	 * The onChange handler for editable input fields
	 */
	handleChange: (field: ModelFieldName, value: T) => void;
	/**
	 * The onBlur handler for editable input fields
	 */
	handleBlur: React.FocusEventHandler<HTMLElement>;
	/**
	 * The error message or null if no error
	 * @remarks While it is set, mark the control invalid: `error` on a MUI input or
	 *          selector, which sets `aria-invalid` itself, else `aria-invalid` on the
	 *          control, or on each input of a group that cannot take it (a fieldset).
	 *          Render the message in the element with `messageId`.
	 */
	errorMsg: string | null;
	/**
	 * The warning/hint or null if no warning/hint
	 * @remarks Shown where `errorMsg` is when there is no error, in the element with
	 *          `messageId`; a warning does not make the control invalid.
	 */
	warningMsg: string | null;
	/**
	 * Function to set a new global form error
	 * @param error The error to display
	 */
	setError: (error: Error) => void;
	/**
	 * Sets a field as touched (useful for forcing revalidation)
	 * @param field The field to set touched
	 * @param touched The new touched state
	 * @param validate Should revalidate?
	 */
	setFieldTouched: (
		field: ModelFieldName,
		touched?: boolean,
		validate?: boolean,
	) => void;
	/**
	 * Set a field value
	 * @see FormContextData.setFieldValue
	 */
	setFieldValue: FormContextData<ModelUnknown>["setFieldValue"];
	/**
	 * Sets or clears the error of an entry the control shows but does not report as the
	 * value, such as a date its picker rejects or text a number field flags as no number
	 * @param error What is wrong with the entry, e.g. "Please enter a valid date"; null once
	 *              the control shows a valid entry or has reported it with `handleChange`
	 * @remarks Set by `FormField`, for this field and form: the form refuses its save with
	 *          the error and shows it as the field's `errorMsg` once the field is touched,
	 *          until it is cleared or the field unmounts (see
	 *          `FormContextData.setFieldEntryError`). Call it from the control's `onError`,
	 *          not from render: setting it validates the form. Keep the error here, not on
	 *          the type, whose instance every form of a model shares. undefined where there
	 *          is no form behind the control (data grid cells, import previews).
	 */
	setEntryError?: (error: string | null) => void;
	/**
	 * If the given field has a relation and relation data was fetched while loading the form it can be accessed using this field
	 */
	relationData?: Record<ModelFieldName, unknown>[];
	/**
	 * The reference model from the model field definition
	 */
	relationModel?: ModelUnknown;
	/**
	 * Record values
	 * @remarks Not always updated! Configure TypeSettings.updateHooks for your type
	 */
	values: Record<string, unknown>;
}

export default RenderParams;
