import React, {
	useCallback,
	useContext,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import type { IDataGridExporter } from "./index";
import {
	CircularProgress,
	ListItemIcon,
	ListItemText,
	listItemTextClasses,
	MenuItem,
	MenuProps,
	styled,
} from "@mui/material";
import {
	Description as ExportIcon,
	Done as DoneIcon,
	Error as ErrorIcon,
} from "@mui/icons-material";
import {
	dataGridGetFilterParameters,
	dataGridPrepareFiltersAndSorts,
} from "../CallbackUtil";
import {
	getActiveDataGridColumns,
	useDataGridColumnState,
	useDataGridProps,
	useDataGridState,
} from "../DataGrid";
import { DialogContext } from "../../../framework";
import visuallyHidden from "../../../utils/internal/visuallyHidden";
import combineClassNames from "../../../utils/combineClassNames";

export interface IDataGridExportMenuEntryProps {
	/**
	 * The exporter for this entry
	 */
	exporter: IDataGridExporter<unknown>;
	/**
	 * Close export menu
	 */
	closeMenu: NonNullable<MenuProps["onClose"]>;
	/**
	 * The element outside the menu that holds the entry's second status region
	 * (see ExportMenuEntry). While it is null (before it mounted) the entry
	 * renders only the region inside the menu.
	 */
	statusContainer: HTMLElement | null;
}

export enum DataGridExportStatus {
	Idle,
	Working,
	Ready,
	Error,
}

/**
 * The query an export is for, as onRequest gets it
 */
interface ExportQuery {
	/**
	 * The search, the sorts, the column filters and the shown columns (in
	 * their order, pinned or not), as JSON: compared by value
	 */
	key: string;
	/**
	 * The grid's custom data, the source of the additional filters: compared
	 * by identity, as the grid's reload compares it
	 */
	customData: unknown;
}

/**
 * What an entry holds once it was clicked: its request, then the export or
 * the failure, for the query of the click
 */
interface ExportRun {
	/**
	 * Working, Ready or Error
	 */
	status: DataGridExportStatus;
	/**
	 * The query the export was requested with
	 */
	query: ExportQuery;
	/**
	 * Ready: what onRequest resolved with
	 */
	data?: unknown;
	/**
	 * Error: why the export failed, the error's message ("" without one)
	 */
	reason?: string;
}

/**
 * Why an export failed, as the entry shows it
 * @param error What onRequest rejected with (or what onDownload threw, with
 *              autoDownload)
 * @returns The error's message, a string error itself, "" for anything else
 */
const getExportFailureReason = (error: unknown): string => {
	if (typeof error === "string") return error.trim();
	const message = (error as { message?: unknown } | null | undefined)?.message;
	return typeof message === "string" ? message.trim() : "";
};

// the class of an entry that shows why its export failed
const WITH_REASON_CLASS = "CcDataGridExportMenuEntry-withReason";

// with the reason the entry has several lines: its icon stays beside the
// label, as MUI aligns the icons of list items with several lines (MenuItem
// gives the label no top margin)
const EntryItem = styled(MenuItem)({
	[`&.${WITH_REASON_CLASS}`]: { alignItems: "flex-start" },
});

// the entry's status region inside the menu (a live region must exist before
// its text changes, so it is always rendered)
const EntryStatus = styled("span")(visuallyHidden);

// the reason in a status region, on a line of its own
const StatusReason = styled("span")({ display: "block" });

// the reason below the label wraps at the width the labels give the menu: an
// entry that fails doesn't widen the menu, which keeps the position it opened
// at (MenuItem doesn't wrap its text)
const EntryText = styled(ListItemText)({
	[`& .${listItemTextClasses.secondary}`]: {
		whiteSpace: "normal",
		overflowWrap: "anywhere",
		contain: "inline-size",
	},
});

/**
 * An entry of the export menu: requests the export, shows that it runs (then
 * it is unavailable, aria-disabled, and keeps focus), that it is ready (a
 * click downloads it) or that it failed, with the error's message below the
 * label as the entry's description (a click requests the export again).
 *
 * What the entry holds is for the query the grid shows. Once the search, a
 * filter, the sort or the shown columns change, a running request is dropped
 * (its result is ignored; a failure is still reported to onError) and a ready
 * or failed entry shows its idle label again, so a click requests the export
 * of the new query. Closing the menu keeps it.
 *
 * Ready and failed are announced by a polite status region that holds the
 * ready or error label (and the error's message) while the entry shows it.
 * The entry has two of them: while the menu is open, MUI hides the rest of the
 * page from assistive technology, and while it is closed, the menu. One is in
 * the entry, the other one outside the menu, in statusContainer, so one of
 * them is always exposed.
 */
// eslint-disable-next-line react/display-name
const ExportMenuEntry = React.forwardRef(
	(
		props: IDataGridExportMenuEntryProps,
		ref: React.ForwardedRef<HTMLLIElement>,
	) => {
		const { exporter, closeMenu, statusContainer } = props;
		const {
			getAdditionalFilters,
			columns,
			onError,
			keepExportMenuOpenAfterDownload,
		} = useDataGridProps();
		const [columnsState] = useDataGridColumnState();
		const [state] = useDataGridState();
		const [pushDialog] = useContext(DialogContext) ?? [];

		const IdleIcon = props.exporter.icon || ExportIcon;
		const { onRequest, onDownload, autoDownload } = props.exporter;
		const { search, customData, columnPinned, columnHidden } = state;

		// the query the grid shows
		const query = useMemo<ExportQuery>(
			() => ({
				key: JSON.stringify([
					search,
					dataGridPrepareFiltersAndSorts(columnsState),
					getActiveDataGridColumns(columns, columnHidden, columnPinned).map(
						(column) => [column.field, column.isLocked],
					),
				]),
				customData,
			}),
			[search, columnsState, columns, columnHidden, columnPinned, customData],
		);

		// null while idle
		const [run, setRun] = useState<ExportRun | null>(null);
		const sameQuery =
			run !== null &&
			run.query.key === query.key &&
			run.query.customData === query.customData;
		// the query changed: what the entry holds is for the old one. It is
		// dropped for good, while rendering, so no render offers it for the new
		// query, and changing the query back doesn't bring it back
		if (run && !sameQuery) setRun(null);
		const current = sameQuery ? run : null;
		// the run the entry shows: the click sets it at once, every commit after
		// that. A request whose run it no longer is was dropped. It stays set at
		// unmount, so an export that finishes after the grid unmounted still
		// downloads (autoDownload) and reports its failure
		const currentRun = useRef<ExportRun | null>(null);
		useLayoutEffect(() => {
			currentRun.current = current;
		}, [current]);

		// gets the data passed: right after the request, the state still holds
		// the previous run
		const download = useCallback(
			(data: unknown) => {
				onDownload(data, pushDialog);
				currentRun.current = null;
				setRun(null);
				if (!keepExportMenuOpenAfterDownload) closeMenu({}, "backdropClick");
			},
			[onDownload, pushDialog, closeMenu, keepExportMenuOpenAfterDownload],
		);
		const readyData = current?.data;
		const finishExport = useCallback(
			() => download(readyData),
			[download, readyData],
		);

		// a click on the idle or the failed entry
		const startExport = useCallback(async () => {
			const working: ExportRun = {
				status: DataGridExportStatus.Working,
				query,
			};
			currentRun.current = working;
			setRun(working);
			try {
				const [sorts] = dataGridPrepareFiltersAndSorts(columnsState);
				const { quickFilter, additionalFilters, fieldFilter } =
					dataGridGetFilterParameters(
						{ search, customData },
						columnsState,
						getAdditionalFilters,
					);
				const data = await onRequest(
					quickFilter,
					additionalFilters,
					fieldFilter,
					sorts,
					getActiveDataGridColumns(columns, columnHidden, columnPinned),
					// hidden ones too: they may sort or filter the list
					columns,
				);
				// dropped meanwhile: the query changed
				if (currentRun.current !== working) return;
				if (autoDownload) {
					download(data);
					return;
				}
				const ready = { ...working, status: DataGridExportStatus.Ready, data };
				currentRun.current = ready;
				setRun(ready);
			} catch (e) {
				// eslint-disable-next-line no-console
				console.error("[Components-Care] DataGrid Export failed", e);
				if (onError) onError(e as Error);
				// dropped meanwhile: reported above, but not shown
				if (currentRun.current !== working) return;
				const failed = {
					...working,
					status: DataGridExportStatus.Error,
					reason: getExportFailureReason(e),
				};
				currentRun.current = failed;
				setRun(failed);
			}
		}, [
			query,
			columnsState,
			onRequest,
			search,
			getAdditionalFilters,
			customData,
			columns,
			columnHidden,
			columnPinned,
			onError,
			autoDownload,
			download,
		]);

		// the label alone names the entry, without the status in it; the reason
		// of a failure describes it
		const labelId = useId();
		const reasonId = useId();
		const labelSlotProps = useMemo(
			() => ({ primary: { id: labelId }, secondary: { id: reasonId } }),
			[labelId, reasonId],
		);

		// one item for every status, so the item keeps keyboard focus while its
		// icon, label and click handler change
		let icon: React.ReactNode;
		let label: string;
		// startExport returns a promise; it catches a failed request itself
		let onClick: (() => Promise<void> | void) | undefined;
		// what the status regions say: the outcome of the export
		let statusText = "";
		// why the export failed
		let reason = "";
		const status = current?.status ?? DataGridExportStatus.Idle;
		switch (status) {
			case DataGridExportStatus.Idle:
				icon = <IdleIcon />;
				label = exporter.getLabel();
				onClick = startExport;
				break;
			case DataGridExportStatus.Working:
				// hidden from assistive technology: the label says that it runs
				icon = <CircularProgress size={24} aria-hidden />;
				label = exporter.getWorkingLabel();
				onClick = undefined;
				break;
			case DataGridExportStatus.Ready:
				icon = <DoneIcon />;
				label = exporter.getReadyLabel();
				onClick = finishExport;
				statusText = label;
				break;
			case DataGridExportStatus.Error:
				icon = <ErrorIcon />;
				label = exporter.getErrorLabel();
				onClick = startExport;
				statusText = label;
				reason = current?.reason ?? "";
				break;
		}
		const statusContent = (
			<>
				{statusText}
				{reason && <StatusReason> {reason}</StatusReason>}
			</>
		);

		return (
			<>
				<EntryItem
					onClick={onClick}
					className={combineClassNames([reason && WITH_REASON_CLASS])}
					ref={ref}
					aria-disabled={status === DataGridExportStatus.Working || undefined}
					aria-labelledby={labelId}
					aria-describedby={reason ? reasonId : undefined}
				>
					<ListItemIcon>{icon}</ListItemIcon>
					<EntryText
						primary={label}
						secondary={reason || undefined}
						slotProps={labelSlotProps}
					/>
					<EntryStatus role={"status"}>{statusContent}</EntryStatus>
				</EntryItem>
				{statusContainer &&
					createPortal(
						<span role={"status"}>{statusContent}</span>,
						statusContainer,
					)}
			</>
		);
	},
);

export default React.memo(ExportMenuEntry);
