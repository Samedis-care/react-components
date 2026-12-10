import React, { useCallback, useEffect, useRef, useState } from "react";
import { skeletonClasses } from "@mui/material";
import combineClassNames from "../../../utils/combineClassNames";
import {
	DataGridColumnHeaderContentWrapper,
	IDataGridColumnDef,
	IDataGridColumnState,
	useDataGridColumnState,
	useDataGridColumnsWidthState,
	useDataGridProps,
	useDataGridRootRef,
} from "../DataGrid";
import ColumnHeaderContent from "./ColumnHeaderContent";
import { IFilterDef } from "./FilterEntry";

export interface IDataGridContentColumnHeaderProps {
	/**
	 * The column definition
	 */
	column: IDataGridColumnDef;
}

export const HEADER_PADDING = 32; // px

export const applyColumnWidthLimits = (
	column: IDataGridColumnDef,
	targetWidth: number,
): number => {
	const { width } = column;
	const absMinWidth = HEADER_PADDING * (column.filterable ? 3 : 2);
	const wishMinWidth = (width && width[0]) || 0;
	const wishMaxWidth = (width && width[1]) || Number.MAX_SAFE_INTEGER;
	targetWidth = Math.max(targetWidth, absMinWidth, wishMinWidth);
	targetWidth = Math.min(targetWidth, wishMaxWidth);
	return targetWidth;
};

/**
 * Measures the width each cell needs to show its content in full: the cell's
 * border box, padding and border included, with the content at its
 * max-content width. The cells get `width: max-content` for one layout pass
 * and their own widths back before the browser paints.
 * @param cells The cells to measure
 * @returns The widths in px, unrounded, in the order of `cells`
 */
const measureContentWidths = (cells: HTMLElement[]): number[] => {
	const widths = cells.map((cell) => cell.style.width);
	cells.forEach((cell) => (cell.style.width = "max-content"));
	const measured = cells.map((cell) => cell.getBoundingClientRect().width);
	cells.forEach((cell, index) => (cell.style.width = widths[index]));
	return measured;
};

/**
 * Does a data cell show a value? A row that is still loading shows a
 * skeleton instead (see Cell).
 * @param cell The data cell
 */
const showsValue = (cell: HTMLElement): boolean =>
	!cell.firstElementChild?.classList.contains(skeletonClasses.root);

const FallbackColumnState: IDataGridColumnState = {
	sort: 0,
	sortOrder: undefined,
	filter: undefined,
};

const ColumnHeader = (props: IDataGridContentColumnHeaderProps) => {
	const { column } = props;
	const { field, sortable, filterable } = column;
	const gridRoot = useDataGridRootRef();
	const [columnState, setColumnState] = useDataGridColumnState();
	const { sortLimit, classes } = useDataGridProps();
	const { sort, sortOrder, filter } = columnState[field] ?? FallbackColumnState;
	const [columnWidthState, setColumnWidthState] =
		useDataGridColumnsWidthState();
	const width = columnWidthState[field];
	// the column's width, for the start of a resize, without making startDrag
	// change with every width
	const widthRef = useRef(width);
	useEffect(() => {
		widthRef.current = width;
	}, [width]);
	// the pointer's x position, the column's width and the resize handle when
	// the resize started; null while no resize runs
	const dragStart = useRef<{
		x: number;
		width: number;
		handle: Element;
	} | null>(null);
	// does a resize run? Only then the header listens to the document's mouse
	// moves and releases. dragStart, set and cleared with it, is what the
	// listeners read: it holds the current value already while this state
	// waits for the next render
	const [dragging, setDragging] = useState(false);
	// did the press of the current click start a resize? Such a click is the
	// end of the resize, not a click on the header. The press sets it, the
	// click or, where no such click reaches the header, the release clears it
	const pressedOnResizer = useRef(false);
	// the element that takes the header's clicks
	const headerRef = useRef<HTMLDivElement>(null);

	const onFilterChange = useCallback(
		(field: string, newFilter: IFilterDef) => {
			setColumnState((prevState) => ({
				...prevState,
				[field]: {
					...prevState[field],
					filter: newFilter,
				},
			}));
		},
		[setColumnState],
	);
	const onSortChange = useCallback(
		(field: string, newSort: -1 | 0 | 1, additional: boolean) => {
			setColumnState((prevState) => {
				let newColumnState = {
					...prevState,
					[field]: {
						...prevState[field],
						sort: newSort,
					},
				};

				if (additional) {
					if (newSort === 0) {
						// if disable sorting, adjust sort priority for others
						Object.keys(prevState)
							.filter(
								(otherField) =>
									prevState[otherField].sort !== 0 &&
									prevState[field].sortOrder! <
										prevState[otherField].sortOrder!,
							)
							.forEach((otherField) => {
								newColumnState = {
									...newColumnState,
									[otherField]: {
										...newColumnState[otherField],

										sortOrder: newColumnState[otherField].sortOrder! - 1,
									},
								};
							});
					} else if (newSort === 1) {
						// if enable sorting, set to highest order
						const order =
							Object.keys(prevState).filter(
								(otherField) => prevState[otherField].sort !== 0,
							).length + 1;
						newColumnState = {
							...newColumnState,
							[field]: {
								...newColumnState[field],
								sortOrder: order,
							},
						};

						// if we reached the limit of max sorts we cancel this action
						if (typeof sortLimit === "number" && order - 1 > sortLimit) {
							return prevState;
						}
					}
				} else {
					// this column becomes the only sort, which every sortLimit
					// allows. The other columns get new objects: prevState's
					// stay as they are
					for (const key in newColumnState) {
						if (key === field) continue;
						newColumnState[key] = {
							...newColumnState[key],
							sort: 0,
							sortOrder: undefined,
						};
					}
					newColumnState[field].sortOrder = 1;
				}

				return newColumnState;
			});
		},
		[sortLimit, setColumnState],
	);

	const resetPressedOnResizer = useCallback(() => {
		pressedOnResizer.current = false;
	}, []);
	// a resize starts on a left-button press only: a context menu that opens
	// on the press of the right button takes its release
	const startDrag = useCallback((evt: React.MouseEvent) => {
		if (evt.button !== 0) return;
		pressedOnResizer.current = true;
		dragStart.current = {
			x: evt.clientX,
			width: widthRef.current,
			handle: evt.currentTarget,
		};
		setDragging(true);
	}, []);
	// ends the resize: at the release of the left button (evt), or at a move
	// without it when the page did not see the release. The browser's click
	// after a release goes to the innermost element that holds both the press
	// and the release target, so it reaches onColumnClick only from a release
	// in the header off the handle (the handle's clicks stop there). After any
	// other release the next click on the header is one again, also one
	// without a mouse press, as assistive technology may send it
	const stopDrag = useCallback((evt?: MouseEvent) => {
		const start = dragStart.current;
		if (!start) return;
		dragStart.current = null;
		setDragging(false);
		const target = evt?.target;
		if (
			!(target instanceof Node) ||
			!headerRef.current?.contains(target) ||
			start.handle.contains(target)
		)
			pressedOnResizer.current = false;
	}, []);
	const onDrag = useCallback(
		(evt: MouseEvent) => {
			const start = dragStart.current;
			if (!start) return;
			// the left button was released where the page did not see it (in
			// another window, over a context menu): the resize is over
			if ((evt.buttons & 1) === 0) {
				stopDrag();
				return;
			}
			evt.preventDefault();

			// the edge follows the pointer: the start width plus the pointer's
			// distance, in CSS pixels
			const newWidth = applyColumnWidthLimits(
				column,
				start.width + evt.clientX - start.x,
			);

			setColumnWidthState((prevState) => ({
				...prevState,
				[field]: newWidth,
			}));
		},
		[column, field, setColumnWidthState, stopDrag],
	);
	const onColumnSortChange = useCallback(
		(modKey: boolean) => {
			if (!sortable) return;
			if (sort !== 0 && modKey) onSortChange(field, 0, true);
			else if (sort === 0) onSortChange(field, 1, modKey);
			else if (sort === 1) onSortChange(field, -1, true);
			else if (sort === -1) onSortChange(field, 0, true);
		},
		[sortable, field, sort, onSortChange],
	);
	// the header's only sort trigger for a pointer, on every device: a further
	// sort is a Shift+click (or Shift+Enter on the sort button). The context
	// menu (right-click, long press, menu key) stays the browser's, and a long
	// press on the label of a touch screen shows its tooltip
	const onColumnClick = useCallback(
		(evt: React.MouseEvent) => {
			// the click that ends a resize lands here when the pointer is
			// released elsewhere in the header
			if (pressedOnResizer.current) {
				pressedOnResizer.current = false;
				return;
			}
			onColumnSortChange(evt.shiftKey);
		},
		[onColumnSortChange],
	);

	const internalOnFilterChange = useCallback(
		(newFilter: IFilterDef) => onFilterChange(field, newFilter),
		[field, onFilterChange],
	);
	// fits the column to its header (label, sort arrow and priority, filter
	// button) and its values in the rendered rows; rows scrolled out of view
	// are not rendered, so they don't count
	const autoResize = useCallback(
		(evt: React.MouseEvent<HTMLElement>) => {
			const root = gridRoot.current;
			if (!root) return;

			// the column's rendered data cells that show a value, by their
			// data-field (see Cell). A string comparison, not a selector built from
			// the field: a field may contain dots, spaces, quotes and other
			// characters selectors treat specially
			const cells = Array.from(
				root.querySelectorAll<HTMLElement>(".CcDataGrid-dataCell"),
			).filter((cell) => cell.dataset.field === field && showsValue(cell));
			// no values (an empty grid, rows still loading): nothing to fit the
			// column to, so its width stays
			if (cells.length === 0) return;
			const header = evt.currentTarget.closest<HTMLElement>(
				".CcDataGrid-headerCell",
			);
			if (header) cells.push(header);

			// rounded up: a width cut to the pixel below ends the text in an ellipsis
			const width = Math.ceil(Math.max(...measureContentWidths(cells)));
			setColumnWidthState((prevState) => ({
				...prevState,
				[field]: applyColumnWidthLimits(column, width),
			}));
		},
		[column, field, gridRoot, setColumnWidthState],
	);

	useEffect(() => {
		if (!dragging) return;
		document.addEventListener("mousemove", onDrag);
		document.addEventListener("mouseup", stopDrag);

		return () => {
			document.removeEventListener("mousemove", onDrag);
			document.removeEventListener("mouseup", stopDrag);
		};
	}, [dragging, onDrag, stopDrag]);

	return (
		<DataGridColumnHeaderContentWrapper
			ref={headerRef}
			onMouseDownCapture={resetPressedOnResizer}
			onClick={onColumnClick}
			className={combineClassNames([
				classes?.columnHeaderContentWrapper,
				filterable && "CcDataGrid-columnHeaderFilterable",
				"column-header-" + column.field,
			])}
		>
			<ColumnHeaderContent
				field={props.column.field}
				headerName={props.column.headerLabel ?? props.column.headerName}
				columnName={props.column.headerName}
				enableResize
				startDrag={startDrag}
				autoResize={autoResize}
				sortable={!!sortable}
				onSort={onColumnSortChange}
				sort={sort}
				sortOrder={sortOrder}
				filterable={!!filterable}
				filter={filter}
				onFilterChange={internalOnFilterChange}
				columnType={props.column.type}
				filterData={props.column.filterData}
			/>
		</DataGridColumnHeaderContentWrapper>
	);
};

export default React.memo(ColumnHeader);
