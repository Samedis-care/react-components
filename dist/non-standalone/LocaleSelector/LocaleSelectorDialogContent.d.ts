import React from "react";
import { LocaleSelectorDialogCommonProps } from "./LocaleSelectorDialog";
export interface LocaleSelectorDialogContentProps extends LocaleSelectorDialogCommonProps {
    /**
     * Called with the row's locale (`"<lang>-<COUNTRY>"`) when a row is picked. The
     * dialog switches the language, reports the pick and closes.
     */
    handleSwitch: (locale: string) => void;
    /**
     * Whether a picked language loads: the rows are disabled, the arrow, page,
     * Home and End keys move nowhere, and a loader covers the list. The row
     * picked last keeps keyboard focus and stays the list's tab stop
     * (`aria-disabled`)
     */
    switching: boolean;
    className?: string;
}
export interface LocaleSelectorEntryData {
    locale: string;
    language_short: string;
    country_short: string;
    country: string;
    language: string;
    native_country: string;
    native_language: string;
}
/**
 * Theme style slots of LocaleSelectorDialogContent
 * (`components.CcLocaleSelectorDialogContent.styleOverrides.<slot>`):
 * - `localeList`: the area below the search box that holds the rows. It also
 *   draws the list's keyboard focus ring (`& [role="listbox"]:focus-visible`),
 *   shown while the list holds focus for a row that is scrolled out of view. It
 *   is `position: relative`, the box that the loader (a FormLoaderOverlay) covers
 *   while a picked language loads, so the loader leaves the search box and the
 *   dialog's title and close button free
 * - `noLocalesMessage`: the message that replaces the rows when there are none:
 *   that no country or language matches the search, or, when `supportedLocales`
 *   leaves the list without a row, that no language is available
 * - `searchStatus`: the visually hidden status region (`role="status"`) that
 *   states the number of rows, or the message that replaces them
 */
export type LocaleSelectorDialogContentClassKey = "localeList" | "noLocalesMessage" | "searchStatus";
declare const _default: React.MemoExoticComponent<(inProps: LocaleSelectorDialogContentProps) => React.JSX.Element>;
export default _default;
