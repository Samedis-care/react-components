import React from "react";
import { styled, useMediaQuery, useTheme } from "@mui/material";
import { Check as CheckIcon } from "@mui/icons-material";
import { DataGridPaginationText, useDataGridProps } from "../DataGrid";
import useCCTranslations from "../../../utils/useCCTranslations";
import getCurrentLocale from "../../../utils/getCurrentLocale";
import visuallyHidden from "../../../utils/internal/visuallyHidden";

export interface IDataGridPaginationViewProps {
	/**
	 * The total amount of rows
	 */
	rowsTotal: number;
	/**
	 * The amount of rows shown
	 */
	rowsFiltered: number | null;
	/**
	 * The amount of rows selected; 0 shows no selected count
	 */
	rowsSelected: number;
}

/**
 * Holds the count, centred in the footer's height, 16px (8px on phones) from
 * the footer's end and from the action bar. A count that takes two lines (on
 * phones, see PaginationView) keeps them at the footer's end. It places the
 * 1px box of the count's words on phones (PaginationWords) in its corner.
 */
const PaginationRoot = styled("div")(({ theme }) => ({
	position: "relative",
	display: "flex",
	alignItems: "center",
	textAlign: "end",
	margin: theme.spacing(0, 2),
	[theme.breakpoints.only("xs")]: {
		margin: theme.spacing(0, 1),
	},
}));

/**
 * The count in words on phones, read out in place of the short form shown
 * there ("Filtered: 3 Total: 10" for "#3/10"), which tells neither what is
 * counted nor which number is which
 */
const PaginationWords = styled("span")(visuallyHidden);

/**
 * The selected count of the short form on phones: a check mark and the
 * number, on one line
 */
const PaginationSelected = styled("span")({
	whiteSpace: "nowrap",
	"& > svg": {
		verticalAlign: "-0.125em",
	},
});

/**
 * The footer's row counts (theme slot `paginationText`): "Total: 10" or
 * "Filtered: 3 Total: 10", led by "Selected: 2" while rows are selected; on
 * phones (only xs) "#10" or "#3/10", led by a check mark and "2", which
 * assistive technology skips for the same words, visually hidden.
 */
const PaginationView = (props: IDataGridPaginationViewProps) => {
	const { classes } = useDataGridProps();
	const theme = useTheme();
	const isMobile = useMediaQuery(theme.breakpoints.only("xs"));
	const { t, i18n } = useCCTranslations();
	const locale = getCurrentLocale(i18n);

	// digits grouped as the language groups them: 12,345 (en), 12.345 (de)
	const total = props.rowsTotal.toLocaleString(locale);
	const filtered = (props.rowsFiltered ?? 0).toLocaleString(locale);
	const selected = props.rowsSelected.toLocaleString(locale);
	const showFiltered =
		props.rowsFiltered !== null && props.rowsFiltered !== props.rowsTotal;
	const showSelected = props.rowsSelected > 0;
	const counts = { SELECTED: selected, FILTERED: filtered, TOTAL: total };
	const words = showSelected
		? showFiltered
			? t("standalone.data-grid.footer.counts-filtered-selected", counts)
			: t("standalone.data-grid.footer.counts-selected", counts)
		: showFiltered
			? t("standalone.data-grid.footer.counts-filtered", counts)
			: t("standalone.data-grid.footer.counts", counts);

	return (
		<PaginationRoot>
			<DataGridPaginationText className={classes?.paginationText}>
				{isMobile ? (
					<>
						<span aria-hidden={"true"}>
							{showSelected && (
								<>
									<PaginationSelected>
										<CheckIcon fontSize={"inherit"} />
										{selected}
									</PaginationSelected>{" "}
								</>
							)}
							{showFiltered
								? // may break after the slash where the footer is short of room
									[`#${filtered}/`, <wbr key={"break"} />, total]
								: `#${total}`}
						</span>
						<PaginationWords>{words}</PaginationWords>
					</>
				) : (
					words
				)}
			</DataGridPaginationText>
		</PaginationRoot>
	);
};

export default React.memo(PaginationView);
