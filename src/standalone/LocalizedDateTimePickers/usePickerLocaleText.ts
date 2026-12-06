import { useMemo } from "react";
// reads the theme's texts as MUI's LocalizationProvider itself reads them,
// through MUI's useThemeProps; no CC component resolves its props here
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { useThemeProps } from "@mui/material";
import {
	type PickersInputLocaleText,
	type PickersLocaleText,
	usePickerTranslations,
} from "@mui/x-date-pickers";
import { DEFAULT_LOCALE } from "@mui/x-date-pickers/locales";
import useMuiLocaleData from "./useMuiLocaleData";

/** Reads the theme's default props of MUI's `LocalizationProvider` alone */
const NO_PROPS: { localeText?: PickersInputLocaleText } = {};

/**
 * The MUI picker texts (`localeText`) of a picker of the library: those of the
 * components-care language (see `useMuiLocaleData`), under every text the app
 * sets for MUI's pickers, in the theme
 * (`components.MuiLocalizationProvider.defaultProps.localeText`) or on a
 * `LocalizationProvider` above the picker. The language takes the place of
 * MUI's English texts, which are under the app's for MUI's own pickers, and
 * the picker's own `localeText` prop goes over them all, as in MUI. A text the
 * app does not set follows the language when it changes; a complete MUI
 * locale the app sets (`createTheme(theme, deDE)`) sets every text, in every
 * language, as it does for MUI's own pickers.
 *
 * MUI hands a provider's texts on filled up with its English ones, so a text
 * a `LocalizationProvider` sets to MUI's own English one (the same string or
 * function) is read as not set, and the language's shows. The theme's texts
 * are read as they are.
 * @returns The `localeText` to hand to the picker's `LocalizationProvider`
 */
const usePickerLocaleText = (): PickersInputLocaleText => {
	const languageTexts = useMuiLocaleData();
	// MUI's English texts, under the theme's and those of every provider above
	const appTexts = usePickerTranslations();
	const { localeText: themeTexts } = useThemeProps({
		props: NO_PROPS,
		name: "MuiLocalizationProvider",
	});
	return useMemo(() => {
		const texts: PickersInputLocaleText = { ...languageTexts };
		const isSetByApp = (key: keyof PickersLocaleText) =>
			(!!themeTexts && key in themeTexts) ||
			appTexts[key] !== DEFAULT_LOCALE[key];
		(Object.keys(appTexts) as (keyof PickersLocaleText)[]).forEach(
			<K extends keyof PickersLocaleText>(key: K) => {
				if (isSetByApp(key)) texts[key] = appTexts[key];
			},
		);
		return texts;
	}, [languageTexts, appTexts, themeTexts]);
};

export default usePickerLocaleText;
