import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useEffect, useRef, useState } from "react";
import convertImportRow, { getImportCreateValues, isImportCreate, } from "./convertImportRow";
import { Grid, TextField, Typography } from "@mui/material";
import Model, { useModelMutation, } from "../../../backend-integration/Model/Model";
import ModelVisibilityHidden from "../../../backend-integration/Model/Visibilities/VisibilityHidden";
import { getValueByDot } from "../../../utils/dotUtils";
import isObjectEmpty from "../../../utils/isObjectEmpty";
import sleep from "../../../utils/sleep";
import useCCTranslations from "../../../utils/useCCTranslations";
/**
 * The logic of step 4 (Import data): when the step mounts, it creates or updates one record
 * per row of state.data and sets state.importDone once every row has settled. The import
 * runs once per mount of the step, also under React.StrictMode, which runs the mount effect
 * twice in development.
 * @param props The step props
 * @returns counters (rows in queue, written, failed) and lastError, the last failure as
 *          JSON, "" while none failed
 */
export const useImportStep4Logic = (props) => {
    const { model, state, setState, updateKey, additionalUpdateKeyFilters } = props;
    // model which can write to all fields
    const customModel = new Model(model.modelId, Object.fromEntries(Object.entries(model.fields).map(([key, field]) => [
        key,
        {
            ...field,
            visibility: {
                ...field.visibility,
                create: ModelVisibilityHidden,
            },
        },
    ])), model.connector, model.cacheKeys, model.options);
    const { mutateAsync: createOrUpdateRecord } = useModelMutation(customModel);
    const [importDone, setImportDone] = useState(false);
    useEffect(() => {
        setState((prev) => ({
            ...prev,
            importDone,
        }));
    }, [setState, importDone]);
    const [counters, setCounters] = useState({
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
        if (importStarted.current)
            return;
        importStarted.current = true;
        void (async () => {
            setCounters({
                todo: state.data.length,
                success: 0,
                failed: 0,
            });
            let activeRequests = 0;
            await Promise.all(state.data.map(async (record) => {
                // limit to 10 concurrent requests
                while (activeRequests >= 10)
                    await sleep(50);
                activeRequests++;
                let modelRecord = {};
                try {
                    const row = convertImportRow(model, state.conversionScripts, record);
                    modelRecord = row.record;
                    if (updateKey) {
                        const filterKey = model.fields[updateKey].type.stringify(getValueByDot(updateKey, modelRecord));
                        if (filterKey) {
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
                            }
                            else if (rows >= 2) {
                                throw new Error("Update key not unique: " + filterKey);
                            }
                        }
                    }
                    // the review left the fields without a value of a row with an update key
                    // value unchecked, as it may update; when no record has the value, it
                    // creates one, which must not lack a value the create form requires
                    if (!modelRecord.id &&
                        row.unset.length > 0 &&
                        !isImportCreate(updateKey, modelRecord)) {
                        const errors = await model.validate(getImportCreateValues(model, row), undefined, row.unset);
                        if (!isObjectEmpty(errors)) {
                            throw new Error(Object.entries(errors)
                                .map(([name, error]) => model.fields[name].getLabel() + ": " + error)
                                .join("; "));
                        }
                    }
                    await createOrUpdateRecord(modelRecord);
                    setCounters((prev) => ({
                        ...prev,
                        success: prev.success + 1,
                    }));
                }
                catch (e) {
                    // eslint-disable-next-line no-console
                    console.error(e);
                    setCounters((prev) => ({
                        ...prev,
                        failed: prev.failed + 1,
                    }));
                    // only single entry in error log for readability and performance (error spam => massive slowdown)
                    setLastError(JSON.stringify({
                        error: e.toString(),
                        destRecord: modelRecord,
                        sourceRecord: record,
                    }, undefined, 4));
                }
                finally {
                    setCounters((prev) => ({
                        ...prev,
                        todo: prev.todo - 1,
                    }));
                    activeRequests--;
                }
            }));
            setImportDone(true);
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return { counters, lastError };
};
const Step4Import = (props) => {
    const { counters, lastError } = useImportStep4Logic(props);
    const { t } = useCCTranslations();
    return (_jsxs(Grid, { container: true, spacing: 2, children: [_jsx(Grid, { size: 12, children: _jsx(Typography, { children: t("backend-components.crud.import.queue", { COUNT: counters.todo }) }) }), _jsx(Grid, { size: 12, children: _jsx(Typography, { children: t("backend-components.crud.import.success", {
                        COUNT: counters.success,
                    }) }) }), _jsx(Grid, { size: 12, children: _jsx(Typography, { children: t("backend-components.crud.import.failed", {
                        COUNT: counters.failed,
                    }) }) }), _jsx(Grid, { size: 12, children: _jsx(TextField, { multiline: true, fullWidth: true, label: t("backend-components.crud.import.last_error"), value: lastError }) })] }));
};
export default React.memo(Step4Import);
