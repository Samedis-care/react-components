import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import React, { useCallback, useEffect, useId, useMemo, useRef, useState, } from "react";
import TextFieldWithHelp from "../TextFieldWithHelp";
import { ChromePicker } from "react-color";
import { IconButton, InputAdornment, Popover, popoverClasses, styled, } from "@mui/material";
import { Palette as PaletteIcon } from "@mui/icons-material";
import { useRefComposer } from "react-ref-composer";
import useCCTranslations from "../../../utils/useCCTranslations";
import accessSlotProps from "../../../utils/internal/accessSlotProps";
import focusRing from "../../../utils/internal/focusRing";
const anchorOrigin = {
    vertical: "bottom",
    horizontal: "center",
};
const transformOrigin = {
    vertical: "top",
    horizontal: "center",
};
// MUI shows keyboard focus on an IconButton only as a faint ripple, which forced colors drop
const OpenPickerButton = styled(IconButton)(({ theme }) => ({
    "&.Mui-focusVisible": focusRing(theme, 0),
}));
/** What a press focuses; a press on anything else takes focus to the page */
const FOCUSABLE = "input, textarea, select, button, a[href], [tabindex]";
/**
 * Whether the field's input is disabled or read-only, so the picker gives it
 * no color either. The rendered input tells: `slotProps.input` and
 * `slotProps.htmlInput` can lock it, also as functions MUI calls with the
 * field's props.
 */
const isInputLocked = (input) => !!input && (input.disabled || input.readOnly);
/** Two lowercase hex digits for a channel from 0 to 255 */
const hexByte = (channel) => Math.round(channel).toString(16).padStart(2, "0");
/**
 * The color the picker reports: lowercase `#rrggbb`, and `#rrggbbaa` while its
 * alpha is below 1. Read from `rgb`, as react-color's `hex` drops the alpha
 * and calls black at alpha 0 `transparent`.
 */
const toReportedColor = ({ rgb }) => {
    const color = `#${hexByte(rgb.r)}${hexByte(rgb.g)}${hexByte(rgb.b)}`;
    const alpha = Math.round((rgb.a ?? 1) * 255);
    return alpha < 255 ? color + hexByte(alpha) : color;
};
/** `#rgba` or `#rrggbbaa`: a hex color with an alpha */
const HEX_WITH_ALPHA = /^#(?:[0-9a-f]{4}|[0-9a-f]{8})$/i;
/**
 * The color the picker shows for the value. A hex alpha comes in 255ths, the
 * picker's in hundredths: rounded to them, `#33669980`, which the picker
 * reports for 0.5, shows 0.5 again (not 0.50196…). The picker reads any
 * other value itself.
 */
const toPickerColor = (value) => {
    if (!HEX_WITH_ALPHA.test(value))
        return value;
    const digits = value.length === 5 ? value.slice(1).replace(/./g, "$&$&") : value.slice(1);
    const byte = (index) => parseInt(digits.slice(index * 2, index * 2 + 2), 16);
    return {
        r: byte(0),
        g: byte(1),
        b: byte(2),
        a: Math.round((byte(3) / 255) * 100) / 100,
    };
};
/** On the picker's popover while the keyboard opened it */
const KEYBOARD_OPENED_CLASS = "CcColorInput-keyboardOpened";
// the open picker's paper takes focus, and MUI draws no focus on it: a ring
// when the keyboard opened it, none when a pointer did, so the picker looks the
// same as before after a click
const PickerPopover = styled(Popover)(({ theme }) => ({
    [`&.${KEYBOARD_OPENED_CLASS} .${popoverClasses.paper}:focus`]: {
        outline: `2px solid ${theme.palette.primary.main}`,
        outlineOffset: 2,
    },
}));
const ColorInput = (props) => {
    const { onChange, onBlur, disableAlpha, ...fieldProps } = props;
    const { t } = useCCTranslations();
    // null and undefined behave like "": the input stays controlled, and the
    // picker gets a string (react-color throws on null)
    const value = props.value ?? "";
    const pickerColor = useMemo(() => toPickerColor(value), [value]);
    const [pickerAnchor, setPickerAnchor] = useState(null);
    const pickerOpen = pickerAnchor != null;
    // whether the picker was opened without a pointer, from the keyboard: such
    // a click has no click count (detail), a pointer's always has one
    const [pickerFromKeyboard, setPickerFromKeyboard] = useState(false);
    const fieldRef = useRef(null);
    const pickerRef = useRef(null);
    const inputRef = useRef(null);
    const composeInputRef = useRefComposer();
    // the field needs an id the picker can refer to: MUI names its label `${id}-label`
    const generatedId = useId();
    const id = props.id ?? generatedId;
    const openerId = useId();
    const pickerId = useId();
    const openColorPicker = (evt) => {
        // also the click on the palette button while it is disabled, which MUI
        // lets through to the field below it
        if (props.disabled || isInputLocked(inputRef.current))
            return;
        setPickerFromKeyboard(evt.detail === 0);
        setPickerAnchor(evt.currentTarget);
    };
    const closeColorPicker = () => setPickerAnchor(null);
    // A press on a part of the field that takes no focus (the label, the helper
    // text, the space around the input) would take focus out of the field, and
    // report a blur, before its click opens the picker: while focus is in the
    // field, it stays where it is.
    const callerMouseDown = props.onMouseDown;
    const disabled = props.disabled;
    const handleFieldMouseDown = useCallback((evt) => {
        callerMouseDown?.(evt);
        if (disabled || evt.defaultPrevented)
            return;
        const field = evt.currentTarget;
        if (!field.contains(field.ownerDocument.activeElement))
            return;
        const pressed = evt.target;
        const focusable = pressed.closest(FOCUSABLE);
        if (focusable && field.contains(focusable))
            return;
        evt.preventDefault();
    }, [callerMouseDown, disabled]);
    // close the picker when the field gets disabled or its input read-only,
    // checked on the rendered input (see isInputLocked) after new props: the lock
    // comes from `disabled` or `slotProps`, whose functions MUI calls with the
    // field's props
    const closedByLockRef = useRef(false);
    useEffect(() => {
        if (!pickerOpen || !isInputLocked(inputRef.current))
            return;
        closedByLockRef.current = true;
        setPickerAnchor(null);
    }, [pickerOpen, props]);
    // MUI gives focus back to where it was when the picker opened; the palette
    // button, disabled now, cannot take it, while a read-only input can
    useEffect(() => {
        if (pickerOpen || !closedByLockRef.current)
            return;
        closedByLockRef.current = false;
        const input = inputRef.current;
        if (!input || input.disabled)
            return;
        if (fieldRef.current?.contains(input.ownerDocument.activeElement))
            return;
        input.focus();
    }, [pickerOpen]);
    const handleTextFieldChange = (evt) => {
        onChange(evt.target.value);
    };
    const handleColorPickerChange = (color) => {
        onChange(toReportedColor(color));
    };
    // the button's own click: the picker hangs below the field, as on a click into it
    const handleOpenerClick = useCallback((evt) => {
        evt.stopPropagation();
        setPickerFromKeyboard(evt.detail === 0);
        setPickerAnchor(fieldRef.current);
    }, []);
    const openerLabel = t("standalone.uikit.color-input.open-picker");
    const callerSlotProps = props.slotProps;
    const { name } = props;
    // the opener joins TextFieldWithHelp's end adornment, after the caller's own;
    // onBlur moves from the input to the input root, which holds the buttons too
    const slotProps = useMemo(() => ({
        ...callerSlotProps,
        input: (state) => {
            const own = accessSlotProps(state, callerSlotProps?.input);
            const ownEnd = own?.endAdornment;
            const ownRoot = own?.slotProps?.root;
            const ownHtmlInput = accessSlotProps(state, callerSlotProps?.htmlInput);
            // the palette button is disabled with the input, as in MUI's pickers
            const inputLocked = !!(own?.readOnly ||
                own?.disabled ||
                ownHtmlInput?.readOnly ||
                ownHtmlInput?.disabled);
            const root = {
                // names the field in the blur event, for Form's handleBlur
                "data-name": name,
                ...ownRoot,
                onBlur: (event) => {
                    ownRoot?.onBlur?.(event);
                    if (!onBlur)
                        return;
                    // focus that stays in the field, or goes into the open picker
                    // (which hands it back to the field when it closes), has not
                    // left the field; a closing picker is no longer part of it
                    const next = event.relatedTarget;
                    if (next &&
                        (event.currentTarget.contains(next) ||
                            (pickerOpen && pickerRef.current?.contains(next))))
                        return;
                    onBlur(event);
                },
            };
            return {
                ...own,
                slotProps: { ...own?.slotProps, root },
                endAdornment: (_jsxs(InputAdornment, { position: "end", children: [React.isValidElement(ownEnd)
                            ? ownEnd.props.children
                            : ownEnd, _jsx(OpenPickerButton, { id: openerId, onClick: handleOpenerClick, disabled: props.disabled || inputLocked, size: "small", "aria-label": openerLabel, "aria-haspopup": "dialog", "aria-expanded": pickerOpen, "aria-controls": pickerOpen ? pickerId : undefined, children: _jsx(PaletteIcon, {}) })] })),
            };
        },
    }), [
        callerSlotProps,
        name,
        onBlur,
        openerId,
        handleOpenerClick,
        props.disabled,
        openerLabel,
        pickerOpen,
        pickerId,
    ]);
    // the open picker is a modal dialog named after the field, or after its
    // opener when the field has no label; MUI's focus trap focuses its paper
    const pickerSlotProps = useMemo(() => ({
        paper: {
            id: pickerId,
            role: "dialog",
            "aria-modal": true,
            "aria-labelledby": props.label ? `${id}-label` : openerId,
        },
    }), [pickerId, props.label, id, openerId]);
    return (_jsxs(_Fragment, { children: [_jsx(TextFieldWithHelp, { ...fieldProps, ref: fieldRef, inputRef: composeInputRef(inputRef, props.inputRef), id: id, value: value, onChange: handleTextFieldChange, onClick: openColorPicker, onMouseDown: handleFieldMouseDown, multiline: false, slotProps: slotProps }), _jsx(PickerPopover, { ref: pickerRef, className: pickerFromKeyboard ? KEYBOARD_OPENED_CLASS : undefined, open: pickerOpen, anchorEl: pickerAnchor, anchorOrigin: anchorOrigin, transformOrigin: transformOrigin, onClose: closeColorPicker, slotProps: pickerSlotProps, children: _jsx(ChromePicker, { color: pickerColor, disableAlpha: disableAlpha, onChange: handleColorPickerChange }) })] }));
};
/**
 * A text field for a color, with react-color's `ChromePicker` in a popover
 * below it. The palette button at the end of the field ("Choose color", in
 * the library's language) opens the picker, from the pointer or the keyboard,
 * and so does a click anywhere else in the field, except on its info button
 * (`openInfo`) and the touch Clear button; neither while `disabled`. The
 * open picker is a modal dialog named after the field's label. It takes focus,
 * and shows a focus ring when the keyboard opened it. Escape or a
 * click outside closes it, and focus returns to where it was. `onBlur` is
 * called once focus leaves the field, the open picker counting as part of it.
 * The picker reports `#rrggbb`, and `#rrggbbaa` for a color with an alpha;
 * `disableAlpha` hides its alpha controls.
 *
 * A read-only field (`readOnly` in `slotProps.input` or `slotProps.htmlInput`)
 * opens no picker either, and its palette button is disabled, as in MUI's date
 * pickers; the same goes for an input disabled through those slots. An open
 * picker closes when the field becomes disabled or read-only. On read-only,
 * focus goes from the picker to the input, also when the palette button,
 * disabled now, opened it.
 */
export default React.memo(ColorInput);
