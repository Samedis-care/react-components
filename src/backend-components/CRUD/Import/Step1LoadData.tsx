import React, { useCallback, useRef, useState } from "react";
import { Grid } from "@mui/material";
import XLSX from "xlsx";
import GenericDataPreview from "./GenericDataPreview";
import { CrudImporterStepProps } from "./index";
import { useDialogContext } from "../../../framework";
import {
	FileData,
	FileUploadProps,
} from "../../../standalone/FileUpload/Generic";
import { FileUploadGeneric } from "../../../standalone/FileUpload";
import HowToBox from "../../../standalone/HowToBox";
import { showInfoDialog } from "../../../non-standalone/Dialog";
import useCCTranslations from "../../../utils/useCCTranslations";
import { FileSelectorError } from "../../../standalone/FileUpload/Generic/Errors";

export type ImportStep1Props = CrudImporterStepProps & {
	howTo?: (string | React.ReactNode)[];
};

/**
 * Whether a number format writes a whole number with zeros in front of it, as for a code:
 * `00000` (a postal code), `000-00-0000`, `"D-"00000`
 * @param format The cell's number format
 * @returns true for two or more digit placeholders "0" without decimals, digit grouping,
 *          percent, fraction or exponent
 */
const padsWithZeros = (format: string) => {
	// the format of positive numbers, without quoted text, escaped characters, the
	// characters of spacing (_x) and fill (*x), and brackets ([Red], [$-407], [<1000])
	const positive = format
		.replace(/"[^"]*"|\\.|[_*].|\[[^\]]*\]/g, "")
		.split(";")[0];
	return (positive.match(/0/g) ?? []).length >= 2 && !/[.,%/Ee]/.test(positive);
};

/** One day in milliseconds */
const DAY = 24 * 60 * 60 * 1000;

/**
 * Prepares the cells of a worksheet that SheetJS read with cellDates and cellNF for
 * sheet_to_json: a number whose format writes zeros in front of it becomes the text it
 * shows, a date drops the text of its own format so that dateNF writes it, and a time
 * without a date gets hh:mm:ss instead
 * @param sheet The worksheet; its cells are changed
 * @param date1904 Whether the workbook counts its dates from 1904
 */
const prepareCells = (sheet: XLSX.WorkSheet, date1904: boolean) => {
	// day 0 of the workbook's dates, as SheetJS reads it (UTC): a time without a date, such
	// as 08:30 typed into a cell, falls on it
	const day0 = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 31);
	for (const ref in sheet) {
		const cell = sheet[ref] as XLSX.CellObject;
		if (cell.t === "d") {
			delete cell.w;
			const time = cell.v instanceof Date ? cell.v.getTime() - day0 : NaN;
			if (time >= 0 && time < DAY) cell.z = "hh:mm:ss";
			else delete cell.z;
		} else if (
			cell.t === "n" &&
			typeof cell.z === "string" &&
			padsWithZeros(cell.z)
		) {
			// written anew without locale tags: SheetJS writes a tag without a currency
			// ([$-407]) as "$", where Excel shows nothing
			cell.z = cell.z.replace(/\[\$-[^\]]*\]/g, "");
			delete cell.w;
			cell.v = XLSX.utils.format_cell(cell);
			cell.t = "s";
		}
	}
};

/**
 * Reads the rows of an .xlsx file's first worksheet (the first in the workbook's tab order,
 * whatever the others are named): one record per row, keyed by the header row's text,
 * every value a string, as ConversionScriptFn describes
 * @param file The picked file
 * @returns The rows; rejects when the file cannot be read or SheetJS cannot open it as a
 *          workbook (damaged, password-protected, another format)
 */
const readRows = (file: File): Promise<Record<string, unknown>[]> =>
	new Promise<XLSX.WorkBook>((resolve, reject) => {
		const reader = new FileReader();
		reader.addEventListener("load", () => {
			try {
				const data = reader.result as ArrayBuffer;
				const workbook = XLSX.read(data, {
					type: "array",
					cellDates: true,
					// each cell's number format, for prepareCells
					cellNF: true,
				});

				resolve(workbook);
			} catch (e) {
				// eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- XLSX.read only throws Errors
				reject(e);
			}
		});
		reader.addEventListener("error", () =>
			reject(reader.error ?? new Error("The file cannot be read")),
		);
		reader.readAsArrayBuffer(file);
	}).then((book) =>
		// only the first sheet in the workbook's tab order: SheetNames keeps that order,
		// while Object.values(book.Sheets) lists integer-like names ("2024") first
		book.SheetNames.slice(0, 1)
			.map((name) => book.Sheets[name])
			.map((sheet) => {
				prepareCells(sheet, book.Workbook?.WBProps?.date1904 === true);
				return (
					XLSX.utils
						.sheet_to_json<Record<string, unknown>>(sheet, {
							dateNF: 'YYYY-MM-DD"T"hh:mm:ss',
							raw: false,
							rawNumbers: true, // numbers as their value, every other cell as its text
							defval: undefined,
							blankrows: false,
						})
						// convert numbers to string, so import always works with strings
						.map((record) =>
							Object.fromEntries(
								Object.entries(record).map(([k, v]) => [
									k,
									typeof v === "number" ? v.toString() : v,
								]),
							),
						)
				);
			})
			.flat(),
	);

/**
 * The title of the dialog that reports a refused selection, by the reason the upload gives
 * @param err The reason
 * @returns The translation key: a selection of more than one file is refused for its count,
 *          any other for the file
 */
const getRefusalTitle = (err: FileSelectorError) =>
	err === "files.selector.too-many" || err === "files.selector.limit-reached"
		? "backend-components.crud.import.errors.file_count"
		: "backend-components.crud.import.errors.file_select";

/**
 * The upload of step 1 (Upload data): the props for a FileUploadGeneric that reads one .xlsx
 * file into `state.files` and `state.data`
 * @param props The step's props: the wizard's state and its setter
 * @returns The upload's `handleError`, `files`, `accept`, `maxFiles` and `onChange`
 * @remarks One file: a new pick or drop replaces the listed file (the listed file is
 *          passed with `excludeFromLimits`, so `maxFiles` 1 refuses only a selection of
 *          several files). The replaced file and its rows leave `state` at once, so Next
 *          waits for the new file's rows; the new file is listed meanwhile. A read that
 *          finishes after a newer pick or a removal is dropped: its file, its rows and the
 *          dialog of an unreadable file.
 */
export const useImportStep1FileUploadProps = (props: ImportStep1Props) => {
	const { state, setState } = props;
	const [pushDialog] = useDialogContext();
	const { t } = useCCTranslations();
	// the picked file while it is read: listed in the upload until its rows are in state
	const [reading, setReading] = useState<FileData[] | null>(null);
	// the number of the latest change (pick or removal): a read that finishes after a newer
	// change is outdated, and what it read must not replace what the user picked since
	const latestChange = useRef(0);

	const handleChange = useCallback(
		(changed: FileData[]) => {
			// one file: a new pick is listed after the file it replaces. The listed file
			// never counts towards maxFiles, so a pick is never refused for it.
			const files = changed
				.slice(-1)
				.map((file) => ({ ...file, excludeFromLimits: true }));
			latestChange.current += 1;
			const change = latestChange.current;
			setReading(files);
			// the replaced or removed file and its rows go now, not when the new one is read
			setState((prev) =>
				prev.files.length === 0 && prev.data.length === 0
					? prev
					: { ...prev, files: [], data: [] },
			);
			void (async () => {
				// a file that cannot be read is dropped and named in a dialog
				const results = await Promise.allSettled(
					files.map((file) =>
						file.canBeUploaded
							? readRows(file.file as File)
							: Promise.resolve([]),
					),
				);
				if (change !== latestChange.current) return;
				const unreadable = files.filter(
					(_, index) => results[index].status === "rejected",
				);
				setState((prev) => ({
					...prev,
					files: files.filter((file) => !unreadable.includes(file)),
					data: results.flatMap((result) =>
						result.status === "fulfilled" ? result.value : [],
					),
				}));
				setReading(null);
				if (unreadable.length === 0) return;
				void showInfoDialog(pushDialog, {
					title: t("backend-components.crud.import.errors.file_select"),
					message: t("backend-components.crud.import.errors.file_read", {
						FILE_NAME: unreadable.map((file) => file.file.name).join(", "),
					}),
					buttons: [
						{
							text: t("common.buttons.ok"),
							autoFocus: true,
						},
					],
				});
			})();
		},
		[pushDialog, setState, t],
	);

	const handleError = useCallback(
		(reason: FileSelectorError, err: string) => {
			void showInfoDialog(pushDialog, {
				title: t(getRefusalTitle(reason)),
				message: err,
				buttons: [
					{
						text: t("common.buttons.ok"),
						autoFocus: true,
					},
				],
			});
		},
		[pushDialog, t],
	);

	return {
		handleError,
		files: reading ?? state.files,
		accept: ".xlsx",
		maxFiles: 1,
		onChange: handleChange,
	} as Pick<
		FileUploadProps,
		"handleError" | "files" | "accept" | "maxFiles" | "onChange"
	>;
};

const Step1LoadData = (props: ImportStep1Props) => {
	const { state, howTo } = props;
	const fileUploadProps = useImportStep1FileUploadProps(props);

	return (
		<Grid
			container
			sx={{
				flexDirection: "column",
				justifyContent: "space-between",
				alignItems: "stretch",
			}}
			wrap={"nowrap"}
			style={{ height: "100%" }}
			spacing={2}
		>
			{howTo && (
				<Grid>
					<HowToBox labels={howTo} />
				</Grid>
			)}
			<Grid>
				<FileUploadGeneric {...fileUploadProps} previewSize={64} />
			</Grid>
			{state.data.length > 0 && !howTo && (
				<Grid style={{ minHeight: 500 }} size="grow">
					<GenericDataPreview data={state.data} />
				</Grid>
			)}
		</Grid>
	);
};

export default React.memo(Step1LoadData);
