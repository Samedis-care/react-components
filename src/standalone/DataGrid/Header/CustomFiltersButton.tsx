import React from "react";
import {
	ButtonProps,
	Grid,
	Tooltip,
	useMediaQuery,
	useTheme,
} from "@mui/material";
import useCCTranslations from "../../../utils/useCCTranslations";
import {
	DataGridCustomFilterIcon,
	useDataGridProps,
	useDataGridState,
} from "../DataGrid";
import combineClassNames from "../../../utils/combineClassNames";
import { useDataGridCustomFiltersActive } from "../DataGridUtils";
import FocusRingButton from "../../../utils/internal/FocusRingButton";

/**
 * The "Filter" button that replaces the filter bar in dialog mode (while the
 * bar is narrower than enableFilterDialogWidth) and opens or closes the panel
 * with the bar's filters. It shows
 * `standalone.data-grid.header.custom-filter-button` ("Filter"). Its accessible
 * name, `standalone.data-grid.header.custom-filter-button-label` ("Filter
 * selection"), starts with that text and sets it apart from the "Filter"
 * buttons of the column headers. `aria-expanded` tells whether the panel is
 * open. With keyboard focus it draws a focus ring (the theme's `focusVisible`
 * ring when the theme sets one). Only inside a DataGrid.
 *
 * On phones (the theme's xs) it shows only its icon, as the header's add
 * button does, so it fits beside "More options" and "New" at 320px. There
 * the text shows as its tooltip, on hover and on keyboard focus, and the
 * accessible name stays.
 * @param props Props of the MUI Button; variant is always "outlined". An
 *              `aria-label` or `aria-expanded` given here replaces the
 *              button's own.
 */
const CustomFiltersButton = (props: Omit<ButtonProps, "outlined">) => {
	const { classes } = useDataGridProps();
	const [{ showFilterDialog }] = useDataGridState();
	const customDataChanged = useDataGridCustomFiltersActive();
	const { t } = useCCTranslations();
	const theme = useTheme();
	const isXs = useMediaQuery(theme.breakpoints.only("xs"), { noSsr: true });
	const text = t("standalone.data-grid.header.custom-filter-button");
	const icon = (
		<DataGridCustomFilterIcon
			className={combineClassNames([
				classes?.customFilterIcon,
				customDataChanged && "CcDataGrid-customFilterActiveIcon",
			])}
		/>
	);
	const button = (
		<FocusRingButton
			aria-label={t("standalone.data-grid.header.custom-filter-button-label")}
			aria-expanded={showFilterDialog}
			{...props}
			variant={"outlined"}
		>
			{isXs ? (
				icon
			) : (
				<Grid
					container
					spacing={2}
					wrap={"nowrap"}
					sx={{ justifyContent: "space-evenly", alignItems: "center" }}
				>
					<Grid>{text}</Grid>
					<Grid>{icon}</Grid>
				</Grid>
			)}
		</FocusRingButton>
	);
	// The text a phone leaves out, as the tooltip. An empty title shows none:
	// the Tooltip stays at every width, so a phone turned across xs keeps the
	// button and its focus. None while the panel is open: it hides the header
	// with the button, so the tooltip would point at nothing.
	return (
		<Tooltip title={isXs && !showFilterDialog ? text : ""}>{button}</Tooltip>
	);
};

export default React.memo(CustomFiltersButton);
