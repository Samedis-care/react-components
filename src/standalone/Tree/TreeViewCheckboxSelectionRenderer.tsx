import React, { useCallback, useId, useMemo } from "react";
import { Checkbox, Grid, styled } from "@mui/material";
import type { Theme } from "@mui/material";
import {
	KeyboardArrowUp as ClosedIcon,
	KeyboardArrowDown as ExpandedIcon,
} from "@mui/icons-material";
import type { TreeViewRenderer, TreeViewRendererProps } from "./TreeView";
import TreeViewLoadingIndicator from "./TreeViewLoadingIndicator";
import TreeViewRendererRow from "./TreeViewRendererRow";
import TreeViewRendererLabel from "./TreeViewRendererLabel";

/**
 * A connector line, in the theme's secondary text color: the outline color of
 * an unchecked MUI checkbox, with at least 3:1 against the background in the
 * light and the dark palette.
 */
const connectorLine = (theme: Theme) =>
	`1px solid ${(theme.vars || theme).palette.text.secondary}`;

/** Marks a connector cell that a spine passes through */
const SPINE_CLASS = "CcTreeViewCheckboxSelectionRenderer-spine";

/**
 * The lane of an ancestor, 24px wide. With {@link SPINE_CLASS} it shows the
 * spine that passes this row on its way to the ancestor's next sibling.
 */
const ConnectorLane = styled("div")(({ theme }) => ({
	height: 24,
	width: 24,
	[`&.${SPINE_CLASS}`]: { borderLeft: connectorLine(theme) },
}));

/** The elbow in the row's top half that joins the entry to its siblings' spine */
const ConnectorElbow = styled("div")(({ theme }) => ({
	height: 12,
	width: 12,
	borderLeft: connectorLine(theme),
	borderBottom: connectorLine(theme),
}));

/**
 * The row's bottom half below the elbow. With {@link SPINE_CLASS} it shows the
 * spine on to the entry's next sibling.
 */
const ConnectorTail = styled("div")(({ theme }) => ({
	height: 12,
	width: 12,
	[`&.${SPINE_CLASS}`]: { borderLeft: connectorLine(theme) },
}));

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
							<ConnectorLane
								className={laneHasSpine ? SPINE_CLASS : undefined}
							/>
						</Grid>
					))}
					<Grid>
						<ConnectorElbow />
						<ConnectorTail className={hasNext ? SPINE_CLASS : undefined} />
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
			<TreeViewRendererLabel
				key={"label"}
				label={label}
				id={labelId}
				onClick={onClick}
				onAuxClick={onAuxClick}
			/>
		</TreeViewRendererRow>
	);
};

/**
 * A renderer of `TreeView` whose leaves are selected with a checkbox: a row
 * with the connector lines to the entry's siblings and ancestors, the entry's
 * expand chevron (for an entry with `hasChildren`) or its checkbox (for a
 * leaf, checked by its `expanded` flag), its icon and its label.
 *
 * The label takes the rest of the row, on one line. A label that does not fit
 * is cut with an ellipsis and shows in full in a tooltip, on hover, on a long
 * press and while its row has keyboard focus. It keeps at least 96px: a row
 * that is too deep for that is wider than the tree, which then scrolls
 * sideways.
 */
export default Object.assign(React.memo(TreeViewCheckboxSelectionRenderer), {
	// a leaf's checkbox shows its `expanded` flag: TreeView exposes it as aria-checked
	checkableLeaves: true,
}) satisfies TreeViewRenderer;
