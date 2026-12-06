// resolves the props of MUI's own pickers as MUI's DateTimePicker resolves
// them, through MUI's useThemeProps; no CC component resolves its props here
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { useMediaQuery, useThemeProps } from "@mui/material";

/**
 * A date-time picker's props as MUI's `DateTimePicker` applies them: the props
 * it is given, over the theme's default props of `MuiDateTimePicker`, over
 * those of the variant it renders, `MuiDesktopDateTimePicker` where
 * `desktopModeMediaQuery` matches and `MuiMobileDateTimePicker` where it does
 * not. So an `ampm`, `views`, `format`, limit or `timezone` the theme sets for
 * the pickers is read as the one their field and validation use.
 * @param props The props handed to MUI's `DateTimePicker`
 * @param desktopModeMediaQuery The `desktopModeMediaQuery` handed to it
 * @returns The props with the theme's defaults
 */
const useMuiDateTimePickerProps = <Props extends object>(
	props: Props,
	desktopModeMediaQuery: string,
): Props => {
	// as MUI's DateTimePicker picks the variant it renders
	const isDesktop = useMediaQuery(desktopModeMediaQuery, {
		defaultMatches: true,
	});
	const pickerProps = useThemeProps({ props, name: "MuiDateTimePicker" });
	return useThemeProps({
		props: pickerProps,
		name: isDesktop ? "MuiDesktopDateTimePicker" : "MuiMobileDateTimePicker",
	});
};

export default useMuiDateTimePickerProps;
