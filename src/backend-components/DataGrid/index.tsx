import React, { useCallback, useMemo, useState } from "react";
import DataGrid, {
	DataGridData,
	DataGridDispatch,
	DataGridFilterParameters,
	IDataGridLoadDataParameters,
	DataGridProps,
	DataGridRowData,
	DataGridSelectionDetails,
	IDataGridAddButton,
} from "../../standalone/DataGrid/DataGrid";
import {
	ModelRecord,
	ModelUnknown,
	useModelDeleteAdvanced,
	useModelDeleteMultiple,
} from "../../backend-integration/Model/Model";
import { useDialogContext } from "../../framework/DialogContextProvider";
import { useToastContext } from "../../framework/ToastContextProvider";
import { ErrorDialog, showConfirmDialog } from "../../non-standalone/Dialog";
import useCCTranslations from "../../utils/useCCTranslations";
import { dotToObject, getValueByDot } from "../../utils/dotUtils";
import deepAssign from "../../utils/deepAssign";
import deepClone from "../../utils/deepClone";
import isPlainObject from "../../utils/isPlainObject";
import InlineEditCell from "./InlineEditCell";
import ModelCell from "./ModelCell";
import renderModelCell from "./renderModelCell";
import ccI18n from "../../i18n";

export interface BackendDataGridProps<M extends ModelUnknown> extends Omit<
	DataGridProps,
	"loadData" | "columns" | "exporters" | "onDelete" | "deleting" | "getRowLabel"
> {
	/**
	 * The model: its fields give the columns, its index loads the rows, and its
	 * connector deletes (Delete) and exports (Export).
	 *
	 * A new instance applies at once to the columns (headers, filters, sorting), to
	 * Delete, to Export and to the loads from then on, but the rows already loaded
	 * stay and nothing is requested: they load through the new instance at the next
	 * reload (a search, filter or sort change, or forceRefreshToken). That suits a
	 * new instance for the same data, e.g. a model rebuilt on useTranslation's t
	 * after a language change: its headers show without a request.
	 *
	 * A model for other data (another tenant, parent record or fixed filter) needs
	 * the grid remounted with a key that names it (e.g. the tenant's id), or a
	 * forceRefreshToken change in the same render. A key shows none of the old rows:
	 * the grid opens with what its persist provider stores (or the defaults), and
	 * the selection and the scroll position start over. A forceRefreshToken change
	 * keeps the search, filters and sort, and the old rows show until the reload
	 * starts (after the grid's reload delay, as for a search). Without either, the
	 * old rows stay under the new model: Delete sends their ids to the new model's
	 * connector, an edit in one of their cells saves through the old model, and
	 * Export and the pages loaded on scrolling come from the new model's data. A
	 * selection passed through the selection prop stays in every case: clear it
	 * when the data changes.
	 * @remarks Pass a stable instance, memoized on what it depends on (e.g. a tenant
	 *          and useTranslation's t): every new instance computes the columns
	 *          again. The column headers are read from the model's labels (getLabel,
	 *          getHeaderName, getColumnLabel) once per model instance, so a model
	 *          whose labels change, e.g. with the language, has to be a new instance.
	 *          The loaded rows' cells render through the model they were loaded
	 *          with: they render again in components-care's current language when it
	 *          changes, but a text that model takes from the app, e.g. an enum label
	 *          translated with useTranslation's t, keeps the language of the load
	 *          until the next reload.
	 */
	model: M;
	/**
	 * Changing it reloads the rows through the model's index, as a search change
	 * does (DataGridProps.forceRefreshToken): the search, filters and sort stay.
	 * Change it after the records changed outside the grid, and in the same render
	 * as a model for other data (see model).
	 */
	forceRefreshToken?: string;
	/**
	 * The text that identifies a row to assistive technology, e.g. a person's
	 * name: the row's checkbox is named after it ("Select Carol Jones"), a
	 * customSelectionControl gets it as rowLabel, and a control edited in a cell
	 * is named after it and its field ("Active, Carol Jones").
	 * Defaults to DataGridProps.getRowLabel's default: the text the first
	 * visible text column shows.
	 * @param record The row's record, as the model's index returned it
	 * @return The label; an empty string names the checkbox "Select row" and
	 *         leaves a control edited in a cell named after its field alone
	 */
	getRowLabel?: (record: ModelRecord<M>) => string;
	/**
	 * Enable deletion?
	 */
	enableDelete?: boolean;
	/**
	 * Disable export?
	 */
	disableExport?: boolean;
	/**
	 * Callback for custom confirmation dialog, in place of the built-in one. The
	 * built-in one asks "Do you really want to delete 3 entries?" (after select
	 * all: "…all 47 entries that match the current search and filters?"), lists
	 * the first five of the selected rows the grid has loaded by their labels
	 * (getRowLabel) followed by "and 2 more entries" for the others, and
	 * offers Delete and Cancel.
	 * @param inverted IDs inverted? (all except ids)
	 * @param ids The IDs to delete (or not to delete)
	 * @param filter Complex filter (see DataGridProps.onDelete)
	 * @param details What the delete applies to (see DataGridProps.onDelete): its
	 *                count is the number of records the delete removes, also after
	 *                select all, and its rows and rowLabels are the selected rows the
	 *                grid has loaded and their labels, e.g. to name them
	 * @throws Error to cancel delete
	 */
	customDeleteConfirm?: (
		inverted: boolean,
		ids: string[],
		filter: DataGridFilterParameters | undefined,
		details: DataGridSelectionDetails,
	) => Promise<void> | void;
	/**
	 * Additional buttons next to new button. On phones (xs) they are entries
	 * of the header's "More options" menu (see DataGridProps.onAddNew).
	 */
	additionalNewButtons?: IDataGridAddButton[];
	/**
	 * Custom delete error handler, called once a delete failed, instead of the
	 * built-in error dialog ("Deleting the selected entries failed: " and the
	 * error's message, or "No further details are available. Try again." for an
	 * Error without one, followed by a note that some of the entries may have been
	 * deleted and that the list has been reloaded). The delete handler waits for a
	 * returned promise.
	 * @param error Why the delete failed, as the model's connector rejected. Any
	 *              rejection is a failure, also one with undefined. A reason that
	 *              is not an Error arrives wrapped in one, with the reason as its
	 *              cause: its message is the reason if it is a non-empty string,
	 *              and common.dialogs.error-no-details ("No further details are
	 *              available. Try again.") in the user's language otherwise.
	 * @remarks Usually shows an error dialog for the user
	 */
	customDeleteErrorHandler?: (error: Error) => Promise<void> | void;
	/**
	 * Custom delete success handler, called once a delete went through, instead
	 * of the built-in toast ("2 entries deleted", announced politely), e.g. to
	 * word it for what the grid's delete means to the user
	 * @param inverted IDs inverted? (all except ids)
	 * @param ids The IDs deleted (or not deleted)
	 * @param filter Complex filter (see DataGridProps.onDelete)
	 * @remarks Called after the grid refreshes and before onDeleteSettled
	 */
	customDeleteSuccessHandler?: (
		inverted: boolean,
		ids: string[],
		filter: DataGridFilterParameters | undefined,
	) => void;
	/**
	 * Called once a delete has run, whether it succeeded or failed, e.g. to
	 * refresh data outside the grid that the delete changed
	 * @param inverted IDs inverted? (all except ids)
	 * @param ids The IDs deleted (or not deleted)
	 * @param filter Complex filter (see DataGridProps.onDelete)
	 * @param error Why the delete failed, undefined if it succeeded: the same
	 *              Error customDeleteErrorHandler gets, so a delete rejected with
	 *              undefined or a string arrives here as an Error too
	 * @remarks A failed delete may still have deleted some records. Called after
	 *          the grid refreshes and before the error is shown, not when the
	 *          user cancels the confirmation. If it throws, the delete handler
	 *          rejects with what it threw, so the grid keeps the selection; a
	 *          failed delete is still reported first (customDeleteErrorHandler or
	 *          the built-in error dialog).
	 */
	onDeleteSettled?: (
		inverted: boolean,
		ids: string[],
		filter: DataGridFilterParameters | undefined,
		error: Error | undefined,
	) => void;
}

export const useBackendDataGridAddNewButtons = (
	props: Pick<
		BackendDataGridProps<ModelUnknown>,
		"onAddNew" | "additionalNewButtons"
	>,
) => {
	const { t } = useCCTranslations();
	const addNewButtons: DataGridProps["onAddNew"] = useMemo(() => {
		if (!props.additionalNewButtons) return props.onAddNew;
		if (!props.onAddNew) return props.additionalNewButtons;

		let result: IDataGridAddButton[];
		if (typeof props.onAddNew === "function") {
			result = [
				{
					label: t("standalone.data-grid.header.new") ?? "",
					onClick: props.onAddNew,
				},
			];
		} else if (typeof props.onAddNew === "string") {
			result = [
				{
					label: t("standalone.data-grid.header.new") ?? "",
					onClick: undefined,
					disableHint: props.onAddNew,
				},
			];
		} else if (Array.isArray(props.onAddNew)) {
			result = props.onAddNew;
		} else {
			result = [];
		}
		result = result.concat(props.additionalNewButtons);
		return result;
	}, [props.additionalNewButtons, props.onAddNew, t]);
	return addNewButtons;
};

/**
 * The delete props of BackendDataGrid that useBackendDataGridDeleteHandler takes
 */
type BackendDataGridDeleteProps<M extends ModelUnknown> = Pick<
	BackendDataGridProps<M>,
	| "model"
	| "enableDelete"
	| "enableDeleteAll"
	| "customDeleteConfirm"
	| "customDeleteErrorHandler"
	| "customDeleteSuccessHandler"
	| "onDeleteSettled"
>;

/**
 * How many of the selected rows the built-in delete confirmation names
 */
const DELETE_CONFIRM_NAMED_ROWS = 5;

/**
 * The message of the built-in delete confirmation: the question with the number of
 * entries the delete removes, and a list of the first selected rows the grid has
 * loaded, by their labels, followed by the number of the others
 * @param t The library's translate function
 * @param invert Is the selection inverted? (select all)
 * @param details What the delete applies to
 */
const renderDeleteConfirmMessage = (
	t: ReturnType<typeof useCCTranslations>["t"],
	invert: boolean,
	details: DataGridSelectionDetails,
): React.ReactNode => {
	const key = "backend-components.data-grid.delete.confirm-dialog.";
	// a row without a label is one of the others
	const names = details.rowLabels
		.filter((label) => label !== "")
		.slice(0, DELETE_CONFIRM_NAMED_ROWS);
	const others = Math.max(details.count - names.length, 0);
	return (
		<>
			{t(key + (invert ? "messageAll" : "message"), { count: details.count })}
			{names.length > 0 && (
				<ul>
					{names.map((name, index) => (
						<li key={index}>{name}</li>
					))}
					{others > 0 && <li>{t(key + "more", { count: others })}</li>}
				</ul>
			)}
		</>
	);
};

/**
 * The Error a failed delete reports, whatever the connector rejected with
 * @param reason What the delete rejected with
 * @param noDetails The message for a reason that says nothing, in the user's language
 * @returns The reason if it is an Error, otherwise a new Error with the reason as its
 *          cause, whose message is the reason if it is a non-empty string and
 *          noDetails otherwise (undefined, null, a number, an object)
 */
const toDeleteError = (reason: unknown, noDetails: string): Error =>
	reason instanceof Error
		? reason
		: new Error(typeof reason === "string" && reason ? reason : noDetails, {
				cause: reason,
			});

/**
 * useBackendDataGridDeleteHandler, together with whether the handler's delete
 * request runs (DataGridProps.deleting)
 * @param props The delete props of BackendDataGrid
 * @param refreshGrid Called after the delete ran, failed or not, to reload the rows
 */
const useBackendDataGridDelete = <M extends ModelUnknown>(
	props: BackendDataGridDeleteProps<M>,
	refreshGrid: () => void,
) => {
	const {
		model,
		enableDelete,
		enableDeleteAll,
		customDeleteConfirm,
		customDeleteErrorHandler,
		customDeleteSuccessHandler,
		onDeleteSettled,
	} = props;
	const { t } = useCCTranslations();

	const [pushDialog] = useDialogContext();
	const [showToast] = useToastContext();
	// without enableDelete (e.g. no delete permission) nothing is deleted
	if (enableDelete && enableDeleteAll && !model.doesSupportAdvancedDeletion()) {
		throw new Error(
			"Delete All functionality requested, but not provided by model backend connector",
		);
	}

	const { mutateAsync: deleteAdvanced, isPending: deletingAdvanced } =
		useModelDeleteAdvanced(model);
	const { mutateAsync: deleteMultiple, isPending: deletingMultiple } =
		useModelDeleteMultiple(model);
	const handleDelete = useCallback(
		async (
			invert: boolean,
			ids: string[],
			filter: DataGridFilterParameters | undefined,
			details: DataGridSelectionDetails,
		): Promise<boolean> => {
			try {
				if (customDeleteConfirm) {
					await customDeleteConfirm(invert, ids, filter, details);
				} else {
					await showConfirmDialog(pushDialog, {
						title: t(
							"backend-components.data-grid.delete.confirm-dialog.title",
						),
						message: renderDeleteConfirmMessage(t, invert, details),
						textButtonYes: t(
							"backend-components.data-grid.delete.confirm-dialog.buttons.delete",
						),
						textButtonNo: t(
							"backend-components.data-grid.delete.confirm-dialog.buttons.cancel",
						),
					});
				}
			} catch (e) {
				// user cancelled
				// eslint-disable-next-line no-console
				console.error(e);
				return false;
			}

			let error: Error | undefined;
			try {
				if (enableDeleteAll) {
					await deleteAdvanced([invert, ids, filter]);
				} else {
					await deleteMultiple(ids);
				}
			} catch (reason) {
				// any rejection is a failure, one without a reason (undefined) too
				error = toDeleteError(reason, t("common.dialogs.error-no-details"));
			}
			refreshGrid();
			if (!error) {
				// before onDeleteSettled, which may throw
				if (customDeleteSuccessHandler) {
					customDeleteSuccessHandler(invert, ids, filter);
				} else {
					showToast({
						severity: "success",
						message: invert
							? t(
									"backend-components.data-grid.delete.success-toast.messageInverted",
								)
							: t("backend-components.data-grid.delete.success-toast.message", {
									count: ids.length,
								}),
					});
				}
			}
			try {
				onDeleteSettled?.(invert, ids, filter, error);
			} finally {
				// a failure is reported also when onDeleteSettled throws, whose throw
				// then rejects the handler
				if (error) {
					if (customDeleteErrorHandler) {
						await customDeleteErrorHandler(error);
					} else {
						pushDialog(
							<ErrorDialog
								title={t(
									"backend-components.data-grid.delete.error-dialog.title",
								)}
								message={
									<>
										{t(
											"backend-components.data-grid.delete.error-dialog.message",
											{
												ERROR:
													error.message || t("common.dialogs.error-no-details"),
											},
										)}
										<br />
										{t(
											"backend-components.data-grid.delete.error-dialog.reloaded",
										)}
									</>
								}
								buttons={[
									{
										text: t(
											"backend-components.data-grid.delete.error-dialog.buttons.okay",
										),
									},
								]}
							/>,
						);
					}
				}
			}
			return true;
		},
		[
			customDeleteConfirm,
			customDeleteErrorHandler,
			customDeleteSuccessHandler,
			onDeleteSettled,
			pushDialog,
			showToast,
			t,
			enableDeleteAll,
			refreshGrid,
			deleteAdvanced,
			deleteMultiple,
		],
	);
	return {
		handleDelete: enableDelete ? handleDelete : undefined,
		deleting: deletingAdvanced || deletingMultiple,
	};
};

/**
 * The delete handler BackendDataGrid passes to DataGrid as onDelete: it asks for
 * confirmation (customDeleteConfirm or the built-in dialog), deletes through the
 * model, calls refreshGrid, announces the delete (customDeleteSuccessHandler or a
 * toast such as "2 entries deleted"), calls onDeleteSettled, and reports a failure,
 * which is any rejection of the delete (customDeleteErrorHandler or the built-in
 * error dialog). It needs the Framework
 * (its dialogs and toasts).
 *
 * The handler takes DataGridProps.onDelete's arguments: whether the selection is
 * inverted, the ids, the filter and the details. The built-in confirmation counts
 * details.count and names the rows of details.rowLabels, so a caller that deletes
 * one record outside the grid passes its row and label, e.g.
 * `handleDelete(false, [id], filter, { filter, count: 1, rows: [row], rowLabels: [label] })`.
 * @param props The delete props of BackendDataGrid
 * @param refreshGrid Called after the delete ran, failed or not, to reload the rows
 * @returns The handler, or undefined without enableDelete. The handler resolves false
 *          when the user cancels the confirmation: nothing was deleted, so the grid
 *          keeps the selection. It resolves true once the delete ran, also when it
 *          failed (a failed delete may have deleted some of the records). It
 *          rejects with what onDeleteSettled throws (after a failed delete, once
 *          the failure is reported).
 * @throws Error during render when enableDelete and enableDeleteAll are set and the
 *         model's connector has no deleteAdvanced
 */
export const useBackendDataGridDeleteHandler = <M extends ModelUnknown>(
	props: BackendDataGridDeleteProps<M>,
	refreshGrid: () => void,
) => useBackendDataGridDelete(props, refreshGrid).handleDelete;

/**
 * Turns a record from model.index into a grid row: `row.id` is the record's id,
 * `row[field]` the rendered cell of each model field and `row[field + "_raw"]` its
 * value. A cell renders again in components-care's current language when it changes
 * (ModelCell), since the renderers translate while they render ("Yes", enum labels,
 * formatted dates). A field with an editable overview visibility
 * (ModelVisibilityGridEdit) is edited in its cell (InlineEditCell), which needs the
 * Framework: the control shows a change at once and saves it through the model's
 * mutation (useModelMutation, so the model's cache, hooks and "mutate" listeners hear of
 * it). Once saved, the DataGrid the row is in replaces the row with the row of the saved
 * record, without a reload, so the selection and the focused control stay; a refused
 * save is shown in an error dialog, and the control shows the row's value again. The
 * cell's control is named after its field and the row ("Active, example.com"), since a
 * grid cell has no label element to name it.
 * @param model The model the record belongs to
 * @returns A function that builds the row of one record. It throws "Not supported"
 *          for an editable field whose renderer has no grid editor.
 */
export const renderDataGridRecordUsingModel = (model: ModelUnknown) => {
	const renderRow = (
		entry: ModelRecord<ModelUnknown>,
	): { id: string } & Record<string, string | null> =>
		Object.fromEntries(
			Object.keys(model.fields)
				.map((key) => {
					// we cannot render the ID, this will cause issues with the selection
					const value = getValueByDot(key, entry);
					if (key === "id") {
						return [
							[key, value],
							[key + "_raw", value],
						];
					}

					const field = model.fields[key];

					// no need to render disabled fields
					if (field.visibility.overview.disabled) {
						return [
							[key, value],
							[key + "_raw", value],
						];
					}

					// rendered while loading, for an editable field too, so that a renderer
					// without a grid editor fails the load ("Not supported") instead of the
					// grid's render
					const cell = renderModelCell(model, key, entry);
					return [
						[
							key,
							field.visibility.overview.editable ? (
								<InlineEditCell
									model={model}
									field={key}
									record={entry}
									renderRow={renderRow}
								/>
							) : (
								<ModelCell
									model={model}
									field={key}
									record={entry}
									language={ccI18n.language}
								>
									{cell}
								</ModelCell>
							),
						],
						[key + "_raw", value],
					];
				})
				.flat(),
		) as { id: string } & Record<string, string | null>;
	return renderRow;
};

/**
 * The record a row of renderDataGridRecordUsingModel was rendered from: the
 * values of the model's fields before rendering, put together as the model's
 * deserialization does
 * @param model The model the row was rendered with
 * @param row The row
 */
const dataGridRowToModelRecord = <M extends ModelUnknown>(
	model: M,
	row: DataGridRowData,
): ModelRecord<M> => {
	const record: Record<string, unknown> = {};
	for (const key of Object.keys(model.fields)) {
		const value: unknown = row[key + "_raw"];
		deepAssign(
			record,
			dotToObject(key, isPlainObject(value) ? deepClone(value) : value),
		);
	}
	return record as ModelRecord<M>;
};

/**
 * DataGridProps.getRowLabel for a grid whose rows renderDataGridRecordUsingModel
 * rendered, from a getRowLabel that takes the model's record
 * (BackendDataGridProps.getRowLabel)
 * @param model The model the rows are rendered with
 * @param getRowLabel The row label from the model's record, or undefined for
 *                    the grid's default
 * @returns The grid's getRowLabel, undefined without getRowLabel
 */
export const useBackendDataGridRowLabel = <M extends ModelUnknown>(
	model: M,
	getRowLabel: ((record: ModelRecord<M>) => string) | undefined,
): DataGridProps["getRowLabel"] =>
	useMemo(
		() =>
			getRowLabel &&
			((row: DataGridRowData) =>
				getRowLabel(dataGridRowToModelRecord(model, row))),
		[model, getRowLabel],
	);

const BackendDataGrid = <M extends ModelUnknown>(
	props: BackendDataGridProps<M>,
	ref: React.Ref<DataGridDispatch>,
) => {
	const { model } = props;
	// a count, not the time, so that every call changes the token: the time stays the
	// same within a millisecond, and while the clock stands still
	const [refreshCount, setRefreshCount] = useState(0);

	const refreshGrid = useCallback(
		() => setRefreshCount((count) => count + 1),
		[],
	);

	const loadData = useCallback(
		async (params: IDataGridLoadDataParameters): Promise<DataGridData> => {
			const [result, meta] = await model.index(params);

			return {
				rowsTotal: meta.totalRows,
				rowsFiltered: meta.filteredRows,
				rows: result.map(renderDataGridRecordUsingModel(model)),
			};
		},
		[model],
	);

	const addNewButtons = useBackendDataGridAddNewButtons(props);
	const { handleDelete, deleting } = useBackendDataGridDelete(
		props,
		refreshGrid,
	);
	const getRowLabel = useBackendDataGridRowLabel(model, props.getRowLabel);

	return (
		<DataGrid
			{...props}
			ref={ref}
			getRowLabel={getRowLabel}
			onAddNew={addNewButtons}
			onDelete={handleDelete}
			deleting={deleting}
			loadData={loadData}
			columns={useMemo(() => model.toDataGridColumnDefinition(), [model])}
			// both parts as a JSON array, so that a change of either one changes the
			// token: no "1" + "23" that equals "12" + "3", no "" that equals unset
			forceRefreshToken={JSON.stringify([
				props.forceRefreshToken ?? null,
				refreshCount,
			])}
			exporters={
				props.disableExport ? undefined : model.connector.dataGridExporters
			}
		/>
	);
};

export type BackendDataGridType = <M extends ModelUnknown>(
	props: BackendDataGridProps<M> & React.RefAttributes<DataGridDispatch>,
) => React.ReactElement | null;

export default React.memo(
	React.forwardRef(BackendDataGrid),
) as BackendDataGridType;
