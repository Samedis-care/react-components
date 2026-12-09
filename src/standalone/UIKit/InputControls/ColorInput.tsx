import React, {
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import TextFieldWithHelp, {
	TextFieldWithHelpProps,
} from "../TextFieldWithHelp";
import { ColorResult, HSLColor, RGBColor } from "react-color";
import {
	IconButton,
	InputAdornment,
	InputAdornmentProps,
	InputBaseComponentProps,
	InputProps,
	Popover,
	popoverClasses,
	PopoverOrigin,
	PopoverProps,
	styled,
	TextFieldProps,
} from "@mui/material";
import { Palette as PaletteIcon } from "@mui/icons-material";
import { useRefComposer } from "react-ref-composer";
import useCCTranslations from "../../../utils/useCCTranslations";
import accessSlotProps from "../../../utils/internal/accessSlotProps";
import focusRing from "../../../utils/internal/focusRing";
import ColorInputPicker from "./ColorInputPicker";

export type ColorInputProps = TextFieldWithHelpProps &
	Omit<
		TextFieldProps,
		"onChange" | "value" | "onClick" | "multiline" | "onBlur"
	> & {
		/**
		 * Called with the new color text: per keystroke with the text as typed,
		 * per change in the picker with lowercase `#rrggbb`, or `#rrggbbaa` for
		 * a color whose alpha is below 1 (set with the picker's alpha slider or
		 * field, or the value's own), and with `""` from the Clear button on
		 * touch devices. The text is not checked, as in MUI's TextField: pass
		 * `error` and `helperText` for text that is no color. A model form's
		 * color field (`TypeColor`) does.
		 * @param newColor The new color, or an empty string
		 */
		onChange: (newColor: string) => void;
		/**
		 * The current color, as text (e.g. `#336699`, `#33669980`). `""` or
		 * `null` for none, which shows an empty field; `undefined` (from untyped
		 * data) is treated like `null`. The picker shows and reports an alpha
		 * in hundredths, its step: `#33669980` opens it on 0.5.
		 */
		value: string | null;
		/**
		 * Hides the picker's alpha slider and field, for colors that should be
		 * opaque. The picker then reports `#rrggbb`, except for a value that
		 * has an alpha of its own (typed, or stored), which it keeps.
		 * @default false
		 */
		disableAlpha?: boolean;
		/**
		 * Called once focus leaves the field: from the input or a button of the
		 * field to anything outside the field and its open picker. Moving
		 * between the input and the buttons, and into the open picker and back,
		 * is not leaving, so a color picked in the picker has already been
		 * reported through `onChange` when this is called.
		 *
		 * Receives the blur event of the field's input root
		 * (`.MuiInputBase-root`, the `currentTarget`), which carries `name` as
		 * `data-name`, so Form's `handleBlur` can be passed as it is; `target`
		 * is the element that lost focus, the input or one of the buttons. Read
		 * the color from `value`, not from the event. A blur handler set on the
		 * input root (`slotProps.input.slotProps.root.onBlur`) is kept and still
		 * sees every blur of the root.
		 */
		onBlur?: React.FocusEventHandler<HTMLElement>;
	};

/** What the field's input root takes, `data-name` included */
type InputRootProps = React.HTMLAttributes<HTMLDivElement> & {
	"data-name"?: string;
};

const anchorOrigin: PopoverOrigin = {
	vertical: "bottom",
	horizontal: "center",
};
const transformOrigin: PopoverOrigin = {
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
const isInputLocked = (input: HTMLInputElement | null) =>
	!!input && (input.disabled || input.readOnly);

/** Two lowercase hex digits for a channel from 0 to 255 */
const hexByte = (channel: number) =>
	Math.round(channel).toString(16).padStart(2, "0");

/**
 * The color the picker reports: lowercase `#rrggbb`, and `#rrggbbaa` while its
 * alpha is below 1. Read from `rgb`, as react-color's `hex` drops the alpha
 * and calls black at alpha 0 `transparent`.
 */
const toReportedColor = ({ rgb }: ColorResult) => {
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
const toPickerColor = (value: string): string | RGBColor => {
	if (!HEX_WITH_ALPHA.test(value)) return value;
	const digits =
		value.length === 5 ? value.slice(1).replace(/./g, "$&$&") : value.slice(1);
	const byte = (index: number) =>
		parseInt(digits.slice(index * 2, index * 2 + 2), 16);
	return {
		r: byte(0),
		g: byte(1),
		b: byte(2),
		a: Math.round((byte(3) / 255) * 100) / 100,
	};
};

/** A color the picker reported, and the color it picked for it */
interface PickedColor {
	/** What the picker reported: `#rrggbb` or `#rrggbbaa` */
	reported: string;
	/** The picked color, finer than the report's whole channels */
	color: HSLColor;
}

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

const ColorInput = (props: ColorInputProps) => {
	const { onChange, onBlur, disableAlpha, ...fieldProps } = props;
	const { t } = useCCTranslations();
	// null and undefined behave like "": the input stays controlled, and the
	// picker gets a string (react-color throws on null)
	const value = props.value ?? "";
	// while the value is the picker's last report, the picker shows the color
	// it picked, not the report read back: the report rounds to whole
	// channels, so a key that moves a dark or greyish color by less than one
	// would not move the picker at all
	const [picked, setPicked] = useState<PickedColor | null>(null);
	const pickerColor = useMemo(
		() => (picked?.reported === value ? picked.color : toPickerColor(value)),
		[picked, value],
	);
	const [pickerAnchor, setPickerAnchor] = useState<HTMLElement | null>(null);
	const pickerOpen = pickerAnchor != null;
	// whether the picker was opened without a pointer, from the keyboard: such
	// a click has no click count (detail), a pointer's always has one
	const [pickerFromKeyboard, setPickerFromKeyboard] = useState(false);
	const fieldRef = useRef<HTMLDivElement>(null);
	const pickerRef = useRef<HTMLDivElement>(null);
	const inputRef = useRef<HTMLInputElement>(null);
	const composeInputRef = useRefComposer<HTMLInputElement>();
	// the field needs an id the picker can refer to: MUI names its label `${id}-label`
	const generatedId = useId();
	const id = props.id ?? generatedId;
	const openerId = useId();
	const pickerId = useId();
	const openColorPicker = (evt: React.MouseEvent<HTMLElement>) => {
		// also the click on the palette button while it is disabled, which MUI
		// lets through to the field below it
		if (props.disabled || isInputLocked(inputRef.current)) return;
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
	const handleFieldMouseDown = useCallback(
		(evt: React.MouseEvent<HTMLDivElement>) => {
			callerMouseDown?.(evt);
			if (disabled || evt.defaultPrevented) return;
			const field = evt.currentTarget;
			if (!field.contains(field.ownerDocument.activeElement)) return;
			const pressed = evt.target as Element;
			const focusable = pressed.closest(FOCUSABLE);
			if (focusable && field.contains(focusable)) return;
			evt.preventDefault();
		},
		[callerMouseDown, disabled],
	);

	// close the picker when the field gets disabled or its input read-only,
	// checked on the rendered input (see isInputLocked) after new props: the lock
	// comes from `disabled` or `slotProps`, whose functions MUI calls with the
	// field's props
	const closedByLockRef = useRef(false);
	useEffect(() => {
		if (!pickerOpen || !isInputLocked(inputRef.current)) return;
		closedByLockRef.current = true;
		setPickerAnchor(null);
	}, [pickerOpen, props]);
	// MUI gives focus back to where it was when the picker opened; the palette
	// button, disabled now, cannot take it, while a read-only input can
	useEffect(() => {
		if (pickerOpen || !closedByLockRef.current) return;
		closedByLockRef.current = false;
		const input = inputRef.current;
		if (!input || input.disabled) return;
		if (fieldRef.current?.contains(input.ownerDocument.activeElement)) return;
		input.focus();
	}, [pickerOpen]);

	const handleTextFieldChange = (evt: React.ChangeEvent<HTMLInputElement>) => {
		onChange(evt.target.value);
	};

	const handleColorPickerChange = useCallback(
		(color: ColorResult) => {
			const reported = toReportedColor(color);
			setPicked({ reported, color: color.hsl });
			onChange(reported);
		},
		[onChange],
	);

	// the button's own click: the picker hangs below the field, as on a click into it
	const handleOpenerClick = useCallback((evt: React.MouseEvent) => {
		evt.stopPropagation();
		setPickerFromKeyboard(evt.detail === 0);
		setPickerAnchor(fieldRef.current);
	}, []);

	const openerLabel = t("standalone.uikit.color-input.open-picker");
	const callerSlotProps = props.slotProps;
	const { name } = props;
	// the opener joins TextFieldWithHelp's end adornment, after the caller's own;
	// onBlur moves from the input to the input root, which holds the buttons too
	const slotProps = useMemo(
		(): TextFieldProps["slotProps"] => ({
			...callerSlotProps,
			input: (state: unknown) => {
				const own = accessSlotProps(
					state,
					callerSlotProps?.input as
						InputProps | ((state: unknown) => InputProps) | undefined,
				);
				const ownEnd = own?.endAdornment;
				const ownRoot = own?.slotProps?.root;
				const ownHtmlInput = accessSlotProps(
					state,
					callerSlotProps?.htmlInput as
						| InputBaseComponentProps
						| ((state: unknown) => InputBaseComponentProps)
						| undefined,
				);
				// the palette button is disabled with the input, as in MUI's pickers
				const inputLocked = !!(
					own?.readOnly ||
					own?.disabled ||
					ownHtmlInput?.readOnly ||
					ownHtmlInput?.disabled
				);
				const root: InputRootProps = {
					// names the field in the blur event, for Form's handleBlur
					"data-name": name,
					...ownRoot,
					onBlur: (event: React.FocusEvent<HTMLDivElement>) => {
						ownRoot?.onBlur?.(event);
						if (!onBlur) return;
						// focus that stays in the field, or goes into the open picker
						// (which hands it back to the field when it closes), has not
						// left the field; a closing picker is no longer part of it
						const next = event.relatedTarget;
						if (
							next &&
							(event.currentTarget.contains(next) ||
								(pickerOpen && pickerRef.current?.contains(next)))
						)
							return;
						onBlur(event);
					},
				};
				return {
					...own,
					slotProps: { ...own?.slotProps, root },
					endAdornment: (
						<InputAdornment position={"end"}>
							{React.isValidElement<InputAdornmentProps>(ownEnd)
								? ownEnd.props.children
								: ownEnd}
							<OpenPickerButton
								id={openerId}
								onClick={handleOpenerClick}
								disabled={props.disabled || inputLocked}
								size="small"
								aria-label={openerLabel}
								aria-haspopup="dialog"
								aria-expanded={pickerOpen}
								aria-controls={pickerOpen ? pickerId : undefined}
							>
								<PaletteIcon />
							</OpenPickerButton>
						</InputAdornment>
					),
				};
			},
		}),
		[
			callerSlotProps,
			name,
			onBlur,
			openerId,
			handleOpenerClick,
			props.disabled,
			openerLabel,
			pickerOpen,
			pickerId,
		],
	);

	// the open picker is a modal dialog named after the field, or after its
	// opener when the field has no label; MUI's focus trap focuses its paper
	const pickerSlotProps = useMemo(
		(): PopoverProps["slotProps"] => ({
			paper: {
				id: pickerId,
				role: "dialog",
				"aria-modal": true,
				"aria-labelledby": props.label ? `${id}-label` : openerId,
			},
		}),
		[pickerId, props.label, id, openerId],
	);

	return (
		<>
			<TextFieldWithHelp
				{...fieldProps}
				ref={fieldRef}
				inputRef={composeInputRef(inputRef, props.inputRef)}
				id={id}
				value={value}
				onChange={handleTextFieldChange}
				onClick={openColorPicker}
				onMouseDown={handleFieldMouseDown}
				multiline={false}
				slotProps={slotProps}
				/*inputProps={{
					...props.inputProps,
					style: {
						...props.inputProps?.style,
						color: value,
					},
				}}*/
			/>

			<PickerPopover
				ref={pickerRef}
				className={pickerFromKeyboard ? KEYBOARD_OPENED_CLASS : undefined}
				open={pickerOpen}
				anchorEl={pickerAnchor}
				anchorOrigin={anchorOrigin}
				transformOrigin={transformOrigin}
				onClose={closeColorPicker}
				slotProps={pickerSlotProps}
			>
				<ColorInputPicker
					color={pickerColor}
					disableAlpha={disableAlpha}
					onChange={handleColorPickerChange}
				/>
			</PickerPopover>
		</>
	);
};

/**
 * A text field for a color, with a color picker in a popover below it, which
 * looks like react-color's `ChromePicker`. The palette button at the end of the field ("Choose color", in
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
 * In the picker, the saturation and brightness area, the hue track and the
 * opacity track are sliders named in the library's language, which Tab
 * reaches. Arrow keys move a slider by 1 (percent, or degree of hue), with
 * Shift by 10, Page Up and Page Down by 10, Home and End to its ends; in the
 * area, Left, Right, Home and End move the saturation, Up, Down and the page
 * keys the brightness. The button beside the picker's text fields ("Change
 * color format") switches them between hex, RGB and HSL. The text fields are
 * named in words in the library's language ("Hex code"; "Red", "Green",
 * "Blue", "Alpha"; "Hue", "Saturation", "Lightness"), with their
 * abbreviations (HEX, R, G, B, A, H, S, L) as captions below them.
 *
 * In forced-colors mode (Windows high contrast) the picker keeps its colors:
 * the area, the tracks, their markers and the swatch. The markers get a ring in
 * the palette's text and background colors, and the area's focus ring is drawn
 * in the palette's focus color, so both stand out on any color.
 *
 * A read-only field (`readOnly` in `slotProps.input` or `slotProps.htmlInput`)
 * opens no picker either, and its palette button is disabled, as in MUI's date
 * pickers; the same goes for an input disabled through those slots. An open
 * picker closes when the field becomes disabled or read-only. On read-only,
 * focus goes from the picker to the input, also when the palette button,
 * disabled now, opened it.
 */
export default React.memo(ColorInput);
