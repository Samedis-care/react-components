import React, { useMemo } from "react";
import { FormControl, Grid, styled } from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import { useDataGridProps } from "./DataGrid";
import { GridSize } from "@mui/material/Grid";
import { Breakpoint } from "@mui/material/styles";
import BackendSingleSelect, {
	BackendSingleSelectProps,
} from "../../backend-components/Selector/BackendSingleSelect";
import { ModelUnknown } from "../../backend-integration";
import { DistributiveOmit } from "../../utils/distributiveOmit";

export type GridSingleSelectFilterBackendProps<M extends ModelUnknown> =
	DistributiveOmit<
		BackendSingleSelectProps<M>,
		"classes" | "className" | "disableClearable"
	> & {
		/**
		 * Optional label for the filter
		 */
		label?: string;
		/**
		 * Non-optional selection handler
		 */
		onSelect: NonNullable<BackendSingleSelectProps<M>["onSelect"]>;
		/**
		 * Whether the filter is in the filter panel: pass
		 * IDataGridFilterBarProps.inDialog. The panel shows the same selector
		 * as the bar, sized by dialogBreakpoints instead of barBreakpoints.
		 */
		dialog: boolean;
		/**
		 * Autocomplete ID passed to selector
		 */
		autocompleteId?: string;
		/**
		 * Breakpoints used in dialog
		 */
		dialogBreakpoints?: Partial<Record<Breakpoint, GridSize>>;
		/**
		 * Breakpoints used in filter bar
		 */
		barBreakpoints?: Partial<Record<Breakpoint, GridSize>>;
	};

const GridSingleSelectFilterBackendDialogRoot = styled(Grid, {
	name: "CcGridSingleSelectFilterBackend",
	slot: "dialogRoot",
})({});
const GridSingleSelectFilterBackendBarRoot = styled(Grid, {
	name: "CcGridSingleSelectFilterBackend",
	slot: "barRoot",
})({});
export type GridSingleSelectFilterBackendClassKey = "dialogRoot" | "barRoot";

export const DataGridCustomFilterSingleBackend = styled(BackendSingleSelect, {
	name: "CcDataGrid",
	slot: "customFilterSingleBackend",
})(({ theme }) => ({
	"& .MuiAutocomplete-root.Mui-active": {
		borderColor: theme.palette.secondary.main,
		"& > fieldset": {
			borderColor: theme.palette.secondary.main,
		},
		"& .MuiAutocomplete-inputRoot": {
			borderColor: theme.palette.secondary.main,
			"& > fieldset": {
				borderColor: theme.palette.secondary.main,
			},
		},
	},
})) as typeof BackendSingleSelect;

const GridSingleSelectFilterBackend = <M extends ModelUnknown>(
	inProps: GridSingleSelectFilterBackendProps<M>,
) => {
	const props = useCCThemeProps({
		props: inProps,
		name: "CcGridSingleSelectFilterBackend",
	});
	const { label, dialog, dialogBreakpoints, barBreakpoints, ...selectorProps } =
		props;
	const { selected } = selectorProps;
	const { classes } = useDataGridProps();
	const isActive = !!selected;

	const selectorStyles = useMemo(
		() => ({
			autocomplete: isActive ? "Mui-active" : undefined,
		}),
		[isActive],
	);

	if (dialog) {
		return (
			<GridSingleSelectFilterBackendDialogRoot
				size={{ xs: 12, md: 6, lg: 3, ...dialogBreakpoints }}
			>
				<FormControl component={"fieldset"} fullWidth>
					<DataGridCustomFilterSingleBackend
						label={label}
						{...selectorProps}
						disableClearable
						classes={selectorStyles}
						className={classes?.customFilterSingle}
					/>
				</FormControl>
			</GridSingleSelectFilterBackendDialogRoot>
		);
	} else {
		return (
			<GridSingleSelectFilterBackendBarRoot size={{ xs: 4, ...barBreakpoints }}>
				<FormControl component={"fieldset"} fullWidth>
					<DataGridCustomFilterSingleBackend
						label={label}
						{...selectorProps}
						disableClearable
						classes={selectorStyles}
						className={classes?.customFilterSingle}
					/>
				</FormControl>
			</GridSingleSelectFilterBackendBarRoot>
		);
	}
};

export default React.memo(
	GridSingleSelectFilterBackend,
) as typeof GridSingleSelectFilterBackend;
