import React, { useCallback, useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box } from "@mui/material";
// eslint-disable-next-line import/no-unresolved
import { expect, waitFor } from "storybook/test";
import RendererImage from "./RendererImage";
import RenderParams from "../../RenderParams";
import Visibility from "../../Visibility";
import {
	ModelVisibilityGridView,
	ModelVisibilityView,
} from "../../Visibilities";
import { DataGrid, DataGridNoPersist } from "../../../../standalone/DataGrid";
import type {
	DataGridData,
	IDataGridColumnDef,
} from "../../../../standalone/DataGrid/DataGrid";

const meta: Meta = {
	title: "Backend-Integration/Renderers/RendererImage",
};

export default meta;

type Story = StoryObj;

const noop = () => {
	/* noop */
};

/** a stored picture of a given pixel size: a tinted area with a diagonal line */
const makePicture = (width: number, height: number) => {
	const c = document.createElement("canvas");
	c.width = width;
	c.height = height;
	const ctx = c.getContext("2d");
	if (!ctx) throw new Error("no 2d context to draw the picture");
	ctx.fillStyle = "#b3d4fc";
	ctx.fillRect(0, 0, width, height);
	ctx.strokeStyle = "#0d47a1";
	ctx.lineWidth = Math.max(2, Math.round(Math.min(width, height) / 30));
	ctx.strokeRect(0, 0, width, height);
	ctx.beginPath();
	ctx.moveTo(0, height);
	ctx.lineTo(width, 0);
	ctx.stroke();
	return c.toDataURL("image/png");
};

/** the params of a field's read-only view, or of its grid cell */
const viewParams = (
	field: string,
	label: string,
	value: string,
	visibility: Visibility,
): RenderParams<string | Blob> => ({
	field,
	id: field,
	messageId: `${field}-message`,
	value,
	initialValue: value,
	label,
	touched: false,
	dirty: false,
	autoFocus: false,
	visibility,
	handleChange: noop,
	handleBlur: noop,
	errorMsg: null,
	warningMsg: null,
	setError: noop,
	setFieldTouched: noop,
	setFieldValue: noop,
	values: {},
});

const IMAGE_GRID_COLUMNS: IDataGridColumnDef[] = [
	{ field: "name", headerName: "Name", type: "string" },
	{ field: "picture", headerName: "Picture", type: "string" },
];

/**
 * read-only views in cells of 240x160 and in cells without a height, and a
 * grid with pictures in its cells: a portrait photo, a landscape one, and one
 * smaller than its box
 */
const ImageViews = () => {
	const renderer = useMemo(() => new RendererImage(), []);
	const [portrait] = useState(() => makePicture(300, 400));
	const [landscape] = useState(() => makePicture(400, 300));
	const [small] = useState(() => makePicture(60, 20));
	const loadData = useCallback(
		(): DataGridData => ({
			rowsTotal: 2,
			rowsFiltered: 2,
			rows: [
				["1", "Portrait", portrait],
				["2", "Landscape", landscape],
			].map(([id, name, picture]) => ({
				id,
				name,
				picture: renderer.render(
					viewParams("picture", "Picture", picture, ModelVisibilityGridView),
				),
			})),
		}),
		[renderer, portrait, landscape],
	);
	return (
		<Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
			<Box
				sx={{
					display: "grid",
					gridTemplateColumns: "repeat(4, 240px)",
					gap: 2,
					alignItems: "start",
				}}
			>
				<Box data-testid="view-cell" sx={{ height: 160 }}>
					{renderer.render(
						viewParams("photo", "Photo", portrait, ModelVisibilityView),
					)}
				</Box>
				<Box data-testid="view-cell" sx={{ height: 160 }}>
					{renderer.render(
						viewParams("logo", "Logo", landscape, ModelVisibilityView),
					)}
				</Box>
				<div data-testid="view-auto">
					{renderer.render(
						viewParams("badge", "Badge photo", portrait, ModelVisibilityView),
					)}
				</div>
				<div data-testid="view-small">
					{renderer.render(
						viewParams("icon", "Icon", small, ModelVisibilityView),
					)}
				</div>
			</Box>
			<Box sx={{ height: 320 }}>
				<DataGridNoPersist>
					<DataGrid
						columns={IMAGE_GRID_COLUMNS}
						loadData={loadData}
						disableSelection
						// names the search field, so axe checks the grid without its finding there
						searchPlaceholder={"Search rows"}
					/>
				</DataGridNoPersist>
			</Box>
		</Box>
	);
};

/** waits until every image in the element has loaded */
const imagesLoaded = (element: HTMLElement, count: number) =>
	waitFor(() => {
		const images = Array.from(element.querySelectorAll("img"));
		if (
			images.length < count ||
			images.some((img) => !img.complete || !img.naturalWidth)
		)
			throw new Error("loading");
		return images;
	});

/** the image fits its box, keeps its aspect ratio and fills the box along one side */
const expectScaledToFit = async (
	img: HTMLImageElement,
	box: DOMRect,
	name: string,
) => {
	const rect = img.getBoundingClientRect();
	await expect(rect.left, `${name}: left`).toBeGreaterThanOrEqual(
		box.left - 0.5,
	);
	await expect(rect.top, `${name}: top`).toBeGreaterThanOrEqual(box.top - 0.5);
	await expect(rect.right, `${name}: right`).toBeLessThanOrEqual(
		box.right + 0.5,
	);
	await expect(rect.bottom, `${name}: bottom`).toBeLessThanOrEqual(
		box.bottom + 0.5,
	);
	await expect(rect.width / rect.height, `${name}: aspect ratio`).toBeCloseTo(
		img.naturalWidth / img.naturalHeight,
		1,
	);
	// as large as it fits: as wide or as tall as its box
	await expect(
		Math.max(rect.width / box.width, rect.height / box.height),
		`${name}: scale to its box`,
	).toBeCloseTo(1, 1);
};

export const Issue3490Item43ViewFitsItsBox: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3490-ITEM-43: an image field's read-only view in cells of 240x160 (a portrait photo, 300x400, and a landscape one, 400x300), in a cell without a height (the portrait one) and with a picture smaller than its box (60x20), and a grid with the portrait and the landscape photo in its cells. The read-only view is full width and fills a cell of definite height: the picture's box takes what the label leaves, and is 100px tall in a cell without a height. In a grid the box is the cell. The picture is scaled down to fit its box, keeping its aspect ratio, never enlarged, at the box's top start corner.",
			},
		},
		a11y: { test: "error" },
	},
	render: () => <ImageViews />,
	play: async ({ canvas, canvasElement }) => {
		for (const cell of canvas.getAllByTestId("view-cell")) {
			const [img] = await imagesLoaded(cell, 1);
			const box = cell.getBoundingClientRect();
			const field = cell.firstElementChild;
			if (!(field instanceof HTMLElement)) throw new Error("field missing");
			await expect(
				[
					field.getBoundingClientRect().width,
					field.getBoundingClientRect().height,
				],
				`${img.alt}: size of the read-only field in a 240x160 cell`,
			).toEqual([box.width, box.height]);
			// below the label, which stays visible
			const label = field.querySelector("label");
			if (!label) throw new Error("label missing");
			await expect(
				img.getBoundingClientRect().top,
				`${img.alt}: top below the label`,
			).toBeGreaterThanOrEqual(label.getBoundingClientRect().bottom - 0.5);
			await expectScaledToFit(
				img,
				new DOMRect(
					box.left,
					label.getBoundingClientRect().bottom,
					box.width,
					box.bottom - label.getBoundingClientRect().bottom,
				),
				img.alt,
			);
		}

		const auto = canvas.getByTestId("view-auto");
		const [autoImg] = await imagesLoaded(auto, 1);
		const autoLabel = auto.querySelector("label");
		if (!autoLabel) throw new Error("label missing");
		const autoBox = auto.getBoundingClientRect();
		await expect(
			autoBox.bottom - autoLabel.getBoundingClientRect().bottom,
			"height below the label in a cell without a height",
		).toBe(100);
		await expectScaledToFit(
			autoImg,
			new DOMRect(
				autoBox.left,
				autoLabel.getBoundingClientRect().bottom,
				autoBox.width,
				100,
			),
			"read-only view in a cell without a height",
		);

		// smaller than its box: shown at its own pixel size
		const [smallImg] = await imagesLoaded(canvas.getByTestId("view-small"), 1);
		const smallRect = smallImg.getBoundingClientRect();
		await expect(
			[smallRect.width, smallRect.height],
			"size of a picture smaller than its box",
		).toEqual([60, 20]);

		const cells = await waitFor(() => {
			const found = Array.from(
				canvasElement.querySelectorAll<HTMLElement>(
					'.CcDataGrid-dataCell[data-field="picture"]',
				),
			);
			if (found.length < 2) throw new Error("grid loading");
			return found;
		});
		for (const [index, cell] of cells.entries()) {
			const [img] = await imagesLoaded(cell, 1);
			const style = getComputedStyle(cell);
			const rect = cell.getBoundingClientRect();
			// the cell's content box
			const box = new DOMRect(
				rect.left + parseFloat(style.paddingLeft),
				rect.top + parseFloat(style.paddingTop),
				rect.width -
					parseFloat(style.paddingLeft) -
					parseFloat(style.paddingRight) -
					parseFloat(style.borderRightWidth),
				rect.height -
					parseFloat(style.paddingTop) -
					parseFloat(style.paddingBottom) -
					parseFloat(style.borderBottomWidth),
			);
			await expectScaledToFit(img, box, `grid cell of row ${index + 1}`);
		}
	},
};
