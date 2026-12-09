import { styled } from "@mui/material";
import ComponentWithLabel from "../../UIKit/ComponentWithLabel";
import dataActionMargins from "./dataActionMargins";

/**
 * Edit, Delete, More or a custom action of the footer's action bar: its
 * button with the caption below. The select all checkbox
 * (DataGridSelectAllWrapper) has the same margins.
 */
const DataActionBarAction = styled(ComponentWithLabel)(({ theme }) =>
	dataActionMargins(theme),
);

export default DataActionBarAction;
