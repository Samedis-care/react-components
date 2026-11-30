import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import React from "react";
import { styled } from "@mui/material";
import { ArrowDownward, ArrowUpward, FilterAlt as FilterAltIcon, } from "@mui/icons-material";
import { useDataGridProps } from "../DataGrid";
import useCCTranslations from "../../../utils/useCCTranslations";
import visuallyHidden from "../../../utils/internal/visuallyHidden";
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
const SettingsColumnQuery = (props) => {
    const { id, sort, sortRank, filtered } = props;
    const { classes } = useDataGridProps();
    const { t } = useCCTranslations();
    if (sort === 0 && !filtered)
        return null;
    return (_jsxs(StyledColumnQuery, { id: id, className: classes?.settingsColumnQuery, children: [sort !== 0 && (_jsxs(Mark, { children: [sort === 1 ? _jsx(ArrowUpward, {}) : _jsx(ArrowDownward, {}), _jsx("span", { "aria-hidden": true, children: sortRank }), _jsx(MarkText, { children: t(sort === 1
                            ? "standalone.data-grid.settings.sort-asc"
                            : "standalone.data-grid.settings.sort-desc", { ORDER: sortRank }) })] })), sort !== 0 && filtered && " ", filtered && (_jsxs(Mark, { children: [_jsx(FilterAltIcon, {}), _jsx(MarkText, { children: t("standalone.data-grid.settings.filtered") })] }))] }));
};
export default React.memo(SettingsColumnQuery);
