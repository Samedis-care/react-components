import {
	Input,
	InputLabelProps,
	InputProps,
	OutlinedInput,
	OutlinedInputProps,
	styled,
	TextField,
	TextFieldProps,
	Theme,
	// reads the variant MUI's PickersTextField takes from the theme, as MUI
	// reads it; no CC component resolves its props here
	// eslint-disable-next-line @typescript-eslint/no-restricted-imports
	useThemeProps,
} from "@mui/material";
import React from "react";
import { PickersTextField, PickersTextFieldProps } from "@mui/x-date-pickers";
import wrapperRootShouldForwardProp from "../../utils/internal/wrapperRootShouldForwardProp";
import combineClassNames from "../../utils/combineClassNames";

export interface UIInputProps {
	warning?: boolean;
	/**
	 * Does the value differ from the server-side value?
	 * @remarks Presentational only; set by the form engine from `RenderParams.dirty`.
	 */
	dirty?: boolean;
}

export type UiKitInputClassKey = "root";
export type UiKitInputProps = UIInputProps & InputProps;
export type UiKitInputOutlinedClassKey = "root";
export type UiKitInputOutlinedProps = UIInputProps & OutlinedInputProps;
export type UiKitTextFieldClassKey = "root";
export type UiKitTextFieldProps = UIInputProps & TextFieldProps;
export type UiKitPickersTextFieldProps = UIInputProps & PickersTextFieldProps;

const inputStyles = ({ theme }: { theme: Theme }) => ({
	paddingTop: 0,
	paddingRight: theme.spacing(2),
	paddingBottom: 0,
	paddingLeft: theme.spacing(2),
	"& .MuiAutocomplete-endAdornment": {
		right: theme.spacing(2),
	},
});

export const UiKitInput: React.ComponentType<UiKitInputProps> = styled(Input, {
	name: "CcUiKitInput",
	slot: "root",
	// Input applies `classes`, which a root slot would keep back
	shouldForwardProp: wrapperRootShouldForwardProp,
})<UiKitInputProps>(inputStyles);
export const UiKitInputOutlined: React.ComponentType<UiKitInputOutlinedProps> =
	styled(OutlinedInput, {
		name: "CcUiKitInputOutlined",
		slot: "root",
		// OutlinedInput applies `classes`, which a root slot would keep back
		shouldForwardProp: wrapperRootShouldForwardProp,
	})<UiKitInputOutlinedProps>(inputStyles);
export const UiKitTextField: React.ComponentType<UiKitTextFieldProps> = styled(
	TextField,
	{
		name: "CcUiKitTextField",
		slot: "root",
		// TextField applies `classes`, which a root slot would keep back
		shouldForwardProp: wrapperRootShouldForwardProp,
	},
)<UiKitTextFieldProps>(({ theme }) => ({
	"& .MuiInput-root": inputStyles({ theme }),
}));

const UiKitPickersTextFieldRoot = styled(PickersTextField, {
	name: "CcUiKitPickersTextField",
	slot: "root",
	// PickersTextField applies `classes`, which a root slot would keep back
	shouldForwardProp: wrapperRootShouldForwardProp,
})<UiKitPickersTextFieldProps>(({ theme }) => ({
	// the pickers render an input of their own, not MUI's Input, and MUI X's
	// class names on it don't tell the standard variant from the filled one
	"&.CcUiKitPickersTextField-standard .MuiPickersInputBase-root": inputStyles({
		theme,
	}),
}));

/**
 * MUI X's `PickersTextField` with the input styles of {@link UiKitTextField},
 * so that a date lines up with the text of the text fields around it: in the
 * standard variant, its input has no vertical and 16px horizontal padding. The
 * variant is the `variant` prop, else the theme's
 * `MuiPickersTextField.defaultProps.variant`, as for PickersTextField itself.
 * As with {@link UiKitTextField}, the outlined and filled variants keep MUI X's
 * own padding. Used by PickersTextFieldWithHelp.
 */
export const UiKitPickersTextField: React.ComponentType<UiKitPickersTextFieldProps> =
	React.memo(
		React.forwardRef(function UiKitPickersTextField(
			props: UiKitPickersTextFieldProps,
			ref: React.ForwardedRef<HTMLDivElement>,
		) {
			const { variant = "outlined" } = useThemeProps({
				props,
				name: "MuiPickersTextField",
			});
			return (
				<UiKitPickersTextFieldRoot
					ref={ref}
					{...props}
					className={combineClassNames([
						props.className,
						variant === "standard" && "CcUiKitPickersTextField-standard",
					])}
				/>
			);
		}),
	);

export const InputLabelConfig: InputLabelProps = {
	shrink: true,
};
