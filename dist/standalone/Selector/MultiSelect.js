import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useCallback, useContext, useId, useMemo, useRef } from "react";
import BaseSelector from "./BaseSelector";
import { Grid, InputLabel, List, Paper, styled, Typography, useThemeProps, } from "@mui/material";
import MultiSelectEntry from "./MultiSelectEntry";
import { showConfirmDialogBool } from "../../non-standalone/Dialog/Utils";
import { DialogContext } from "../../framework/DialogContextProvider";
import useCCTranslations from "../../utils/useCCTranslations";
import combineClassNames from "../../utils/combineClassNames";
import { withMuiFieldState } from "../UIKit/MuiFieldState";
const Root = styled(Grid, {
    name: "CcMultiSelect",
    slot: "root",
})({});
const SelectedEntry = styled(Grid, {
    name: "CcMultiSelect",
    slot: "selectedEntry",
})(({ theme }) => ({
    border: `1px solid rgba(0, 0, 0, 0.23)`,
    borderTop: 0,
    borderRadius: `0px 0px ${theme.shape.borderRadius}px ${theme.shape.borderRadius}px`,
    // read-only: no search field above, so the box is closed on all sides
    "&.CcMultiSelect-readOnly": {
        borderTop: `1px solid rgba(0, 0, 0, 0.23)`,
        borderRadius: theme.shape.borderRadius,
    },
}));
// a span: it names the list, there is no control to label
const SpanLabel = (props) => (_jsx(InputLabel, { component: "span", ...props }));
// the read-only selector's label, drawn as BaseSelector draws the label of its field
const ReadOnlyLabel = withMuiFieldState(styled(SpanLabel, {
    name: "CcMultiSelect",
    slot: "label",
})({
    position: "relative",
    transform: "translate(0,0) scale(0.75)",
    zIndex: "unset",
}), "children");
// "No entries" of an empty read-only selector, where an entry's text would be
const EmptyText = styled(Typography, {
    name: "CcMultiSelect",
    slot: "empty",
})(({ theme }) => ({
    padding: "12px 8px",
    color: theme.palette.text.secondary,
}));
const StyledBaseSelector = styled(BaseSelector, {
    name: "CcMultiSelect",
    slot: "selector",
})(({ theme, ownerState: { selected } }) => ({
    "& .MuiAutocomplete-inputRoot": {
        borderRadius: selected
            ? `${theme.shape.borderRadius}px ${theme.shape.borderRadius}px 0px 0px`
            : undefined,
    },
})); // tradeoff: remove ownerState from type config, but keep generics
const NO_ENTRIES = [];
const MultiSelect = (inProps) => {
    const props = useThemeProps({ props: inProps, name: "CcMultiSelect" });
    const { onLoad, onSelect, selected, added, enableIcons, selectedEntryRenderer, disabled, readOnly, label, error, dirty, busy, getIdOfData, selectedSort, confirmDelete, className, classes, filterIds, refreshToken, } = props;
    const { t } = useCCTranslations();
    const labelId = useId();
    const getIdDefault = useCallback((data) => data.value, []);
    const getId = getIdOfData ?? getIdDefault;
    const removed = props.removed ?? NO_ENTRIES;
    const selectedIds = useMemo(() => selected.map(getId), [getId, selected]);
    const removedIds = useMemo(() => removed.map(getId), [getId, removed]);
    // the selected entries are filtered out of the options on top of whatever the caller
    // wants filtered, and so are the removed ones: they come back through their restore button
    const combinedFilterIds = useMemo(() => [...(filterIds ?? []), ...selectedIds, ...removedIds], [filterIds, selectedIds, removedIds]);
    const listed = useMemo(() => {
        const entries = [
            ...selected.map((data) => ({
                data,
                changeState: added?.includes(data.value)
                    ? "added"
                    : undefined,
            })),
            ...removed.map((data) => ({ data, changeState: "removed" })),
        ];
        return selectedSort
            ? entries.sort((a, b) => selectedSort(a.data, b.data))
            : entries;
    }, [added, removed, selected, selectedSort]);
    const EntryRender = selectedEntryRenderer || MultiSelectEntry;
    const multiSelectHandler = useCallback((data) => {
        if (!data)
            return;
        // an entry is selected once: the options drop a picked one only once they reload,
        // and free text can be typed again. Free text has no id of getIdOfData's kind,
        // so it is compared by its value.
        if (data.freeSolo
            ? selected.some((entry) => entry.value === data.value)
            : selectedIds.includes(getId(data)))
            return;
        const selectedOptions = [...selected, data];
        if (onSelect)
            onSelect(selectedOptions);
    }, [getId, onSelect, selected, selectedIds]);
    const multiSelectLoadHandler = useCallback(async (query, switchValue) => {
        const result = await onLoad(query, switchValue);
        return {
            ...result,
            options: result.options.map((entry) => selectedIds.includes(getId(entry))
                ? { ...entry, isDisabled: true, selected: true }
                : entry),
        };
    }, [getId, onLoad, selectedIds]);
    const dialogContext = useContext(DialogContext); // this is standalone, so this has to be optional. framework might not be present.
    if (confirmDelete && !dialogContext) {
        throw new Error("[Components-Care] You enabled MultiSelect.confirmDelete, but no DialogContext can be found.");
    }
    const genericDeleteConfirm = useCallback(async (evt) => {
        if (evt.shiftKey)
            return true;
        if (!dialogContext)
            return true;
        const [pushDialog] = dialogContext;
        return showConfirmDialogBool(pushDialog, {
            title: t("standalone.selector.multi-select.delete-confirm.title"),
            message: t("standalone.selector.multi-select.delete-confirm.message"),
            textButtonYes: t("standalone.selector.multi-select.delete-confirm.yes"),
            textButtonNo: t("standalone.selector.multi-select.delete-confirm.no"),
        });
    }, [dialogContext, t]);
    // The selection and handler of the latest render. A removal that waits for canUnselect
    // or the confirmDelete question is applied to the selection as it is once that answers
    // and reported to the handler passed last, so removals that overlap keep each other.
    const latest = useRef({ selected, onSelect });
    latest.current = { selected, onSelect };
    const handleDelete = useCallback((entry, evt) => {
        evt.stopPropagation(); // don't trigger onClick event on item itself
        void (async () => {
            let canDelete = true;
            if (entry.canUnselect) {
                canDelete = await entry.canUnselect(entry, evt);
            }
            else if (confirmDelete) {
                canDelete = await genericDeleteConfirm(evt);
            }
            const current = latest.current;
            if (!canDelete || !current.onSelect)
                return;
            // e.g. a second click on its remove button already removed it
            if (!current.selected.some((s) => s.value === entry.value))
                return;
            current.onSelect(current.selected.filter((s) => s.value !== entry.value));
        })();
    }, [genericDeleteConfirm, confirmDelete]);
    const handleRestore = useCallback((entry, evt) => {
        evt.stopPropagation(); // don't trigger onClick event on item itself
        if (!onSelect)
            return;
        onSelect([...selected, entry]);
    }, [onSelect, selected]);
    // each listed entry's handlers, bound to it, so that an entry can call them from any
    // element (a Chip's onDelete, a menu item), not only from a button that names it
    const entryHandlers = useMemo(() => listed.map(({ data }) => ({
        remove: (evt) => {
            handleDelete(data, evt);
        },
        restore: (evt) => {
            handleRestore(data, evt);
        },
    })), [handleDelete, handleRestore, listed]);
    const handleSetData = useCallback((newValue) => {
        if (!onSelect)
            return;
        onSelect(selected.map((entry) => getId(entry) === getId(newValue) ? newValue : entry));
    }, [getId, onSelect, selected]);
    const locked = disabled || readOnly;
    const entries = listed.length > 0 && (_jsx(List, { disablePadding: true, "aria-labelledby": readOnly && label ? labelId : undefined, "aria-busy": busy || undefined, children: listed.map(({ data, changeState }, index) => (_jsx(EntryRender, { enableDivider: listed.length === index - 1, enableIcons: enableIcons, handleDelete: locked || data.noDelete || changeState === "removed"
                ? undefined
                : entryHandlers[index].remove, changeState: changeState, handleRestore: locked || changeState !== "removed"
                ? undefined
                : entryHandlers[index].restore, data: data, setData: handleSetData, iconSize: props.iconSize }, getId(data) || index.toString(16)))) }));
    if (readOnly) {
        return (_jsxs(Root, { size: "grow", container: true, className: combineClassNames([className, classes?.root]), children: [label && (_jsx(Grid, { size: 12, children: _jsx(ReadOnlyLabel, { id: labelId, shrink: true, disableAnimation: true, error: !!error, dirty: dirty, className: classes?.label, children: label }) })), _jsx(SelectedEntry, { size: 12, className: combineClassNames([
                        classes?.selectedEntry,
                        "CcMultiSelect-readOnly",
                    ]), children: _jsx(Paper, { elevation: 0, children: entries || (_jsx(EmptyText, { className: classes?.empty, children: t("standalone.selector.multi-select.no-entries") })) }) })] }));
    }
    return (_jsxs(Root, { size: "grow", container: true, className: combineClassNames([className, classes?.root]), children: [_jsx(Grid, { size: 12, children: _jsx(StyledBaseSelector, { ...props, 
                    // @ts-expect-error removed owner state from props to preserve generics
                    ownerState: { selected: listed.length > 0 }, className: classes?.selector, onLoad: multiSelectLoadHandler, selected: null, onSelect: multiSelectHandler, 
                    // not by the removed entries: the token remounts the search field, and a save
                    // that sends a removal must leave the focus and the typed text in it
                    refreshToken: (refreshToken ?? "") + selectedIds.join(","), filterIds: combinedFilterIds }) }), entries && (_jsx(SelectedEntry, { size: 12, className: classes?.selectedEntry, children: _jsx(Paper, { elevation: 0, children: entries }) }))] }));
};
export default React.memo(MultiSelect);
