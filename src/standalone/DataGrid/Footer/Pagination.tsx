import React from "react";
import { useDataGridState } from "../DataGrid";
import PaginationView from "./PaginationView";
import useDataGridSelectionCount from "./useDataGridSelectionCount";

const Pagination = () => {
	const [state] = useDataGridState();
	const rowsSelected = useDataGridSelectionCount(state);

	return (
		<PaginationView
			rowsTotal={state.rowsTotal}
			rowsFiltered={state.rowsFiltered}
			rowsSelected={rowsSelected}
		/>
	);
};

export default React.memo(Pagination);
