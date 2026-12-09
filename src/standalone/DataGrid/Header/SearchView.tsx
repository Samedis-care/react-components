import React, {
	ChangeEvent,
	useCallback,
	useId,
	useMemo,
	useState,
} from "react";
import {
	Box,
	InputAdornment,
	Popover,
	PopoverOrigin,
	PopoverProps,
	SxProps,
	TextFieldProps,
	Theme,
	useMediaQuery,
} from "@mui/material";
import { DataGridQuickFilterIcon, useDataGridProps } from "../DataGrid";
import TextFieldWithHelp from "../../UIKit/TextFieldWithHelp";
import combineClassNames from "../../../utils/combineClassNames";
import useCCTranslations from "../../../utils/useCCTranslations";
import HeaderIconButton from "./HeaderIconButton";

export interface IDataGridSearchViewProps {
	/**
	 * The current search input
	 */
	search: string;
	/**
	 * The search input change event handler
	 * @param evt The change event
	 */
	handleSearchChange: (evt: ChangeEvent<HTMLInputElement>) => void;
	/**
	 * The box's placeholder. Default: DataGridProps.searchPlaceholder
	 */
	placeholder?: string;
	/**
	 * The box's accessible name: the field's aria-label and, below sm, the
	 * name of the button that opens the field. Nothing visible renders it.
	 * Default: no aria-label on the field, and "Search" (translated) for the
	 * button
	 */
	label?: string;
	/**
	 * CSS class name
	 */
	className?: string;
}

// the class of the search box's root element, see focusDataGridSearch
const SEARCH_CLASS = "CcDataGrid-search";

/**
 * Moves keyboard focus to a grid's search box: its field or, below sm, the
 * button that opens it. For a control of the grid that is about to go away,
 * so that focus doesn't fall to the page.
 * @param root The grid's root element (useDataGridRootRef); null does nothing
 */
export const focusDataGridSearch = (root: HTMLElement | null) => {
	root
		?.querySelector(`.${SEARCH_CLASS}`)
		// the field comes first; below sm there is only the button (the
		// popover's field is not in the grid)
		?.querySelector<HTMLElement>("input, button")
		?.focus();
};

const anchorOrigin: PopoverOrigin = {
	vertical: "bottom",
	horizontal: "center",
};
const transformOrigin: PopoverOrigin = {
	vertical: "top",
	horizontal: "center",
};
// the space around the field in the popover
const POPOVER_CONTENT_SX: SxProps<Theme> = { p: 1 };

/**
 * The search box: a text field with a search icon, placeholder
 * `placeholder` (default DataGridProps.searchPlaceholder) and accessible name
 * `label`. Below sm it is an icon button ("Search", or `label`) that opens the
 * field in a popover, outside the `search` slot's element. The popover is a
 * dialog named by the button, and its field takes focus when it opens. Must
 * be rendered inside a DataGrid (it reads the grid's props).
 */
const SearchView = (props: IDataGridSearchViewProps) => {
	const { searchPlaceholder, classes } = useDataGridProps();
	const { t } = useCCTranslations();
	const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
	const openPopover = useCallback(
		(evt: React.MouseEvent<HTMLElement>) => setAnchorEl(evt.currentTarget),
		[],
	);
	const closePopover = useCallback(() => setAnchorEl(null), []);
	const open = anchorEl !== null;
	const buttonId = useId();
	const popoverId = useId();
	// the popover is a modal dialog (focus trap, the page behind is hidden from
	// assistive technology), named by the button that opens it
	const popoverSlotProps = useMemo(
		(): PopoverProps["slotProps"] => ({
			paper: {
				id: popoverId,
				role: "dialog",
				"aria-modal": true,
				"aria-labelledby": buttonId,
			},
		}),
		[buttonId, popoverId],
	);

	// the search icon, marked while there is a search
	const iconClassName = combineClassNames([
		classes?.quickFilterIcon,
		!!props.search && "CcDataGrid-quickFilterActiveIcon",
	]);
	const fieldSlotProps = useMemo(
		(): TextFieldProps["slotProps"] => ({
			htmlInput: { "aria-label": props.label },
			input: {
				startAdornment: (
					<InputAdornment position="start">
						<DataGridQuickFilterIcon className={iconClassName} />
					</InputAdornment>
				),
			},
		}),
		[props.label, iconClassName],
	);

	const smDown = useMediaQuery((theme) => theme.breakpoints.down("sm"));
	// below sm the field is in the popover: it takes focus when the popover
	// opens, so typing goes straight in
	const textField = (
		<TextFieldWithHelp
			autoFocus={smDown}
			value={props.search}
			onChange={props.handleSearchChange}
			placeholder={props.placeholder ?? searchPlaceholder}
			slotProps={fieldSlotProps}
			margin={"dense"}
		/>
	);

	return (
		<div
			className={combineClassNames([
				props.className,
				SEARCH_CLASS,
				classes?.search,
			])}
		>
			{!smDown ? (
				textField
			) : (
				<>
					<HeaderIconButton
						id={buttonId}
						onClick={openPopover}
						size="large"
						aria-label={props.label ?? t("standalone.data-grid.header.search")}
						aria-haspopup="dialog"
						aria-expanded={open}
						aria-controls={open ? popoverId : undefined}
					>
						<DataGridQuickFilterIcon className={iconClassName} />
					</HeaderIconButton>
					<Popover
						open={open}
						anchorEl={anchorEl}
						onClose={closePopover}
						anchorOrigin={anchorOrigin}
						transformOrigin={transformOrigin}
						slotProps={popoverSlotProps}
					>
						<Box sx={POPOVER_CONTENT_SX}>{textField}</Box>
					</Popover>
				</>
			)}
		</div>
	);
};

export default React.memo(SearchView);
