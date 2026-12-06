import React, {
	useCallback,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { Grid, InputAdornment, styled } from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import { List, useDynamicRowHeight, useListRef } from "react-window";
import supportedLanguages from "../../assets/data/supported-languages.json";
import countryLanguages from "../../assets/data/country-languages.json";
import LocaleSelectorRow, { LocaleSelectorRowData } from "./LocaleSelectorRow";
import { Search as SearchIcon } from "@mui/icons-material";
import useCCTranslations, {
	useCCLocaleSwitcherTranslations,
} from "../../utils/useCCTranslations";
import useCurrentLocale, {
	useCurrentLanguage,
} from "../../utils/useCurrentLocale";
import sortByLocaleRelevance from "../../utils/sortByLocaleRelevance";
import TextFieldWithHelp from "../../standalone/UIKit/TextFieldWithHelp";
import { LocaleSelectorDialogCommonProps } from "./LocaleSelectorDialog";
import FormLoaderOverlay from "../../standalone/Form/FormLoaderOverlay";
import useListFocusKeeper, {
	ListFocusKeeperContext,
} from "./useListFocusKeeper";
import visuallyHidden from "../../utils/internal/visuallyHidden";
import rowLocaleOf from "./rowLocaleOf";
import searchKey from "../../utils/internal/searchKey";
import useListTypeAhead from "./useListTypeAhead";

export interface LocaleSelectorDialogContentProps extends LocaleSelectorDialogCommonProps {
	/**
	 * Called with the row's locale (`"<lang>-<COUNTRY>"`) when a row is picked. The
	 * dialog switches the language, reports the pick and closes.
	 */
	handleSwitch: (locale: string) => void;
	/**
	 * Whether a picked language loads: the rows are disabled, the arrow, page,
	 * Home and End keys and typing move nowhere, and a loader covers the list.
	 * The row picked last keeps keyboard focus and stays the list's tab stop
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

interface LocaleSelectorEntryFilterData extends LocaleSelectorEntryData {
	/**
	 * The locale in lower case, as `rowLocaleOf` gives the current one
	 */
	locale_lower: string;
	/**
	 * The locale and the four names as the search compares them (`searchKey`)
	 */
	search_keys: string[];
	/**
	 * The country's names, in the UI language and in the row's own language, as
	 * the type-ahead compares them (`searchKey`)
	 */
	country_keys: string[];
}

// the search box and its status region, above the list
const SearchArea = styled("div", {
	name: "CcLocaleSelectorDialogContent",
	slot: "search",
})(({ theme }) => ({
	padding: theme.spacing(0, 2, 1),
}));

const LocaleList = styled(Grid, {
	name: "CcLocaleSelectorDialogContent",
	slot: "localeList",
})(({ theme }) => ({
	// the containing block of the loader's wash: it covers the list while a picked
	// language loads, and leaves the title, the close button and the search box free
	position: "relative",
	height: "calc(75vh - 128px)",
	width: "100%",
	// the dialog is full screen below sm: fill it
	[theme.breakpoints.down("sm")]: {
		height: "auto",
		flex: "1 1 auto",
		minHeight: 70,
	},
	// the list fills the area also when its rows end above the area's bottom, so
	// that a click below the last row focuses the list, as a click on its
	// scrollbar does, and not the dialog
	'& [role="listbox"]': {
		height: "100%",
	},
	// the list holds keyboard focus while the focused row is scrolled out of the
	// rendered range; inside its edges, because the dialog content clips its sides
	'& [role="listbox"]:focus-visible': {
		outline: `2px solid ${theme.palette.primary.main}`,
		outlineOffset: -2,
	},
}));

// looks like MUI's Autocomplete "No options": the secondary text color, and the
// search box's side padding (the dialog content has none)
const NoLocalesMessage = styled("div", {
	name: "CcLocaleSelectorDialogContent",
	slot: "noLocalesMessage",
})(({ theme }) => ({
	color: theme.palette.text.secondary,
	padding: theme.spacing(1.75, 2),
}));

// states the number of rows the search leaves, or why there is none (a live
// region must exist before its text changes, so it is always rendered)
const SearchStatus = styled("div", {
	name: "CcLocaleSelectorDialogContent",
	slot: "searchStatus",
})(visuallyHidden);

/**
 * Theme style slots of LocaleSelectorDialogContent
 * (`components.CcLocaleSelectorDialogContent.styleOverrides.<slot>`):
 * - `search`: the area above the list that holds the search box and the
 *   status region; 16px of padding at its sides and 8px below
 * - `localeList`: the area below the search box that holds the rows. The list
 *   (`& [role="listbox"]`) fills it, also when a search leaves few rows, so a
 *   click below the last row focuses the list. It also draws the list's
 *   keyboard focus ring (`& [role="listbox"]:focus-visible`), shown while the
 *   list holds focus for a row that is scrolled out of view. It
 *   is `position: relative`, the box that the loader (a FormLoaderOverlay) covers
 *   while a picked language loads, so the loader leaves the search box and the
 *   dialog's title and close button free
 * - `noLocalesMessage`: the message that replaces the rows when there are none:
 *   that no country or language matches the search, or, when `supportedLocales`
 *   leaves the list without a row, that no language is available
 * - `searchStatus`: the visually hidden status region (`role="status"`) that
 *   states the number of rows, or the message that replaces them
 */
export type LocaleSelectorDialogContentClassKey =
	"search" | "localeList" | "noLocalesMessage" | "searchStatus";

/**
 * A locale or language as `supportedLocales` entries are compared: lower case, with
 * `_` read as `-` (language tags ignore case; `de_DE` is the POSIX spelling)
 */
const normalizeLocale = (locale: string) =>
	locale.replace(/_/g, "-").toLowerCase();

/**
 * A range of rows, as react-window reports it (indexes, both included)
 */
interface RowRange {
	startIndex: number;
	stopIndex: number;
}

/**
 * Whether the element has focus from the keyboard (or from a script after a
 * keyboard action), not from a click
 */
const isFocusVisible = (element: HTMLElement) => {
	try {
		return element.matches(":focus-visible");
	} catch {
		// a browser without :focus-visible
		return true;
	}
};

/**
 * The names of a row that the type-ahead compares the typed text with
 */
const countryKeysOf = (entry: LocaleSelectorEntryFilterData) =>
	entry.country_keys;

const SearchInputProps = {
	startAdornment: (
		<InputAdornment position={"start"}>
			<SearchIcon />
		</InputAdornment>
	),
};

const LocaleSelectorDialogContent = (
	inProps: LocaleSelectorDialogContentProps,
) => {
	const props = useCCThemeProps({
		props: inProps,
		name: "CcLocaleSelectorDialogContent",
	});
	const {
		supportedLocales: appSupportedLocales,
		className,
		handleSwitch,
		switching,
	} = props;

	const [filter, setFilter] = useState("");
	// the query as the search compares it: without the blanks around it, in lower
	// case, without accents and with one kind of apostrophe
	const query = searchKey(filter);
	const { t } = useCCTranslations();
	const { t: tLocale } = useCCLocaleSwitcherTranslations();
	const currentLang = useCurrentLanguage();
	const currentLocale = useCurrentLocale();
	const listRef = useListRef(null);
	// true once the list was scrolled to the current row, or the user searched before
	const openedAtCurrentRow = useRef(false);

	const supportedLangs = supportedLanguages;
	const countryLanguageMapping = countryLanguages as Record<string, string[]>;

	// the entries of supportedLocales as the rows' locales and languages are compared;
	// none at all (a JavaScript caller) offers nothing, as [] does
	const supported = useMemo(
		() => new Set((appSupportedLocales ?? []).map(normalizeLocale)),
		[appSupportedLocales],
	);
	const data: LocaleSelectorEntryFilterData[] = useMemo(
		() =>
			Object.entries(countryLanguageMapping)
				.map(
					([country, langs]) =>
						[
							country,
							langs.filter((lang) => supportedLangs.includes(lang)),
						] as [string, string[]],
				)
				.map(([country, langs]) => langs.map((lang) => lang + "-" + country))
				.flat()
				.filter(
					(locale) =>
						supported.has(locale.toLowerCase()) ||
						supported.has(locale.split("-")[0]),
				)
				.map((locale) => ({
					locale: locale,
					language_short: locale.split("-")[0],
					country_short: locale.split("-")[1],
					country: tLocale(locale + ".country"),
					language: tLocale(locale + ".language"),
					native_country: tLocale(locale + ".native_country"),
					native_language: tLocale(locale + ".native_language"),
				}))
				.map((entry) => ({
					...entry,
					locale_lower: entry.locale.toLowerCase(),
					search_keys: [
						entry.locale,
						entry.country,
						entry.language,
						entry.native_country,
						entry.native_language,
					].map(searchKey),
					country_keys: [entry.country, entry.native_country].map(searchKey),
				}))
				.sort((a, b) => sortByLocaleRelevance(a.locale, b.locale)),
		[countryLanguageMapping, supported, supportedLangs, tLocale],
	);

	const filteredData = useMemo(
		() =>
			data.filter((entry) =>
				entry.search_keys.some((key) => key.includes(query)),
			),
		[data, query],
	);

	const currentRow = useMemo(() => rowLocaleOf(currentLocale), [currentLocale]);
	// the locale of the list's active row, its one tab stop (a roving tabindex):
	// the row focused last; when the dialog opens, the current locale's row; after
	// a search (null), the first row. A locale the rows lack means the first row
	const [activeKey, setActiveKey] = useState<string | null>(
		() =>
			data.find((entry) => entry.locale_lower === currentRow)?.locale ?? null,
	);
	const activeIndex = useMemo(
		() =>
			Math.max(
				0,
				filteredData.findIndex((entry) => entry.locale === activeKey),
			),
		[filteredData, activeKey],
	);

	const changeFilter = useCallback(
		(value: string) => {
			setFilter(value);
			// a changed query shows its matches from the top, wherever the list was
			// scrolled (to the current row on open, or by the user), and the first
			// match is the list's tab stop
			openedAtCurrentRow.current = true;
			setActiveKey(null);
			listRef.current?.scrollToRow({ index: 0, align: "start" });
		},
		[listRef],
	);
	const handleFilterChange = useCallback(
		(evt: React.ChangeEvent<HTMLInputElement>) => {
			changeFilter(evt.target.value);
		},
		[changeFilter],
	);
	// Escape in the search box clears its query first, as MUI's Autocomplete does
	// with clearOnEscape; with the box empty, it reaches the dialog, which closes
	const handleSearchKeyDown = useCallback(
		(evt: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
			// 229: the key ends an IME composition, which MUI's Dialog leaves alone too
			if (evt.key !== "Escape" || evt.keyCode === 229) return;
			if (evt.currentTarget.value === "") return;
			// the dialog closes on an Escape that reaches it; the browser's own
			// Escape action (leaving full screen) stays undone, as in the Autocomplete
			evt.stopPropagation();
			evt.preventDefault();
			changeFilter("");
		},
		[changeFilter],
	);

	// the row activated last: while the language it picked loads, it keeps
	// keyboard focus and its tab stop, the other rows are disabled
	const [activated, setActivated] = useState<string | null>(null);
	const handleRowSwitch = useCallback(
		(locale: string) => {
			setActivated(locale);
			// a click in a browser that doesn't focus what is clicked (Safari)
			setActiveKey(locale);
			handleSwitch(locale);
		},
		[handleSwitch],
	);
	// the rows get all they show through rowProps: react-window re-renders them
	// when one changes, and keeps their nodes
	const rowProps = useMemo<LocaleSelectorRowData>(
		() => ({
			entries: filteredData,
			currentLanguage: currentLang,
			currentRow,
			handleSwitch: handleRowSwitch,
			disabled: switching,
			activated,
			activeKey: filteredData[activeIndex]?.locale ?? null,
		}),
		[
			filteredData,
			currentLang,
			currentRow,
			handleRowSwitch,
			switching,
			activated,
			activeIndex,
		],
	);

	// names wrap, so each row is as tall as its text: react-window measures the
	// rendered rows (70px until then). It caches the heights by index, so the
	// cache starts over when other rows or other names fill the list
	const rowHeightKey = useMemo(
		() => currentLang + ":" + filteredData.map((e) => e.locale).join(","),
		[currentLang, filteredData],
	);
	const rowHeight = useDynamicRowHeight({
		defaultRowHeight: 70,
		key: rowHeightKey,
	});

	// the dialog opens with the list scrolled to the current locale's row, as MUI's
	// Select opens its menu at the selected option; focus stays where it is. It
	// waits for the list's height, so that a row already in view at the top leaves
	// the list as it is
	const [listSized, setListSized] = useState(false);
	const handleListResize = useCallback((size: { height: number }) => {
		if (size.height > 0) setListSized(true);
	}, []);
	useLayoutEffect(() => {
		if (!listSized || openedAtCurrentRow.current) return;
		openedAtCurrentRow.current = true;
		const index = filteredData.findIndex(
			(entry) => entry.locale_lower === currentRow,
		);
		// "smart": not at all while the row is in view, else to the list's middle
		if (index > 0) listRef.current?.scrollToRow({ index, align: "smart" });
	}, [listSized, filteredData, currentRow, listRef]);

	// react-window renders only the rows in view: keyboard focus waits on the list
	// while the focused row is scrolled away, and goes back to it once it is there
	const getListElement = useCallback(
		() => listRef.current?.element ?? null,
		[listRef],
	);
	const {
		keeper: focusKeeper,
		onFocus: keepFocus,
		onBlur: handleListBlur,
		focusRow,
		rowKeyOf,
	} = useListFocusKeeper(getListElement);

	// the rows react-window renders (with the overscan) and the ones in view
	const [renderedRows, setRenderedRows] = useState<RowRange | null>(null);
	const visibleRows = useRef<RowRange>({ startIndex: 0, stopIndex: 0 });
	const handleRowsRendered = useCallback((visible: RowRange, all: RowRange) => {
		visibleRows.current = visible;
		setRenderedRows((prev) =>
			prev?.startIndex === all.startIndex && prev.stopIndex === all.stopIndex
				? prev
				: all,
		);
	}, []);
	// the active row is the tab stop while it is rendered; while it is scrolled
	// away, the list is, and passes focus on to it
	const activeRendered =
		renderedRows !== null &&
		activeIndex >= renderedRows.startIndex &&
		activeIndex <= renderedRows.stopIndex;

	/**
	 * Makes a row the active one, scrolls it into view and focuses it, at once
	 * or once it is rendered
	 */
	const moveTo = useCallback(
		(index: number, align: "auto" | "smart") => {
			const entry = filteredData[index];
			if (!entry) return;
			setActiveKey(entry.locale);
			listRef.current?.scrollToRow({ index, align });
			focusRow(entry.locale);
		},
		[filteredData, listRef, focusRow],
	);

	const handleListFocus = useCallback(
		(evt: React.FocusEvent<HTMLElement>) => {
			keepFocus(evt);
			// a focused row is the active one, whatever focused it (a click, the
			// keys, the focus keeper)
			const key = rowKeyOf(evt.target);
			if (key !== null) {
				setActiveKey(key);
				return;
			}
			if (evt.target !== evt.currentTarget) return;
			// the list itself, the tab stop while the active row is scrolled away,
			// was reached with Tab or Shift+Tab: the active row takes focus, as in a
			// listbox. Not when the focus keeper or a window that gets focus back
			// focuses it (nothing was focused before), nor for a click on its empty
			// part or its scrollbar (no keyboard focus)
			const from = evt.relatedTarget;
			if (!(from instanceof Node) || evt.currentTarget.contains(from)) return;
			if (!isFocusVisible(evt.currentTarget)) return;
			moveTo(activeIndex, "smart");
		},
		[keepFocus, rowKeyOf, moveTo, activeIndex],
	);

	// a typed text moves focus to the next row whose country starts with it, in
	// the UI language or in the row's own language
	const { onKeyDown: typeAheadKeyDown, onKeyUpCapture: typeAheadKeyUpCapture } =
		useListTypeAhead(filteredData, countryKeysOf);

	// the listbox keys of the WAI-ARIA Authoring Practices, type-ahead included;
	// Enter and Space pick the focused row (the row's own button behaviour)
	const handleListKeyDown = useCallback(
		(evt: React.KeyboardEvent<HTMLElement>) => {
			// while a picked language loads, the picked row keeps focus
			const typedTo = switching ? null : typeAheadKeyDown(evt, activeIndex);
			if (typedTo !== null) {
				// a row further away comes into view in the list's middle
				moveTo(typedTo, "smart");
				return;
			}
			if (evt.altKey || evt.ctrlKey || evt.metaKey || evt.shiftKey) return;
			const last = filteredData.length - 1;
			// the rows in view, less one, so a row of the last page stays in view
			const page = Math.max(
				1,
				visibleRows.current.stopIndex - visibleRows.current.startIndex,
			);
			let index: number;
			switch (evt.key) {
				case "ArrowDown":
					index = activeIndex + 1;
					break;
				case "ArrowUp":
					index = activeIndex - 1;
					break;
				case "PageDown":
					index = activeIndex + page;
					break;
				case "PageUp":
					index = activeIndex - page;
					break;
				case "Home":
					index = 0;
					break;
				case "End":
					index = last;
					break;
				default:
					return;
			}
			// the keys move between the rows, they don't scroll the list
			evt.preventDefault();
			// while a picked language loads, the picked row keeps focus
			if (switching || last < 0) return;
			moveTo(Math.min(Math.max(index, 0), last), "auto");
		},
		[filteredData, activeIndex, switching, moveTo, typeAheadKeyDown],
	);

	// what replaces the rows when there are none: a list without rows before any
	// search (supportedLocales matches nothing) has nothing to search in
	const emptyListText =
		data.length === 0
			? t("non-standalone.language-switcher.no-languages")
			: t("non-standalone.language-switcher.no-matches");

	const searchLabel = t("standalone.data-grid.header.search");
	const searchSlotProps = useMemo(
		() => ({
			input: SearchInputProps,
			htmlInput: { "aria-label": searchLabel, onKeyDown: handleSearchKeyDown },
		}),
		[searchLabel, handleSearchKeyDown],
	);

	return (
		<Grid container className={className}>
			<Grid size={12}>
				<SearchArea>
					<TextFieldWithHelp
						value={filter}
						onChange={handleFilterChange}
						fullWidth
						placeholder={searchLabel}
						slotProps={searchSlotProps}
					/>
					<SearchStatus role={"status"}>
						{filteredData.length === 0
							? emptyListText
							: t("non-standalone.language-switcher.results", {
									COUNT: filteredData.length,
								})}
					</SearchStatus>
				</SearchArea>
			</Grid>
			<LocaleList size={12}>
				<FormLoaderOverlay visible={switching} />
				{filteredData.length === 0 ? (
					<NoLocalesMessage>{emptyListText}</NoLocalesMessage>
				) : (
					<ListFocusKeeperContext.Provider value={focusKeeper}>
						<List
							listRef={listRef}
							role={"listbox"}
							aria-label={t("non-standalone.language-switcher.title")}
							// focusable for the focus keeper; the tab stop only while the
							// active row is scrolled away
							tabIndex={activeRendered ? -1 : 0}
							onFocus={handleListFocus}
							onBlur={handleListBlur}
							onKeyDown={handleListKeyDown}
							onKeyUpCapture={typeAheadKeyUpCapture}
							onResize={handleListResize}
							onRowsRendered={handleRowsRendered}
							overscanCount={2}
							rowCount={filteredData.length}
							rowHeight={rowHeight}
							rowComponent={LocaleSelectorRow}
							rowProps={rowProps}
						/>
					</ListFocusKeeperContext.Provider>
				)}
			</LocaleList>
		</Grid>
	);
};

export default React.memo(LocaleSelectorDialogContent);
