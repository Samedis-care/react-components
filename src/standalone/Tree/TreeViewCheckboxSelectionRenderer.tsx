import React, { useCallback, useId, useMemo } from "react";
import { Checkbox, Grid, Typography } from "@mui/material";
import {
	KeyboardArrowUp as ClosedIcon,
	KeyboardArrowDown as ExpandedIcon,
} from "@mui/icons-material";
import type { TreeViewRenderer, TreeViewRendererProps } from "./TreeView";
import TreeViewLoadingIndicator from "./TreeViewLoadingIndicator";
import TreeViewRendererRow from "./TreeViewRendererRow";

const TreeViewCheckboxSelectionRenderer = (props: TreeViewRendererProps) => {
	const {
		expanded,
		icon,
		label,
		hasChildren,
		onToggleExpanded,
		expandLocked,
		id,
		hasNext,
		ancestorLanes,
		hasConnector,
		onClick,
		onAuxClick,
		childrenLoading,
		selected,
	} = props;

	const handleExpand = useCallback(
		() => onToggleExpanded(id),
		[onToggleExpanded, id],
	);

	// the checkbox is named by the entry's label next to it
	const labelId = useId();
	const checkboxSlotProps = useMemo(
		() => ({ input: { "aria-labelledby": labelId } }),
		[labelId],
	);

	const offsetLeft = hasConnector ? 12 : 0;

	return (
		<TreeViewRendererRow
			container
			className={selected ? "Mui-selected" : undefined}
			style={{
				height: 24,
				marginLeft: offsetLeft,
				width: `calc(100% - ${offsetLeft}px)`,
			}}
			wrap={"nowrap"}
		>
			{hasConnector && (
				<>
					{ancestorLanes.map((laneHasSpine, idx) => (
						<Grid key={idx}>
							<div
								style={{
									height: 24,
									width: 24,
									borderLeft: laneHasSpine ? "1px solid black" : undefined,
								}}
							/>
						</Grid>
					))}
					<Grid>
						<div
							style={{
								height: 12,
								width: 12,
								borderLeft: "1px solid black",
								borderBottom: "1px solid black",
							}}
						/>
						<div
							style={{
								height: 12,
								width: 12,
								borderLeft: hasNext ? "1px solid black" : undefined,
							}}
						/>
					</Grid>
				</>
			)}
			<Grid
				style={{ height: 24 }}
				key={"expandable"}
				onClick={expandLocked ? undefined : handleExpand}
			>
				{hasChildren ? (
					childrenLoading ? (
						<TreeViewLoadingIndicator />
					) : expanded ? (
						<ExpandedIcon />
					) : (
						<ClosedIcon />
					)
				) : (
					<Checkbox
						style={{ padding: 0 }}
						checked={expanded}
						// a locked leaf cannot be toggled, so its checkbox says so
						disabled={expandLocked}
						// the row is the tab stop, and Space on it toggles the leaf
						tabIndex={-1}
						slotProps={checkboxSlotProps}
					/>
				)}
			</Grid>
			{icon && (
				<Grid key={"icon"} onClick={onClick} onAuxClick={onAuxClick}>
					{icon}
				</Grid>
			)}
			<Grid key={"label"} onClick={onClick} onAuxClick={onAuxClick} size="grow">
				<Typography noWrap id={labelId}>
					{label}
				</Typography>
			</Grid>
		</TreeViewRendererRow>
	);
};

export default Object.assign(React.memo(TreeViewCheckboxSelectionRenderer), {
	// a leaf's checkbox shows its `expanded` flag: TreeView exposes it as aria-checked
	checkableLeaves: true,
}) satisfies TreeViewRenderer;
