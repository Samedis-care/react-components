import { type PickersInputLocaleText } from "@mui/x-date-pickers";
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
declare const usePickerLocaleText: () => PickersInputLocaleText;
export default usePickerLocaleText;
