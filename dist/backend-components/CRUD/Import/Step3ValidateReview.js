import { jsx as _jsx } from "react/jsx-runtime";
import React, { useEffect, useMemo } from "react";
import GenericDataPreview from "./GenericDataPreview";
import convertImportRow, { getImportCreateValues, isImportCreate, } from "./convertImportRow";
import isObjectEmpty from "../../../utils/isObjectEmpty";
import useAsyncMemo from "../../../utils/useAsyncMemo";
import useCCTranslations from "../../../utils/useCCTranslations";
import { Loader } from "../../../standalone";
export const useImportStep3Logic = (props) => {
    const { model, state, setState, validate, updateKey } = props;
    const { t } = useCCTranslations();
    // the factory never rejects: what fails for a record is kept in its row
    const { value: records } = useAsyncMemo(() => Promise.all(state.data.map(async (record) => {
        // the record step 4 writes; a row whose conversion throws shows the row
        let modelRecord = null;
        try {
            const row = convertImportRow(model, state.conversionScripts, record);
            modelRecord = row.record;
            // a row that creates a record has its fields without a value validated
            // empty; a row that may update keeps their stored values
            const validation = await model.validate(isImportCreate(updateKey, row.record)
                ? getImportCreateValues(model, row)
                : row.record);
            return [
                modelRecord,
                validate
                    ? { ...(await validate(modelRecord)), ...validation }
                    : validation,
                null,
            ];
        }
        catch (e) {
            return [modelRecord ?? record, {}, e];
        }
    })), [model, state.conversionScripts, state.data, updateKey]);
    const recordsNormalized = useMemo(() => (records ?? []).map((record) => {
        const [data, validation, error] = record;
        // verify that update key is unique in our import data set, otherwise we might create multiple records with the same update key
        const updateKey = props.updateKey;
        if (updateKey && !(updateKey in validation) && data[updateKey]) {
            const recordsWithUpdateKey = (records ?? []).filter((r) => r[0][updateKey] === data[updateKey]);
            if (recordsWithUpdateKey.length > 1) {
                validation[updateKey] = t("backend-components.crud.import.errors.update-key-not-uniq", {
                    UPDATE_KEY: model.fields[updateKey].getLabel(),
                });
            }
        }
        return {
            validation_errors: isObjectEmpty(validation)
                ? "-"
                : Object.entries(validation)
                    .map(([name, error]) => model.fields[name].getLabel() + ": " + error)
                    .join("; "),
            conversion_errors: error?.toString() ?? "-",
            ...data,
        };
    }), [model.fields, props.updateKey, records, t]);
    const everythingOkay = useMemo(() => records
        ? !records.find((record) => !isObjectEmpty(record[1]) || record[2])
        : false, [records]);
    useEffect(() => {
        setState((prev) => ({
            ...prev,
            validationPassed: everythingOkay,
        }));
    }, [setState, everythingOkay]);
    return {
        records,
        recordsNormalized,
        everythingOkay,
    };
};
const Step3ValidateReview = (props) => {
    const { model } = props;
    const { records, recordsNormalized, everythingOkay } = useImportStep3Logic(props);
    const { t } = useCCTranslations();
    if (!records)
        return _jsx(Loader, {});
    return (_jsx(GenericDataPreview, { model: model, data: recordsNormalized, existingDefinition: [
            ...model.toDataGridColumnDefinition().map((columnDef) => ({
                ...columnDef,
                filterable: true,
                sortable: true,
                isLocked: false,
                hidden: false,
            })),
            {
                field: "validation_errors",
                type: "string",
                headerName: t("backend-components.crud.import.validation_errors"),
                filterable: true,
                sortable: true,
                isLocked: false,
                hidden: false,
            },
            {
                field: "conversion_errors",
                type: "string",
                headerName: t("backend-components.crud.import.conversion_errors"),
                filterable: true,
                sortable: true,
                isLocked: false,
                hidden: false,
            },
        ], defaultFilter: everythingOkay
            ? []
            : [
                {
                    field: "validation_errors",
                    filter: {
                        type: "notEqual",
                        value1: "-",
                        value2: "",
                    },
                },
            ] }));
};
export default React.memo(Step3ValidateReview);
