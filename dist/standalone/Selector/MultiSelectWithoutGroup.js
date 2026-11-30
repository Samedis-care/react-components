import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useCallback, useId, useMemo, useRef } from "react";
import { Cancel as RemoveIcon, RestoreFromTrash as RestoreIcon, Search as SearchIcon, } from "@mui/icons-material";
import BaseSelector from "./BaseSelector";
import { SmallIconButton, SmallListItemIcon } from "../Small";
import InlineSwitch from "../InlineSwitch";
import { Chip, styled, Typography, useThemeProps } from "@mui/material";
import useCCTranslations from "../../utils/useCCTranslations";
import combineClassNames from "../../utils/combineClassNames";
const Outlined = styled("div", {
    name: "CcMultiSelectWithoutGroup",
    slot: "outlined",
})({
    float: "left",
    backgroundColor: "#cce1f6",
    padding: "0px 20px",
    borderRadius: 20,
    borderColor: "#cce1f6",
    margin: "5px",
    lineHeight: "30px",
    // the label of a removed entry
    "&.CcMultiSelectWithoutGroup-removed > span": {
        textDecoration: "line-through",
    },
});
// the text of a change that is not saved yet, after the label
const ChangeState = styled(Chip, {
    name: "CcMultiSelectWithoutGroup",
    slot: "changeState",
})(({ theme }) => ({
    marginInlineStart: 8,
    // on the paper rather than the chip's tint, where the text has its contrast
    backgroundColor: theme.palette.background.paper,
}));
// typed as InlineSwitch: with options, MUI's typing of styled() merges the members of
// a union of props, and InlineSwitch's "onChange unless disabled" would go unchecked
const StyledInlineSwitch = styled(InlineSwitch, {
    name: "CcMultiSelectWithoutGroup",
    slot: "switch",
})({
    // the switch gets a row of its own above the chips, at the right end, with its label
    // before it
    "& .CcInlineSwitch-switchWrapper": {
        width: "100%",
        direction: "rtl",
        // the label's text keeps the direction of its own words, so punctuation at its
        // end stays there ("Show inactive?", not "?Show inactive")
        "& > label > :last-child": {
            unicodeBidi: "plaintext",
        },
    },
});
const NO_ENTRIES = [];
// the switch's handler without setSwitchValue: its state (switchValue) is its parent's,
// so without a setter a toggle changes nothing
const ignoreSwitchToggle = () => { };
const MultiSelectWithoutGroup = (inProps) => {
    const props = useThemeProps({
        props: inProps,
        name: "CcMultiSelectWithoutGroup",
    });
    const { onSelect, selected, added, removed: removedProp, disabled, enableIcons, loadDataOptions, getIdOfData, refreshToken, switchValue, sortCompareFn, classes, className, filterIds, autocompleteId, ...otherProps } = props;
    const { t } = useCCTranslations();
    // the search field's id, so that its label (`<id>-label`) can describe the switch
    const generatedId = useId();
    const fieldId = autocompleteId || generatedId;
    const getIdDefault = useCallback((data) => data.value, []);
    const getId = getIdOfData ?? getIdDefault;
    const removed = removedProp ?? NO_ENTRIES;
    const selectedIds = useMemo(() => selected.map(getId), [selected, getId]);
    const removedIds = useMemo(() => removed.map(getId), [removed, getId]);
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
        return sortCompareFn
            ? entries.sort((a, b) => sortCompareFn(a.data, b.data))
            : entries;
    }, [added, removed, selected, sortCompareFn]);
    // The selection and handler of the latest render. A removal that waits for canUnselect
    // is applied to the selection as it is once that answers and reported to the handler
    // passed last, so removals that overlap keep each other.
    const latest = useRef({ selected, onSelect });
    latest.current = { selected, onSelect };
    const handleDelete = useCallback(async (evt) => {
        evt.stopPropagation();
        if (!onSelect)
            return;
        // find the item
        const entryToDelete = selected.find((s) => s.value === evt.currentTarget.name);
        if (!entryToDelete) {
            throw new Error("[Components-Care] [MultiSelectWithoutGroups] Entry couldn't be found. entry.value is not set");
        }
        // check that we can delete the item
        if (entryToDelete.canUnselect &&
            !(await entryToDelete.canUnselect(entryToDelete, evt))) {
            return;
        }
        const current = latest.current;
        if (!current.onSelect)
            return;
        // by value, as the click found it: the entries may be new objects by now
        const value = entryToDelete.value;
        // e.g. a second click on its remove button already removed it
        if (!current.selected.some((entry) => entry.value === value))
            return;
        current.onSelect(current.selected.filter((entry) => entry.value !== value));
    }, [onSelect, selected]);
    const handleRestore = useCallback((evt) => {
        evt.stopPropagation();
        const entry = removed.find((s) => s.value === evt.currentTarget.name);
        if (!entry || !onSelect)
            return;
        onSelect([...selected, entry]);
    }, [onSelect, removed, selected]);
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
    const onLoad = useCallback(async (query) => {
        const result = await loadDataOptions(query, !!switchValue);
        return {
            ...result,
            options: result.options.map((entry) => selectedIds.includes(getId(entry))
                ? { ...entry, isDisabled: true, selected: true }
                : entry),
        };
    }, [getId, loadDataOptions, selectedIds, switchValue]);
    return (_jsxs(Typography, { component: "div", className: className, children: [_jsx(BaseSelector, { ...otherProps, autocompleteId: fieldId, onLoad: onLoad, disabled: disabled, enableIcons: enableIcons, 
                // the ids of combinedFilterIds, and the ones the LRU stores
                getIdOfData: getId, selected: null, onSelect: multiSelectHandler, refreshToken: (refreshToken ?? "") +
                    selectedIds.join(",") +
                    (switchValue ?? false).toString(), variant: "standard", startAdornment: _jsx(SearchIcon, { color: disabled ? "disabled" : "primary" }), freeSolo: true, displaySwitch: false, filterIds: combinedFilterIds }), _jsx(StyledInlineSwitch, { visible: !!props.displaySwitch, value: !!switchValue, onChange: props.setSwitchValue ?? ignoreSwitchToggle, label: props.switchLabel, "aria-describedby": otherProps.label ? `${fieldId}-label` : undefined, disabled: disabled, className: classes?.switch, children: listed.map(({ data, changeState }, index) => {
                    // a removed entry is restored where it would be removed
                    const restorable = changeState === "removed";
                    return (_jsxs(Outlined, { className: combineClassNames([
                            classes?.outlined,
                            changeState && `CcMultiSelectWithoutGroup-${changeState}`,
                        ]), children: [enableIcons && (_jsx(SmallListItemIcon, { children: data.icon })), _jsx("span", { children: data.label }), changeState && (_jsx(ChangeState, { size: "small", variant: "outlined", color: changeState === "added" ? "success" : "default", label: t(`standalone.selector.multi-select.change.${changeState}`), className: classes?.changeState })), !disabled && (_jsx(SmallIconButton, { edge: "end", name: data.value, disabled: disabled, onClick: restorable ? handleRestore : handleDelete, "aria-label": t(restorable
                                    ? "standalone.selector.multi-select.restore-item"
                                    : "standalone.selector.multi-select.remove-item", { ITEM: data.label }), children: restorable ? _jsx(RestoreIcon, {}) : _jsx(RemoveIcon, {}) }))] }, index));
                }) })] }));
};
export default React.memo(MultiSelectWithoutGroup);
