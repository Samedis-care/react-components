import React, { useCallback, useMemo } from "react";
import { Grid, styled } from "@mui/material";
import {
	KeyboardArrowUp as ClosedIcon,
	KeyboardArrowDown as ExpandedIcon,
} from "@mui/icons-material";
import { TreeViewRendererProps } from "./TreeView";
import TreeViewLoadingIndicator from "./TreeViewLoadingIndicator";
import TreeViewRendererRow from "./TreeViewRendererRow";
import TreeViewRendererLabel from "./TreeViewRendererLabel";

/** The CSS custom property that holds the entry's depth */
const DEPTH_VAR = "--CcTreeViewDefaultRenderer-depth";
/** The CSS custom property that holds the row's indent */
const INDENT_VAR = "--CcTreeViewDefaultRenderer-indent";

/**
 * The row, indented by 48px per level: a child's chevron sits below its
 * parent's label. On phones (below the theme's `sm` breakpoint) by 24px per
 * level, so that deep levels keep room for their labels.
 */
const DefaultRendererRow = styled(TreeViewRendererRow)(({ theme }) => ({
	[INDENT_VAR]: `calc(var(${DEPTH_VAR}) * 48px)`,
	[theme.breakpoints.down("sm")]: {
		[INDENT_VAR]: `calc(var(${DEPTH_VAR}) * 24px)`,
	},
	marginLeft: `var(${INDENT_VAR})`,
	width: `calc(100% - var(${INDENT_VAR}))`,
}));

const TreeViewDefaultRenderer = (props: TreeViewRendererProps) => {
	const {
		expanded,
		icon,
		label,
		hasChildren,
		onToggleExpanded,
		expandLocked,
		id,
		depth,
		onClick,
		onAuxClick,
		childrenLoading,
		selected,
	} = props;

	const handleExpand = useCallback(
		() => onToggleExpanded(id),
		[onToggleExpanded, id],
	);

	const rowStyle = useMemo(
		() => ({ height: 24, [DEPTH_VAR]: depth }) as React.CSSProperties,
		[depth],
	);

	return (
		<DefaultRendererRow
			container
			className={selected ? "Mui-selected" : undefined}
			style={rowStyle}
			wrap={"nowrap"}
		>
			{hasChildren && (
				<Grid
					style={{ height: 24 }}
					key={"expandable"}
					onClick={expandLocked ? undefined : handleExpand}
				>
					{childrenLoading ? (
						<TreeViewLoadingIndicator />
					) : expanded ? (
						<ExpandedIcon />
					) : (
						<ClosedIcon />
					)}
				</Grid>
			)}
			{icon && (
				<Grid key={"icon"} onClick={onClick} onAuxClick={onAuxClick}>
					{icon}
				</Grid>
			)}
			<TreeViewRendererLabel
				key={"label"}
				label={label}
				onClick={onClick}
				onAuxClick={onAuxClick}
			/>
		</DefaultRendererRow>
	);
};

/**
 * The default renderer of `TreeView`: a row with the entry's expand
 * chevron (for an entry with `hasChildren`), its icon and its label, indented
 * by 48px per level, and by 24px per level on phones (below the theme's `sm`
 * breakpoint).
 *
 * The label takes the rest of the row, on one line. A label that does not fit
 * is cut with an ellipsis and shows in full in a tooltip, on hover, on a long
 * press and while its row has keyboard focus. It keeps at least 96px: a row
 * that is too deep for that is wider than the tree, which then scrolls
 * sideways.
 */
export default React.memo(TreeViewDefaultRenderer);
