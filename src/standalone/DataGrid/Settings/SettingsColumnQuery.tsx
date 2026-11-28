import React from "react";
import { styled } from "@mui/material";
import {
	ArrowDownward,
	ArrowUpward,
	FilterAlt as FilterAltIcon,
} from "@mui/icons-material";
import { useDataGridProps } from "../DataGrid";
import useCCTranslations from "../../../utils/useCCTranslations";
import visuallyHidden from "../../../utils/internal/visuallyHidden";

/**
 * What a column puts on the grid's query: its sort and whether it filters
 */
export interface DataGridSettingsColumnQuery {
	/**
	 * The column's sort: 1 ascending, -1 descending, 0 none
	 */
	sort: -1 | 0 | 1;
	/**
	 * The place of the column's sort among the grid's sorts, from 1 (the
	 * highest priority), as loadData gets them. Ignored while sort is 0.
	 */
	sortRank: number;
	/**
	 * Does the column filter the list? (it has a filter with a value)
	 */
	filtered: boolean;
}

export interface IDataGridSettingsColumnQueryProps extends DataGridSettingsColumnQuery {
	/**
	 * The id of the marks: the column's "Visible" checkbox is described by
	 * them
	 */
	id: string;
}

// after the column's name; kept on one line, so they wrap below a long name
// as a whole
const StyledColumnQuery = styled("span", {
	name: "CcDataGrid",
	slot: "settingsColumnQuery",
})(({ theme }) => ({
	whiteSpace: "nowrap",
	color: theme.palette.text.secondary,
	"& svg": {
		fontSize: theme.typography.pxToRem(20),
	},
}));

// one mark: what is seen is hidden from assistive technology, which reads
// the text instead; the text's 1px box stays inside the mark
const Mark = styled("span")({
	position: "relative",
	display: "inline-flex",
	alignItems: "center",
	verticalAlign: "middle",
});

const MarkText = styled("span")(visuallyHidden);

/**
 * The marks after a column's name in the column settings: its sort (an
 * arrow and its place among the sorts, as in the column's header) and its
 * filter (a funnel). A hidden column keeps sorting and filtering the list, so
 * these say what it still does to the list while no header shows it.
 * Assistive technology reads each mark as its translated text, e.g. "Sort 1:
 * ascending", "Filtered". Renders nothing while the column neither sorts nor
 * filters.
 */
const SettingsColumnQuery = (props: IDataGridSettingsColumnQueryProps) => {
	const { id, sort, sortRank, filtered } = props;
	const { classes } = useDataGridProps();
	const { t } = useCCTranslations();
	if (sort === 0 && !filtered) return null;
	return (
		<StyledColumnQuery id={id} className={classes?.settingsColumnQuery}>
			{sort !== 0 && (
				<Mark>
					{sort === 1 ? <ArrowUpward /> : <ArrowDownward />}
					<span aria-hidden>{sortRank}</span>
					<MarkText>
						{t(
							sort === 1
								? "standalone.data-grid.settings.sort-asc"
								: "standalone.data-grid.settings.sort-desc",
							{ ORDER: sortRank },
						)}
					</MarkText>
				</Mark>
			)}
			{sort !== 0 && filtered && " "}
			{filtered && (
				<Mark>
					<FilterAltIcon />
					<MarkText>{t("standalone.data-grid.settings.filtered")}</MarkText>
				</Mark>
			)}
		</StyledColumnQuery>
	);
};

export default React.memo(SettingsColumnQuery);
