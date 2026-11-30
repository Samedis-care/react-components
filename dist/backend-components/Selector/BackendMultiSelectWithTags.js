import { jsx as _jsx } from "react/jsx-runtime";
import React, { useCallback, useMemo } from "react";
import { useThemeProps } from "@mui/material";
import { MultiSelectWithTags, } from "../../standalone";
import { useSelectedCache, } from "./BackendMultiSelect";
import useDebouncedLoad from "./useDebouncedLoad";
/**
 * Backend connected MultiSelectWithTags
 * @remarks Doesn't support custom data
 * @constructor
 */
const BackendMultiSelectWithTags = (inProps) => {
    const props = useThemeProps({
        props: inProps,
        name: "CcBackendMultiSelectWithTags",
    });
    const { groupModel, convGroup, getGroupDataEntries, dataModel, convData, switchFilterNameData, switchFilterNameGroup, initialData, onChange, groupSearchDebounceTime, dataSearchDebounceTime, selected: selectedIds, dataSort, groupSort, lruGroup, lruData, error, busy, ...selectorProps } = props;
    const { handleSelect, selected, loadError, loading, convert } = useSelectedCache({
        model: dataModel,
        modelToSelectorData: convData,
        initialData,
        onSelect: onChange,
        selected: selectedIds,
    });
    const loadGroupEntries = useCallback(async (data) => {
        return getGroupDataEntries(await groupModel.getCached(data.value));
    }, [getGroupDataEntries, groupModel]);
    const loadGroupOptions = useCallback(async (query, switchValue) => {
        const [records, meta] = await groupModel.index({
            page: 1,
            quickFilter: query,
            sort: groupSort,
            additionalFilters: switchFilterNameGroup
                ? { [switchFilterNameGroup]: switchValue }
                : undefined,
        });
        return {
            options: await Promise.all(records.map((record) => Promise.resolve(convGroup(record)))),
            total: meta.filteredRows ?? meta.totalRows,
        };
    }, [convGroup, groupModel, groupSort, switchFilterNameGroup]);
    const loadDataOptions = useCallback(async (query, switchValue) => {
        const [records, meta] = await dataModel.index({
            page: 1,
            quickFilter: query,
            sort: dataSort,
            additionalFilters: switchFilterNameData
                ? { [switchFilterNameData]: switchValue }
                : undefined,
        });
        return {
            options: await Promise.all(records.map(convert)),
            total: meta.filteredRows ?? meta.totalRows,
        };
    }, [convert, dataModel, dataSort, switchFilterNameData]);
    const handleLoadGroupRecord = useCallback(async (id) => {
        const [data] = await groupModel.getCached(id);
        return convGroup(data);
    }, [groupModel, convGroup]);
    const lruGroupConfig = useMemo(() => lruGroup
        ? {
            ...lruGroup,
            loadData: handleLoadGroupRecord,
        }
        : undefined, [lruGroup, handleLoadGroupRecord]);
    const handleLoadDataRecord = useCallback(async (id) => {
        const [data] = await dataModel.getCached(id);
        return convert(data);
    }, [dataModel, convert]);
    const lruDataConfig = useMemo(() => lruData
        ? {
            ...lruData,
            loadData: handleLoadDataRecord,
        }
        : undefined, [lruData, handleLoadDataRecord]);
    const debouncedGroupLoad = useDebouncedLoad(loadGroupOptions, groupSearchDebounceTime ?? 500);
    const debouncedDataLoad = useDebouncedLoad(loadDataOptions, dataSearchDebounceTime ?? 500);
    return (_jsx(MultiSelectWithTags, { ...selectorProps, error: error || loadError, busy: busy || loading, onChange: handleSelect, selected: selected, loadGroupEntries: loadGroupEntries, loadDataOptions: debouncedDataLoad, loadGroupOptions: debouncedGroupLoad, ...(switchFilterNameGroup || switchFilterNameData
            ? { displaySwitch: true, switchLabel: props.switchLabel }
            : { displaySwitch: false }), lruGroup: lruGroupConfig, lruData: lruDataConfig }));
};
export default React.memo(BackendMultiSelectWithTags);
