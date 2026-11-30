import { createElement as _createElement } from "react";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React, { useCallback, useEffect, useId, useMemo, useState, } from "react";
import { Autocomplete, Divider, Grid, IconButton, InputAdornment, InputLabel, ListItemText, Paper, Popper, styled, Typography, useThemeProps, } from "@mui/material";
import { Add as AddIcon, ExpandMore, Info as InfoIcon, } from "@mui/icons-material";
import TextFieldWithHelp from "../UIKit/TextFieldWithHelp";
import { SelectorSmallListItemButton, SmallListItemIcon, } from "../../standalone/Small";
import combineClassNames from "../../utils/combineClassNames";
import { setLocalStorageState, useLocalStorageState, } from "../../utils/useStorageState";
import InlineSwitch from "../InlineSwitch";
import useCCTranslations from "../../utils/useCCTranslations";
import uniqueArray from "../../utils/uniqueArray";
import Checkbox from "../UIKit/Checkbox";
import { withMuiFieldState } from "../UIKit/MuiFieldState";
export const getStringLabel = (data) => typeof data === "string"
    ? data
    : Array.isArray(data.label)
        ? data.label[0]
        : data.label;
export const getReactLabel = (data) => Array.isArray(data.label) ? data.label[1] : data.label;
export const modifyReactLabel = (data, cb) => ({
    ...data,
    label: [getStringLabel(data), cb(getReactLabel(data))],
});
/**
 * On load handler for selectors using a local dataset
 * Performs a case-insensitive label search
 * @param data The data set
 */
export const selectorLocalLoadHandler = (data) => (query) => {
    query = query.toLowerCase();
    return {
        options: uniqueArray([
            ...data.filter((entry) => getStringLabel(entry).toLowerCase().startsWith(query)),
            ...data.filter((entry) => getStringLabel(entry).toLowerCase().includes(query)),
        ]),
    };
};
const EMPTY_LRU = [];
const isLruIds = (data) => Array.isArray(data) && data.every((entry) => typeof entry === "string");
/**
 * Update the IDs in an LRU cache, e.g. to replace an ID that changed
 * @param storageKey The LRU storage key (SelectorLruOptions.storageKey)
 * @param update Returns the new IDs (most recent first) from the current ones
 * @remarks The mounted selectors using the key show the change at once
 */
export const updateSelectorLru = (storageKey, update) => setLocalStorageState(storageKey, EMPTY_LRU, isLruIds, update);
const StyledAutocomplete = styled(Autocomplete, {
    name: "CcBaseSelector",
    slot: "autocomplete",
})({
    "& .MuiAutocomplete-option": {
        padding: 0,
        '&[aria-disabled="true"]': {
            opacity: 1,
        },
    },
});
// typed as InlineSwitch: with options, MUI's typing of styled() merges the members of
// a union of props, and InlineSwitch's "onChange unless disabled" would go unchecked
const StyledInlineSwitch = styled(InlineSwitch, {
    name: "CcBaseSelector",
    slot: "inlineSwitch",
})({});
// the selector renders its label as a sibling of the Autocomplete rather than inside
// the text field, so the dirty marker has to be attached here: withMuiFieldState matches
// the label itself ("&.MuiFormLabel-root::after"), adds the text that says the field is
// modified to the label's children and swallows the flag on the way
const StyledLabel = withMuiFieldState(styled(InputLabel, {
    name: "CcBaseSelector",
    slot: "label",
})({
    position: "relative",
    transform: "translate(0,0) scale(0.75)",
    zIndex: "unset",
    // the switch (displaySwitch) floats on this row. MUI's label clips its overflow,
    // so as wide as the row it would shrink beside the switch and cut its text with
    // an ellipsis; as wide as its text it shares the row only if it fits there and
    // otherwise starts below the switch, with the whole row as it has without one
    width: "max-content",
    maxWidth: "100%",
}), "children");
const StyledIcon = styled("img", {
    name: "CcBaseSelector",
    slot: "icon",
})(({ ownerState: { iconSize } }) => ({
    width: iconSize ?? 32,
    height: iconSize ?? 32,
    objectFit: "contain",
}));
const StyledDivider = styled(Divider, {
    name: "CcBaseSelector",
    slot: "divider",
})({
    width: "100%",
});
const SmallLabelOption = styled(Typography, {
    name: "CcBaseSelector",
    slot: "smallLabel",
})(({ theme }) => ({
    paddingLeft: 16,
    paddingTop: 4,
    color: theme.palette.text.disabled,
}));
const StyledCheckbox = styled(Checkbox, {
    name: "CcBaseSelector",
    slot: "checkbox",
})({
    borderRadius: 4,
    width: 16,
    height: 16,
    marginRight: 10,
});
const SelectedMarker = styled(Grid, {
    name: "CcBaseSelector",
    slot: "selected",
})(({ theme }) => ({
    borderRadius: theme.shape.borderRadius,
    backgroundColor: theme.palette.secondary.main,
    padding: `calc(${theme.spacing(1)} / 2) ${theme.spacing(1)}`,
}));
export const BaseSelectorLruOptionCssClassName = "components-care-base-selector-lru-option";
const OptionListItem = styled(SelectorSmallListItemButton, {
    name: "CcBaseSelector",
    slot: "listItem",
})(({ theme }) => ({
    paddingLeft: "16px !important",
    paddingRight: "16px !important",
    paddingTop: 6,
    paddingBottom: 6,
    [`&.${BaseSelectorLruOptionCssClassName}`]: {
        backgroundColor: theme.palette.background.default,
        "&:hover": {
            backgroundColor: theme.palette.background.paper,
        },
    },
}));
const Wrapper = styled(Paper, { name: "CcBaseSelector", slot: "wrapper" })({});
const InfoButton = styled(IconButton, {
    name: "CcBaseSelector",
    slot: "infoBtn",
})({
    padding: 2,
    marginRight: -2,
});
const getOptionDisabled = (option) => !!(!option || option.isDisabled || option.isDivider || option.isSmallLabel);
const getOptionSelected = (option, value) => option.value === (typeof value === "string" ? value : value.value);
const GrowPopper = React.forwardRef(function GrowPopperImpl(props, ref) {
    return (_jsx(Popper, { ...props, ref: ref, style: { ...props.style, width: "unset", minWidth: props.style?.width } }));
});
const autocompleteSlots = { popper: GrowPopper };
export const BaseSelectorContext = React.createContext(null);
const BaseSelector = (
// TypeScript cannot infer Multi from BaseSelectorVariants (a conditional type);
// `multiple?: Multi` lets it infer Multi from the `multiple` prop
inProps) => {
    // typed without the `multiple?: Multi` above, so that `multiple` still narrows
    // `selected` and `onSelect` to the single or the multi select's types below
    const props = useThemeProps({
        props: inProps,
        name: "CcBaseSelector",
    });
    const { variant, refreshToken, onSelect, multiple, selected, label, disabled, required, error, warning, dirty, busy, autoFocus, disableSearch, placeholder, autocompleteId, addNewLabel, onLoad, onAddNew, additionalOptions, enableIcons, noOptionsText, loadingText, startTypingToSearchText, disableTruncationNotice, truncatedLabel, openText, closeText, clearText, disableClearable, openInfo, grouped, noGroupLabel, disableGroupSorting, groupSorter, switchLabel, lru, startAdornment, endAdornment, endAdornmentLeft, forceQuery, defaultQuery, freeSolo, getIdOfData, filterIds, textFieldClasses, textFieldInputClasses, iconSize, classes, className, } = props;
    const getIdDefault = useCallback((data) => data.value, []);
    const getId = getIdOfData ?? getIdDefault;
    // the label sits outside the text field, so it is tied to the input by id, the way
    // MUI's Autocomplete names its list (aria-labelledby `<id>-label`)
    const generatedId = useId();
    const inputId = autocompleteId || generatedId;
    const switchShown = !!props.displaySwitch;
    const defaultSwitchValue = !!(switchShown && props.defaultSwitchValue);
    const [switchValue, setSwitchValue] = useState(defaultSwitchValue);
    // hiding the switch turns its filter off, and showing it starts it at
    // defaultSwitchValue again. Reset while rendering, not in an effect, so the loads this
    // render starts (e.g. for a new selection) already get the new value.
    const [switchWasShown, setSwitchWasShown] = useState(switchShown);
    if (switchWasShown !== switchShown) {
        setSwitchWasShown(switchShown);
        setSwitchValue(defaultSwitchValue);
    }
    const { t } = useCCTranslations();
    const [open, setOpen] = useState(false);
    const actualAddNewLabel = addNewLabel || t("standalone.selector.add-new");
    const [selectorOptions, setSelectorOptions] = useState([]);
    const [loading, setLoading] = useState(null);
    const [query, setQuery] = useState("");
    const [lruIds, setLruIds] = useLocalStorageState(lru?.storageKey, EMPTY_LRU, isLruIds);
    const renderIcon = useCallback((icon) => typeof icon === "string" ? (_jsx(StyledIcon, { src: icon, alt: "", ownerState: { iconSize }, className: classes?.icon })) : (icon), [iconSize, classes?.icon]);
    const defaultRenderer = useCallback((props, data, state) => {
        const { selected } = state;
        if (data.isDivider)
            return (_createElement(StyledDivider, { component: "li", ...props, onClick: undefined, onMouseMove: undefined, onTouchStart: undefined, key: data.value, className: classes?.divider }));
        if (data.isSmallLabel)
            return (_createElement(SmallLabelOption, { component: "li", ...props, key: data.value, onClick: undefined, onMouseMove: undefined, onTouchStart: undefined, variant: "caption", className: classes?.smallLabel }, getReactLabel(data)));
        return (_createElement(OptionListItem, { component: "li", ...props, key: data.value, className: combineClassNames([
                classes?.listItem,
                data.className,
                props.className,
            ]), disabled: data.isDisabled },
            multiple && (_jsx(SmallListItemIcon, { children: _jsx(StyledCheckbox, { checked: selected, className: classes?.checkbox }) })),
            enableIcons && (_jsx(SmallListItemIcon, { children: renderIcon(data.icon) })),
            _jsx(ListItemText, { children: _jsxs(Grid, { container: true, children: [_jsx(Grid, { size: "grow", children: getReactLabel(data) }), data.selected && (_jsx(SelectedMarker, { className: classes?.selected, children: t("standalone.selector.base-selector.selected") }))] }) })));
    }, [
        multiple,
        classes?.divider,
        classes?.smallLabel,
        classes?.listItem,
        classes?.selected,
        classes?.checkbox,
        enableIcons,
        renderIcon,
        t,
    ]);
    const addToLru = useCallback((...addIds) => {
        if (!lru)
            return;
        setLruIds((prev) => [...addIds, ...prev.filter((id) => !addIds.includes(id))].slice(0, lru.count));
    }, [lru, setLruIds]);
    const onChangeHandler = useCallback(async (data, reason) => {
        if (multiple
            ? !Array.isArray(data)
            : !data ||
                !["string", "object"].includes(typeof data) ||
                (typeof data === "object" && !("value" in data))) {
            if (data) {
                // eslint-disable-next-line no-console
                console.warn("[Components-Care] [BaseSelector] Unexpected value passed to handleOptionSelect:", data);
                return;
            }
        }
        const dataNormalized = multiple
            ? // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
                data.map((entry) => typeof entry === "string"
                    ? {
                        value: entry,
                        label: entry,
                        freeSolo: true,
                    }
                    : entry)
            : data
                ? [
                    typeof data === "string"
                        ? {
                            value: data,
                            label: data,
                            freeSolo: true,
                        }
                        : data,
                ]
                : [];
        const selectedNormalized = multiple
            ? selected
            : selected
                ? [selected]
                : [];
        // a blur that changes nothing: MUI has put the committed entry's text into the
        // input, so put the selection's text back
        const keepSelection = () => setQuery(!multiple && selectedNormalized.length > 0
            ? getStringLabel(selectedNormalized[0])
            : "");
        // freeSolo turns on MUI's autoSelect, which commits on blur what the field holds:
        // the highlighted option (on opening, the selection), else the input text.
        // Leaving the field with the selection's own text or record keeps the selection.
        if (!multiple && reason === "blur" && dataNormalized.length > 0) {
            const current = selectedNormalized[0];
            if (dataNormalized[0].freeSolo) {
                const text = getStringLabel(dataNormalized[0]);
                if (current && text === getStringLabel(current)) {
                    keepSelection();
                    return;
                }
                // the list offers no free text entry for an option's exact label
                const option = selectorOptions.find((entry) => !getOptionDisabled(entry) &&
                    !entry.isAddNewButton &&
                    getStringLabel(entry) === text);
                if (option)
                    dataNormalized[0] = option;
            }
            const committed = dataNormalized[0];
            if (current &&
                !committed.freeSolo &&
                !committed.isAddNewButton &&
                !current.freeSolo &&
                getId(committed) === getId(current)) {
                keepSelection();
                return;
            }
        }
        if (dataNormalized.length > 0 &&
            dataNormalized[dataNormalized.length - 1].isAddNewButton) {
            // "Create" highlighted when the field is left (autoSelect) creates nothing
            if (reason === "blur") {
                keepSelection();
                return;
            }
            if (!onAddNew)
                return;
            const created = await onAddNew();
            if (!created)
                return;
            setSelectorOptions((old) => [created, ...old]);
            dataNormalized[dataNormalized.length - 1] = created;
        }
        // single select shows the selected record in the input, so the query has to go.
        // multi select keeps it, so multiple records can be picked from one search.
        if (!multiple)
            setQuery("");
        if (onSelect) {
            if (multiple) {
                onSelect(dataNormalized);
            }
            else {
                onSelect(dataNormalized[0] ?? null);
            }
            if (multiple
                ? dataNormalized.length > selectedNormalized.length
                : dataNormalized.length > 0) {
                const lastRecord = dataNormalized[dataNormalized.length - 1];
                if (!lastRecord.freeSolo)
                    addToLru(getId(lastRecord));
            }
        }
    }, [onSelect, onAddNew, multiple, selected, selectorOptions, addToLru, getId]);
    const context = useMemo(() => ({
        addToLru,
    }), [addToLru]);
    const onSearchHandler = useCallback(async (query) => {
        const addNewEntry = {
            value: "add-new-button",
            label: actualAddNewLabel,
            icon: _jsx(AddIcon, {}),
            isAddNewButton: true,
        };
        const loadTicket = Math.random().toString();
        setLoading(loadTicket);
        let results;
        // trailing entries (truncation notice, add new), appended after sorting so they
        // always stay at the bottom of the list
        const trailingEntries = [];
        const lowerQuery = query.toLowerCase();
        const matchesQuery = (entry) => getStringLabel(entry).toLowerCase().includes(lowerQuery);
        // additional options don't come from the data source, so they must not depend on
        // onLoad running - lru and forceQuery both skip it on an empty query
        const leadingEntries = (additionalOptions ?? []).filter((entry) => !entry.hidden &&
            !filterIds?.includes(getId(entry)) &&
            matchesQuery(entry));
        const lruPrepend = lru?.mode === "prepend";
        // resolves the LRU ids to their data, tagged with the LRU css class.
        // entries loadData skips stay in the LRU, but are not shown
        const loadLruEntries = async () => {
            if (!lru)
                return [];
            const filteredLruIds = filterIds
                ? lruIds.filter((id) => !filterIds.includes(id))
                : lruIds;
            const entries = await Promise.all(filteredLruIds.map((id) => (async (id) => lru.loadData(id))(id).catch((e) => {
                // remove IDs from LRU on backend error
                if (e instanceof Error &&
                    (e.name === "BackendError" || e.name === "RequestBatchingError")) {
                    setLruIds((ids) => ids.filter((oId) => oId !== id));
                }
                return undefined;
            })));
            return entries.filter((entry) => entry && !entry.hidden).map((entry) => ({
                ...entry,
                className: combineClassNames([
                    BaseSelectorLruOptionCssClassName,
                    entry.className,
                ]),
            }));
        };
        // exclusive mode: resolved before deciding, so an LRU where nothing resolves
        // falls back to the data source instead of showing a bare label
        const exclusiveLruEntries = lru && !lruPrepend && query === "" ? await loadLruEntries() : [];
        // prepend mode: LRU block (label, entries, divider) placed in front of the
        // data source's options once those are sorted
        let lruEntries = [];
        if (lru &&
            !lruPrepend &&
            query === "" &&
            (exclusiveLruEntries.length > 0 || lru.forceQuery)) {
            results = [
                onAddNew ? addNewEntry : undefined,
                exclusiveLruEntries.length > 0 && onAddNew
                    ? {
                        label: "",
                        value: "lru-divider",
                        isDivider: true,
                    }
                    : undefined,
                exclusiveLruEntries.length > 0
                    ? {
                        label: t("standalone.selector.base-selector.lru-label"),
                        value: "lru-label",
                        isSmallLabel: true,
                    }
                    : undefined,
                ...exclusiveLruEntries,
            ].filter((entry) => entry);
        }
        else {
            const skipLoad = query === "" && (forceQuery || (lruPrepend && lru?.forceQuery));
            // independent of each other, so they load side by side
            const [loadResult, prependLruEntries] = await Promise.all([
                skipLoad ? null : onLoad(query, switchValue),
                lruPrepend ? loadLruEntries() : [],
            ]);
            if (!loadResult) {
                results = [];
            }
            else {
                results = [...loadResult.options];
                // count what the source returned, before hidden/filterIds are applied below
                const loaded = loadResult.options.length;
                if (!disableTruncationNotice &&
                    loadResult.total != null &&
                    loadResult.total > loaded) {
                    const total = loadResult.total;
                    trailingEntries.push({
                        value: "truncation-label",
                        label: truncatedLabel
                            ? truncatedLabel(loaded, total)
                            : t("standalone.selector.base-selector.truncated", {
                                LOADED: loaded,
                                TOTAL: total,
                            }),
                        isSmallLabel: true,
                    });
                }
            }
            // LRU entries matching the query go on top and are not repeated below
            lruEntries = prependLruEntries.filter(matchesQuery);
            if (lruEntries.length > 0) {
                const lruEntryIds = lruEntries.map(getId);
                results = results.filter((entry) => !lruEntryIds.includes(getId(entry)));
            }
            if (onAddNew) {
                if (results.length + leadingEntries.length + lruEntries.length > 0) {
                    trailingEntries.push({
                        label: "",
                        value: "lru-divider",
                        isDivider: true,
                    });
                }
                trailingEntries.push(addNewEntry);
            }
        }
        // remove hidden
        results = results.filter((result) => !result.hidden);
        if (filterIds) {
            results = results.filter((entry) => !filterIds.includes(getId(entry)));
        }
        if (grouped && !disableGroupSorting) {
            results.sort(groupSorter ??
                ((a, b) => -(b.group ?? noGroupLabel ?? "").localeCompare(a.group ?? noGroupLabel ?? "")));
        }
        if (lruEntries.length > 0) {
            lruEntries = [
                {
                    label: t("standalone.selector.base-selector.lru-label"),
                    value: "lru-label",
                    isSmallLabel: true,
                },
                ...lruEntries,
            ];
            if (results.length > 0) {
                lruEntries.push({
                    label: "",
                    value: "lru-divider-prepend",
                    isDivider: true,
                });
            }
        }
        results = leadingEntries.concat(lruEntries, results, trailingEntries);
        setLoading((prev) => {
            // if another load was started while completing this skip update
            if (prev != loadTicket)
                return prev;
            // otherwise update and finish loading
            setSelectorOptions(results);
            return null;
        });
    }, [
        actualAddNewLabel,
        filterIds,
        lruIds,
        lru,
        grouped,
        disableGroupSorting,
        onAddNew,
        additionalOptions,
        t,
        setLruIds,
        forceQuery,
        disableTruncationNotice,
        truncatedLabel,
        onLoad,
        switchValue,
        getId,
        groupSorter,
        noGroupLabel,
    ]);
    const updateQuery = useCallback((_evt, newQuery, reason) => {
        // MUI resets the input whenever the value changes, which in multi select always
        // means clearing it. Ignore that, so the search survives (de)selecting a record.
        if (multiple &&
            (reason === "reset" ||
                reason === "selectOption" ||
                reason === "removeOption")) {
            return;
        }
        if (multiple && newQuery.length > 1) {
            newQuery = newQuery
                .substring(selected.map(getStringLabel).join(", ").length)
                .trimStart();
        }
        setQuery(newQuery);
    }, [multiple, selected]);
    const handleOpen = useCallback((evt) => {
        setOpen(true);
        const nothingSelected = Array.isArray(selected)
            ? selected.length === 0
            : !selected;
        if (!defaultQuery || disableSearch || !nothingSelected)
            return;
        // MUI resets the text of an input without focus, and a click on the input
        // opens the popup on mousedown, before the input receives focus
        if (evt.target instanceof HTMLInputElement)
            evt.target.focus();
        // typing opens the popup after updating the query, so what was typed wins
        setQuery((prev) => prev || defaultQuery);
    }, [defaultQuery, disableSearch, selected]);
    // search handler
    useEffect(() => {
        if (!open)
            return;
        void onSearchHandler(query);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [query, switchValue]);
    // initial option load and reset options upon selection
    useEffect(() => {
        // multi select keeps the query while selecting, so keep the results matching it
        void onSearchHandler(multiple ? query : "");
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selected, switchValue, refreshToken]);
    // lru change
    useEffect(() => {
        if (query)
            return;
        void onSearchHandler("");
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lruIds.join(",")]);
    const filterOptions = useCallback((options) => options, []);
    return (_jsx(StyledInlineSwitch, { visible: !!props.displaySwitch, value: switchValue, onChange: setSwitchValue, label: switchLabel, "aria-describedby": label ? `${inputId}-label` : undefined, disabled: disabled, className: combineClassNames([className, classes?.inlineSwitch]), children: _jsxs(BaseSelectorContext.Provider, { value: context, children: [label && (_jsx(StyledLabel, { id: `${inputId}-label`, htmlFor: inputId, shrink: true, disableAnimation: true, disabled: disabled, className: classes?.label, required: !!required, error: !!error, dirty: dirty, children: label })), _jsx(Wrapper, { elevation: 0, className: classes?.wrapper, children: _jsx(StyledAutocomplete, { id: inputId, className: classes?.autocomplete, multiple: multiple, disableCloseOnSelect: multiple, open: open, onOpen: handleOpen, onClose: () => {
                            setOpen(false);
                        }, disableClearable: disableClearable, loading: !!loading, loadingText: loadingText ?? t("standalone.selector.base-selector.loading-text"), autoComplete: true, disabled: disabled, selectOnFocus: !disableSearch, options: (() => {
                            let options = [];
                            // add selected to selectorOptions if not present to suppress warnings
                            const selectedArr = multiple
                                ? selected
                                : selected
                                    ? [selected]
                                    : [];
                            // free solo option
                            if (freeSolo &&
                                query &&
                                !(selectorOptions.find((entry) => getStringLabel(entry) === query) ||
                                    selectedArr.find((entry) => getStringLabel(entry) === query)))
                                options.push(
                                // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
                                {
                                    label: query,
                                    value: query,
                                    freeSolo: true,
                                });
                            if (multiple)
                                options = options.concat(selectedArr); // multiple select: show selected on top
                            options = options.concat(selectorOptions);
                            if (!multiple)
                                options = options.concat(selectedArr); // single/multi select: add selected to avoid warning
                            // unique array
                            options = options.filter((value, idx, arr) => arr.findIndex((v2) => v2.value === value.value) === idx);
                            return options;
                        })(), groupBy: grouped
                            ? (option) => option.group ?? noGroupLabel ?? ""
                            : undefined, slots: autocompleteSlots, filterOptions: filterOptions, value: selected, inputValue: query, blurOnSelect: !multiple, onInputChange: updateQuery, popupIcon: _jsx(ExpandMore, {}), autoSelect: freeSolo, freeSolo: freeSolo, noOptionsText: query === "" && (forceQuery || lru?.forceQuery)
                            ? (startTypingToSearchText ??
                                t("standalone.selector.base-selector.start-typing-to-search-text"))
                            : (noOptionsText ??
                                t("standalone.selector.base-selector.no-options-text")), openText: openText ?? t("standalone.selector.base-selector.open-icon-text"), closeText: closeText ??
                            t("standalone.selector.base-selector.close-icon-text"), clearText: clearText ??
                            t("standalone.selector.base-selector.clear-icon-text"), getOptionLabel: getStringLabel, renderOption: defaultRenderer, getOptionDisabled: getOptionDisabled, isOptionEqualToValue: getOptionSelected, onChange: (_event, selectedValue, reason) => onChangeHandler(selectedValue, reason), renderInput: (params) => {
                            const { slotProps: paramSlotProps, ...otherParams } = params;
                            return (_jsx(TextFieldWithHelp, { variant: variant ?? "outlined", ...otherParams, classes: textFieldClasses, slotProps: {
                                    htmlInput: {
                                        ...paramSlotProps.htmlInput,
                                        "aria-busy": busy || undefined,
                                        readOnly: disableSearch,
                                        title: selected && !multiple
                                            ? (selected.titleTooltip ?? getStringLabel(selected))
                                            : undefined,
                                        value: multiple
                                            ? [
                                                selected.map(getStringLabel).join(", "),
                                                paramSlotProps.htmlInput.value,
                                            ].join(" ")
                                            : paramSlotProps.htmlInput.value,
                                    },
                                    input: {
                                        ...paramSlotProps.input,
                                        classes: textFieldInputClasses,
                                        readOnly: disableSearch,
                                        startAdornment: (enableIcons && !multiple
                                            ? renderIcon(selected?.icon)
                                            : undefined) ?? startAdornment,
                                        endAdornment: (() => {
                                            const hasAdditionalElements = openInfo || endAdornment || endAdornmentLeft;
                                            const infoBtn = openInfo && (_jsx(InfoButton, { onClick: openInfo, className: classes?.infoBtn, "aria-label": t("standalone.uikit.info"), children: _jsx(InfoIcon, { color: "disabled" }) }));
                                            return hasAdditionalElements ? (paramSlotProps.input?.endAdornment ? (React.cloneElement(paramSlotProps.input
                                                ?.endAdornment, {}, endAdornmentLeft, ...(paramSlotProps.input
                                                ?.endAdornment).props.children, infoBtn, endAdornment)) : (_jsxs(InputAdornment, { position: "end", children: [endAdornmentLeft, infoBtn, endAdornment] }))) : (paramSlotProps.input?.endAdornment);
                                        })(),
                                    },
                                }, placeholder: placeholder, required: required, error: error, warning: warning, dirty: dirty, autoFocus: autoFocus, 
                                // the Autocomplete has a Clear button of its own
                                disableClearable: true }));
                        } }, `${refreshToken || "no-refresh-token"} ${onAddNew
                        ? `add-new${actualAddNewLabel || "no-add-new-label"}`
                        : "no-add-new"}`) })] }) }));
};
export default React.memo(BaseSelector);
