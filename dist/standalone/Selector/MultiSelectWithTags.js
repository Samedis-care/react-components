import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, } from "react";
import { Box, styled, Typography, useThemeProps } from "@mui/material";
import SingleSelect from "../../standalone/Selector/SingleSelect";
import MultiSelectWithoutGroup from "./MultiSelectWithoutGroup";
import uniqueArray from "../../utils/uniqueArray";
import Loader from "../Loader";
import combineClassNames from "../../utils/combineClassNames";
import { labelWithDirtyMarker } from "../UIKit/MuiFieldState";
import useCCTranslations from "../../utils/useCCTranslations";
import visuallyHidden from "../../utils/internal/visuallyHidden";
const Root = styled("div", { name: "CcMultiSelectWithTags", slot: "root" })({
    position: "relative",
});
const GroupInputLabel = styled("label", {
    name: "CcMultiSelectWithTags",
    slot: "groupInputLabel",
})(visuallyHidden);
const LoadOverlay = styled("div", {
    name: "CcMultiSelectWithTags",
    slot: "loadOverlay",
})({
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    backgroundColor: "rgba(255,255,255,.3)",
    transition: "opacity 500ms cubic-bezier(0.4, 0, 0.2, 1) 500ms",
});
const MultiSelectWithTags = (inProps) => {
    const props = useThemeProps({
        props: inProps,
        name: "CcMultiSelectWithTags",
    });
    const { title, dirty, autoFocus, searchInputLabel, groupInputLabel, selected, added, removed, disabled, busy, autocompleteId, enableIcons, noOptionsText, loadingText, openText, closeText, forceQuery, startTypingToSearchText, loadGroupEntries, loadGroupOptions, loadDataOptions, onChange, openInfo, getIdOfData, lruGroup, lruData, sortCompareFn, className, classes, filterIds, } = props;
    const { t } = useCCTranslations();
    const id = useId();
    const titleId = `${id}-title`;
    const groupFieldId = `${autocompleteId || id}-group-select`;
    const switchShown = !!props.displaySwitch;
    const defaultSwitchValue = !!(switchShown && props.defaultSwitchValue);
    const [selectedGroups, setSelectedGroups] = useState([]);
    const [switchValue, setSwitchValue] = useState(defaultSwitchValue);
    // hiding the switch turns its filter off, and showing it starts it at
    // defaultSwitchValue again. Reset while rendering, not in an effect, so the loads this
    // render starts (e.g. for a new selection) already get the new value.
    const [switchWasShown, setSwitchWasShown] = useState(switchShown);
    if (switchWasShown !== switchShown) {
        setSwitchWasShown(switchShown);
        setSwitchValue(defaultSwitchValue);
    }
    const [loadingGroupRecords, setLoadingGroupRecords] = useState(false);
    const getIdDefault = useCallback((data) => data.value, []);
    const getId = getIdOfData ?? getIdDefault;
    const rootRef = useRef(null);
    /** pointerType of the last press in the control, null after a key press */
    const lastPointerTypeRef = useRef(null);
    /** the group field gets focus back after a group pick, see handleGroupSelect */
    const keepGroupFocusRef = useRef(false);
    const getGroupInput = useCallback(() => rootRef.current?.ownerDocument.getElementById(groupFieldId) ?? null, [groupFieldId]);
    // autoFocus applies when the control mounts: the group field remounts later (its
    // refreshToken, after a group pick or a switch toggle) and must not take focus then
    const [groupAutoFocus, setGroupAutoFocus] = useState(!!autoFocus);
    useEffect(() => setGroupAutoFocus(false), []);
    // remove selected groups if an item has been unselected
    useEffect(() => {
        const selectedIds = selected.map(getId);
        setSelectedGroups((oldSelectedGroups) => oldSelectedGroups.filter((group) => !group.items.find((item) => !selectedIds.includes(item))));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selected]);
    // The selection, removed entries and handlers of the latest render. A group's entries
    // are merged into the selection as it is when they arrive and reported to the onChange
    // passed last, so a removal or a pick made while they load is kept, and an entry the
    // caller replaced meanwhile (a loading placeholder by its record) is reported as the
    // replacement.
    const latest = useRef({ selected, removed, onChange, getId });
    latest.current = { selected, removed, onChange, getId };
    const handleGroupSelect = useCallback(async (selectedGroup) => {
        if (!selectedGroup || !latest.current.onChange)
            return;
        // the pick blurs the group field, and the reload after the load replaces it, so
        // it gets focus back; not after a touch, whose blur closes the on-screen keyboard
        const groupInput = getGroupInput();
        keepGroupFocusRef.current =
            lastPointerTypeRef.current !== "touch" &&
                !!groupInput &&
                groupInput === groupInput.ownerDocument.activeElement;
        try {
            setLoadingGroupRecords(true);
            const loadedEntries = await loadGroupEntries(selectedGroup);
            const { selected, removed, onChange, getId } = latest.current;
            if (!onChange)
                return;
            // a removed entry comes back as itself: a caller with pending changes restores it
            const groupEntries = loadedEntries.map((entry) => removed?.find((other) => getId(other) === getId(entry)) ?? entry);
            const groupEntryIds = groupEntries.map(getId);
            const combinedArray = [...selected, ...groupEntries];
            setSelectedGroups((prevState) => [
                ...prevState,
                {
                    group: selectedGroup.value,
                    items: groupEntryIds,
                },
            ]);
            onChange(uniqueArray(combinedArray
                .map(getId)
                .map((value) => combinedArray.find((entry) => getId(entry) === value))));
        }
        finally {
            setLoadingGroupRecords(false);
        }
    }, [loadGroupEntries, getGroupInput]);
    // gives focus back to the group field after a group pick, but only from the page:
    // focus the user moved elsewhere during the load stays there
    useLayoutEffect(() => {
        if (!keepGroupFocusRef.current)
            return;
        const groupInput = getGroupInput();
        const active = groupInput?.ownerDocument.activeElement;
        if (groupInput && (!active || active === groupInput.ownerDocument.body))
            groupInput.focus();
        if (!loadingGroupRecords)
            keepGroupFocusRef.current = false;
    });
    const handleKeyDownCapture = useCallback((evt) => {
        lastPointerTypeRef.current = null;
        // the group field is read-only while a group loads: no key opens its list or picks
        if (loadingGroupRecords && evt.target === getGroupInput())
            evt.stopPropagation();
    }, [loadingGroupRecords, getGroupInput]);
    const handlePointerDownCapture = useCallback((evt) => {
        lastPointerTypeRef.current = evt.pointerType;
    }, []);
    const loadGroupOptionsAndProcess = useCallback(async (query) => {
        const selectedGroupIds = selectedGroups.map((group) => group.group);
        const result = await loadGroupOptions(query, switchValue);
        const options = result.options.filter((group) => !selectedGroupIds.includes(group.value));
        return {
            options,
            // total has to count the same population as options, otherwise dropping the
            // already selected groups would report a truncation which isn't there
            total: result.total != null
                ? result.total - (result.options.length - options.length)
                : undefined,
        };
    }, [loadGroupOptions, selectedGroups, switchValue]);
    return (_jsxs(Root, { ref: rootRef, className: combineClassNames([className, classes?.root]), role: "group", "aria-labelledby": titleId, "aria-busy": loadingGroupRecords || !!busy, onKeyDownCapture: handleKeyDownCapture, onPointerDownCapture: handlePointerDownCapture, children: [_jsx(LoadOverlay, { className: classes?.loadOverlay, style: loadingGroupRecords
                    ? { visibility: "visible", opacity: 1 }
                    : { visibility: "hidden", opacity: 0 }, children: _jsx(Loader, {}) }), _jsx(Typography, { id: titleId, variant: "caption", color: "textSecondary", children: labelWithDirtyMarker(title, dirty) }), _jsx(GroupInputLabel, { id: `${groupFieldId}-label`, htmlFor: groupFieldId, className: classes?.groupInputLabel, children: groupInputLabel ||
                    t("standalone.selector.multi-select-with-tags.group-input-label") }), _jsx(SingleSelect, { autocompleteId: groupFieldId, selected: null, onSelect: handleGroupSelect, 
                // the switch filters the group options too, so toggling it reloads them, as it
                // reloads the data field's
                refreshToken: `${selectedGroups.length} ${switchValue}`, onLoad: loadGroupOptionsAndProcess, disabled: disabled, disableSearch: loadingGroupRecords, enableIcons: enableIcons, noOptionsText: noOptionsText, loadingText: loadingText, openText: openText, closeText: closeText, forceQuery: forceQuery, startTypingToSearchText: startTypingToSearchText, lru: lruGroup, autoFocus: groupAutoFocus }), _jsx(Box, { sx: { pt: 3 }, children: _jsx(MultiSelectWithoutGroup, { autocompleteId: autocompleteId, selected: selected, added: added, removed: removed, disabled: disabled, label: searchInputLabel, enableIcons: enableIcons, switchValue: switchValue, setSwitchValue: setSwitchValue, ...(props.displaySwitch
                        ? { displaySwitch: true, switchLabel: props.switchLabel }
                        : { displaySwitch: false }), loadDataOptions: loadDataOptions, openInfo: openInfo, onSelect: onChange, getIdOfData: getId, noOptionsText: noOptionsText, loadingText: loadingText, forceQuery: forceQuery, startTypingToSearchText: startTypingToSearchText, lru: lruData, sortCompareFn: sortCompareFn, filterIds: filterIds }) })] }));
};
export default React.memo(MultiSelectWithTags);
