import React, {
	useCallback,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { styled } from "@mui/material";
import useCCThemeProps from "../../utils/internal/useCCThemeProps";
import combineClassNames from "../../utils/combineClassNames";
import { matrixClasses } from "./matrixClasses";
import { highlightRing } from "./matrixTints";
import {
	MatrixCellTileContextValue,
	MatrixCellTileProps,
	MatrixCellTilePropsContext,
} from "./MatrixCellTileContext";
import MatrixTileItem from "./MatrixTileItem";
import MatrixTileDiagonalPair from "./MatrixTileDiagonalPair";
import MatrixTileOverflow from "./MatrixTileOverflow";
import drawsNode from "./drawsNode";
import { MatrixTileItem as MatrixTileItemData } from "./types";

export const MatrixCellTileRoot = styled("div", {
	name: "CcMatrixCellTile",
	slot: "root",
})({
	// the "+N" marker is placed in it
	position: "relative",
	boxSizing: "border-box",
	width: "100%",
	height: "100%",
	padding: 2,
	display: "flex",
	flexDirection: "row",
	gap: 2,
	[`&.${matrixClasses.directionColumn}`]: { flexDirection: "column" },
});

/**
 * The attention ring around a highlighted entry (see highlightRing).
 */
export const MatrixTileHighlight = styled("div", {
	name: "CcMatrixCellTile",
	slot: "highlight",
})(({ theme }) => ({
	width: "100%",
	height: "100%",
	borderRadius: theme.shape.borderRadius,
	...highlightRing(theme),
}));

export const MatrixTilePlaceholder = styled("div", {
	name: "CcMatrixCellTile",
	slot: "placeholder",
})(({ theme }) => ({
	width: "100%",
	height: "100%",
	borderRadius: theme.shape.borderRadius,
	backgroundColor: theme.palette.action.hover,
	display: "flex",
	alignItems: "flex-end",
	padding: 2,
	boxSizing: "border-box",
}));

const MatrixCellTile = <TItem extends MatrixTileItemData = MatrixTileItemData>(
	inProps: MatrixCellTileProps<TItem>,
) => {
	const props = useCCThemeProps({ props: inProps, name: "CcMatrixCellTile" });
	const {
		items,
		pairLayout = "split",
		splitDirection = "row",
		placeholder,
		onItemClick,
		renderItem,
		className,
		classes,
	} = props;

	// A plain function on purpose: this is called while rendering, never passed
	// to a memoized child, so a useCallback around it would buy nothing.
	const wrap = (
		item: TItem,
		node: React.ReactNode,
		ringed = !!item.highlighted,
	) => {
		const highlighted = ringed ? (
			<MatrixTileHighlight className={classes?.highlight}>
				{node}
			</MatrixTileHighlight>
		) : (
			node
		);
		return renderItem ? renderItem(item, highlighted) : highlighted;
	};

	// The "+N" marker, once drawn: the entry beneath it, at the tile's top
	// right, keeps its label clear of it. Set as the marker mounts, before the
	// browser paints, so the label never shows under it.
	const [marker, setMarker] = useState<HTMLDivElement | null>(null);

	let content: React.ReactNode;
	if (items.length === 0) {
		// no empty panel for `absent && <Icon />` on a present day, but one
		// for 0, a placeholder a consumer may well pass
		content = drawsNode(placeholder) ? (
			<MatrixTilePlaceholder className={classes?.placeholder}>
				{placeholder}
			</MatrixTilePlaceholder>
		) : null;
	} else if (items.length === 1 || pairLayout === "split") {
		const stacked = items.length > 1 && splitDirection === "column";
		// the entry at the tile's top right: the upper one of a stacked pair,
		// the right one of a pair side by side
		const topRight = stacked ? 0 : 1;
		content = items
			.slice(0, 2)
			.map((item, index) => (
				<React.Fragment key={item.key}>
					{wrap(
						item,
						<MatrixTileItem
							item={item}
							index={index}
							stacked={stacked}
							marker={index === topRight ? marker : null}
						/>,
					)}
				</React.Fragment>
			));
	} else {
		// One box: one ring if either entry is highlighted, and one renderItem
		// call, as the first entry (the one a click on the pair reports)
		content = wrap(
			items[0],
			<MatrixTileDiagonalPair a={items[0]} b={items[1]} />,
			!!(items[0].highlighted || items[1].highlighted),
		);
	}

	// The entries the tile has no room for, drawn as one "+N" marker
	const leftOut = useMemo(() => items.slice(2), [items]);

	// The items of the latest render, for a click: an entry whose fields stayed
	// the same is not rendered again (sameTileItem) and still holds the object
	// it was drawn with, but onItemClick gets the one passed now
	const itemsRef = useRef(items);
	useLayoutEffect(() => {
		itemsRef.current = items;
	}, [items]);
	const reportItemClick = useCallback(
		(index: number) => {
			onItemClick?.(itemsRef.current[index]);
		},
		[onItemClick],
	);

	// Only what an entry reads, so a consumer mapping its items fresh on every
	// render (the normal case) does not invalidate this. The entries get their
	// items as props, and skip a render while their fields stay the same.
	const context = useMemo<MatrixCellTileContextValue>(
		() => ({
			onItemClick: onItemClick ? reportItemClick : undefined,
			classes,
		}),
		[onItemClick, reportItemClick, classes],
	);

	return (
		<MatrixCellTilePropsContext.Provider value={context}>
			<MatrixCellTileRoot
				className={combineClassNames([
					className,
					classes?.root,
					splitDirection === "column" && matrixClasses.directionColumn,
				])}
			>
				{content}
				{leftOut.length > 0 && (
					<MatrixTileOverflow ref={setMarker} items={leftOut} />
				)}
			</MatrixCellTileRoot>
		</MatrixCellTilePropsContext.Provider>
	);
};

// React.memo drops the generic parameter (its typing collapses TItem to
// MatrixTileItem), so the memoized component is cast back to the generic
// signature. Behaviour is unchanged, only the type survives.
export default React.memo(MatrixCellTile) as typeof MatrixCellTile;
