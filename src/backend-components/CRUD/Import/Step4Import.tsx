import React, { useEffect, useRef, useState } from "react";
import { CrudImporterStepProps } from "./index";
import convertImportRow, {
	getImportCreateValues,
	isImportCreate,
} from "./convertImportRow";
import {
	Grid,
	LinearProgress,
	styled,
	TextField,
	Typography,
} from "@mui/material";
import Model, {
	useModelMutation,
} from "../../../backend-integration/Model/Model";
import ModelVisibilityHidden from "../../../backend-integration/Model/Visibilities/VisibilityHidden";
import { getValueByDot } from "../../../utils/dotUtils";
import isObjectEmpty from "../../../utils/isObjectEmpty";
import sleep from "../../../utils/sleep";
import useCCTranslations from "../../../utils/useCCTranslations";
import visuallyHidden from "../../../utils/internal/visuallyHidden";

const Root = styled(Grid, { name: "CcCrudImportStep4", slot: "root" })({
	// the box the visually hidden result is placed in
	position: "relative",
});

const Result = styled("div", { name: "CcCrudImportStep4", slot: "result" })(
	visuallyHidden,
);

interface ImportCounters {
	todo: number;
	success: number;
	failed: number;
}

/**
 * The logic of step 4 (Import data): when the step mounts, it creates or updates one record
 * per row of state.data and sets state.importDone once every row has settled. The import
 * runs once per mount of the step, also under React.StrictMode, which runs the mount effect
 * twice in development.
 * @param props The step props
 * @returns counters (rows in queue, written, failed) and lastError, the last failure as
 *          JSON, "" while none failed
 */
export const useImportStep4Logic = (props: CrudImporterStepProps) => {
	const { model, state, setState, updateKey, additionalUpdateKeyFilters } =
		props;

	// model which can write to all fields
	const customModel = new Model(
		model.modelId,
		Object.fromEntries(
			Object.entries(model.fields).map(([key, field]) => [
				key,
				{
					...field,
					visibility: {
						...field.visibility,
						create: ModelVisibilityHidden,
					},
				},
			]),
		),
		model.connector,
		model.cacheKeys,
		model.options,
	);
	const { mutateAsync: createOrUpdateRecord } = useModelMutation(customModel);

	const [importDone, setImportDone] = useState(false);
	useEffect(() => {
		setState((prev) => ({
			...prev,
			importDone,
		}));
	}, [setState, importDone]);
	const [counters, setCounters] = useState<ImportCounters>({
		todo: 0,
		success: 0,
		failed: 0,
	});
	const [lastError, setLastError] = useState("");

	// Writes happen once per mount: React.StrictMode runs this effect a second time, which
	// would write every row again (and, with an update key, create a row twice because both
	// runs look its key up before either has written it).
	const importStarted = useRef(false);
	useEffect(() => {
		if (importStarted.current) return;
		importStarted.current = true;
		void (async () => {
			setCounters({
				todo: state.data.length,
				success: 0,
				failed: 0,
			});

			let activeRequests = 0;

			await Promise.all(
				state.data.map(async (record) => {
					// limit to 10 concurrent requests
					while (activeRequests >= 10) await sleep(50);
					activeRequests++;

					let modelRecord: Record<string, unknown> = {};
					try {
						const row = convertImportRow(
							model,
							state.conversionScripts,
							record,
						);
						modelRecord = row.record;

						// a row without an update key value creates a record, as the review
						// validated it; only a row with one is looked up
						if (updateKey && !isImportCreate(updateKey, modelRecord)) {
							const filterKey = model.fields[updateKey].type.stringify(
								getValueByDot(updateKey, modelRecord),
							);
							const [records, meta] = await model.index({
								rows: 2,
								page: 1,
								fieldFilter: {
									[updateKey]: {
										type: "equals",
										value1: filterKey,
										value2: "",
									},
								},
								additionalFilters: additionalUpdateKeyFilters,
							});
							const rows = meta.filteredRows ?? meta.totalRows;
							if (rows == 1) {
								modelRecord.id = records[0].id;
							} else if (rows >= 2) {
								throw new Error("Update key not unique: " + filterKey);
							}
						}

						// the review left the fields without a value of a row with an update key
						// value unchecked, as it may update; when no record has the value, it
						// creates one, which must not lack a value the create form requires
						if (
							!modelRecord.id &&
							row.unset.length > 0 &&
							!isImportCreate(updateKey, modelRecord)
						) {
							const errors = await model.validate(
								getImportCreateValues(model, row),
								undefined,
								row.unset,
							);
							if (!isObjectEmpty(errors)) {
								throw new Error(
									Object.entries(errors)
										.map(
											([name, error]) =>
												model.fields[name].getLabel() + ": " + error,
										)
										.join("; "),
								);
							}
						}

						await createOrUpdateRecord(modelRecord);

						setCounters((prev) => ({
							...prev,
							success: prev.success + 1,
						}));
					} catch (e) {
						// eslint-disable-next-line no-console
						console.error(e);
						setCounters((prev) => ({
							...prev,
							failed: prev.failed + 1,
						}));
						// only single entry in error log for readability and performance (error spam => massive slowdown)
						setLastError(
							JSON.stringify(
								{
									error: (e as Error).toString(),
									destRecord: modelRecord,
									sourceRecord: record,
								},
								undefined,
								4,
							),
						);
					} finally {
						setCounters((prev) => ({
							...prev,
							todo: prev.todo - 1,
						}));
						activeRequests--;
					}
				}),
			);

			setImportDone(true);
		})();
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	return { counters, lastError };
};

/**
 * Step 4 of the import wizard (Import data): runs the import when it mounts and shows its
 * progress, the counters and the last error. The progress is a progressbar named after the
 * step ("Import data") whose value is the number of settled rows (written or failed) out
 * of all rows; it is left out when there are no rows. The counters change with every row,
 * so they are not announced; a status message (`role="status"`, visually hidden) says the
 * result once the import is done (state.importDone): "Import finished: 2 imported, 0
 * failed".
 */
const Step4Import = (props: CrudImporterStepProps) => {
	const { counters, lastError } = useImportStep4Logic(props);
	const { t } = useCCTranslations();
	const { data, importDone } = props.state;
	const rows = data.length;

	return (
		<Root container spacing={2}>
			{rows > 0 && (
				<Grid size={12}>
					<LinearProgress
						variant="determinate"
						value={counters.success + counters.failed}
						max={rows}
						aria-label={t("backend-components.crud.import.step4")}
					/>
				</Grid>
			)}
			<Grid size={12}>
				<Typography>
					{t("backend-components.crud.import.queue", { COUNT: counters.todo })}
				</Typography>
			</Grid>
			<Grid size={12}>
				<Typography>
					{t("backend-components.crud.import.success", {
						COUNT: counters.success,
					})}
				</Typography>
			</Grid>
			<Grid size={12}>
				<Typography>
					{t("backend-components.crud.import.failed", {
						COUNT: counters.failed,
					})}
				</Typography>
			</Grid>
			<Grid size={12}>
				<TextField
					multiline
					fullWidth
					label={t("backend-components.crud.import.last_error")}
					value={lastError}
				/>
			</Grid>
			{/* The result follows state.importDone, so it changes in the render in which the
			    wizard enables Finish and moves the focus there: a screen reader that stops
			    speaking when the focus moves would cut it off if it came a render earlier */}
			<Result role="status">
				{importDone &&
					t("backend-components.crud.import.result", {
						SUCCESS: counters.success,
						FAILED: counters.failed,
					})}
			</Result>
		</Root>
	);
};

export default React.memo(Step4Import);
