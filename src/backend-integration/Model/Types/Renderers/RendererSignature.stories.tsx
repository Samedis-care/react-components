import React, { useCallback, useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box } from "@mui/material";
// eslint-disable-next-line import/no-unresolved
import { expect, waitFor } from "storybook/test";
import RendererSignature from "./RendererSignature";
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
	title: "Backend-Integration/Renderers/RendererSignature",
};

export default meta;

const editable: Visibility = {
	disabled: false,
	hidden: false,
	editable: true,
	readOnly: false,
	required: false,
	grid: false,
};

const noop = () => {
	/* noop */
};

/** a stored signature of a given pixel size: one diagonal line */
const makeSignature = (width: number, height: number) => {
	const c = document.createElement("canvas");
	c.width = width;
	c.height = height;
	const ctx = c.getContext("2d");
	if (!ctx) throw new Error("no 2d context to draw the signature");
	ctx.strokeStyle = "blue";
	ctx.lineWidth = 6;
	ctx.beginPath();
	ctx.moveTo(0, height);
	ctx.lineTo(width, 0);
	ctx.stroke();
	return c.toDataURL("image/png");
};

interface SignatureFieldProps {
	/**
	 * The field's id, as FormField passes it
	 */
	id: string;
	/**
	 * The field's label
	 */
	label: string;
	/**
	 * The stored signature, null while unsigned
	 */
	initial: string | null;
	/**
	 * The field's error message, null for none
	 */
	errorMsg?: string | null;
}

/** a signature field as FormField renders it, with its id and message id */
const SignatureField = (props: SignatureFieldProps) => {
	const { id, label, initial, errorMsg = null } = props;
	const [value, setValue] = useState(initial);
	const renderer = useMemo(() => new RendererSignature(), []);
	const handleChange = useCallback(
		(_field: string, next: string | null) => setValue(next),
		[],
	);
	const params: RenderParams<string | null> = {
		field: id,
		id,
		messageId: `${id}-message`,
		describedBy: errorMsg ? `${id}-message` : undefined,
		value,
		initialValue: initial,
		label,
		touched: false,
		dirty: false,
		autoFocus: false,
		visibility: editable,
		handleChange,
		handleBlur: noop,
		errorMsg,
		warningMsg: null,
		setError: noop,
		setFieldTouched: noop,
		setFieldValue: noop,
		values: {},
	};
	return renderer.render(params);
};

/** fields in cells of 240x160, as a page lays out a row of signatures, and in a cell without a height */
const SignatureCells = () => {
	const [signature] = useState(() => makeSignature(450, 150));
	const [portrait] = useState(() => makeSignature(450, 900));
	return (
		<Box
			sx={{
				display: "grid",
				gridTemplateColumns: "repeat(4, 240px)",
				gap: 2,
				alignItems: "start",
			}}
		>
			<Box data-testid="cell" sx={{ height: 160 }}>
				<SignatureField id="trainer" label="Trainer signature" initial={null} />
			</Box>
			<Box data-testid="cell" sx={{ height: 160 }}>
				<SignatureField
					id="trainee"
					label="Trainee signature"
					initial={signature}
				/>
			</Box>
			<Box data-testid="cell" sx={{ height: 160 }}>
				<SignatureField
					id="witness"
					label="Witness signature"
					initial={null}
					errorMsg="Please sign"
				/>
			</Box>
			<div data-testid="auto">
				<SignatureField
					id="employee"
					label="Employee signature"
					initial={portrait}
				/>
			</div>
		</Box>
	);
};

const tileIn = (cell: HTMLElement) => {
	const tile = cell.querySelector('[class*="CcSignPad-root"]');
	if (!(tile instanceof HTMLElement)) throw new Error("tile missing");
	return tile;
};

export const Issue3467Item27FieldFillsItsCell: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-27: signature fields in cells of 240x160 (unsigned, signed, with an error message) and one in a cell without a height, holding a portrait signature as a phone saves it. A field fills a cell of definite height: its tile takes what the label and the message leave, so the field ends at the cell's bottom. Without a cell height the tile is 100px tall, signed or not.",
			},
		},
		a11y: { test: "error" },
	},
	render: () => <SignatureCells />,
	play: async ({ canvas }) => {
		await waitFor(() => {
			const img = canvas
				.getByTestId("auto")
				.querySelector<HTMLImageElement>("img");
			if (!img?.complete || !img.naturalWidth) throw new Error("loading");
		});
		for (const cell of canvas.getAllByTestId("cell")) {
			const field = cell.firstElementChild;
			if (!(field instanceof HTMLElement)) throw new Error("field missing");
			const tile = tileIn(cell);
			const name = tile.querySelector("button")?.id;
			const box = cell.getBoundingClientRect();
			await expect(
				field.getBoundingClientRect().height,
				`${name}: height of the field in a 160px cell`,
			).toBe(box.height);
			// the label above the tile, the message below it, all inside the field
			const last = field.lastElementChild;
			if (!last) throw new Error("message missing");
			await expect(
				last.getBoundingClientRect().bottom,
				`${name}: bottom of the message`,
			).toBeLessThanOrEqual(box.bottom + 0.5);
			await expect(
				tile.getBoundingClientRect().height,
				`${name}: height of the tile`,
			).toBeGreaterThan(100);
		}
		const auto = canvas.getByTestId("auto");
		await expect(
			tileIn(auto).getBoundingClientRect().height,
			"tile of a signed field in a cell without a height",
		).toBe(100);
	},
};

/** the params of a field's read-only view, or of its grid cell */
const viewParams = (
	field: string,
	label: string,
	value: string | null,
	visibility: Visibility,
): RenderParams<string | null> => ({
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

const SIGNATURE_GRID_COLUMNS: IDataGridColumnDef[] = [
	{ field: "name", headerName: "Name", type: "string" },
	{ field: "signature", headerName: "Signature", type: "string" },
];

/**
 * read-only views in cells of 240x160 and in cells without a height, and a
 * grid with signatures in its cells: a portrait signature as a phone saves
 * it, a landscape one, and one smaller than its box
 */
const SignatureViews = () => {
	const renderer = useMemo(() => new RendererSignature(), []);
	const [portrait] = useState(() => makeSignature(450, 900));
	const [landscape] = useState(() => makeSignature(450, 150));
	const [small] = useState(() => makeSignature(60, 20));
	const loadData = useCallback(
		(): DataGridData => ({
			rowsTotal: 2,
			rowsFiltered: 2,
			rows: [
				["1", "Portrait", portrait],
				["2", "Landscape", landscape],
			].map(([id, name, signature]) => ({
				id,
				name,
				signature: renderer.render(
					viewParams(
						"signature",
						"Signature",
						signature,
						ModelVisibilityGridView,
					),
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
						viewParams(
							"trainer",
							"Trainer signature",
							portrait,
							ModelVisibilityView,
						),
					)}
				</Box>
				<Box data-testid="view-cell" sx={{ height: 160 }}>
					{renderer.render(
						viewParams(
							"trainee",
							"Trainee signature",
							landscape,
							ModelVisibilityView,
						),
					)}
				</Box>
				<div data-testid="view-auto">
					{renderer.render(
						viewParams(
							"employee",
							"Employee signature",
							portrait,
							ModelVisibilityView,
						),
					)}
				</div>
				<div data-testid="view-small">
					{renderer.render(
						viewParams(
							"witness",
							"Witness signature",
							small,
							ModelVisibilityView,
						),
					)}
				</div>
			</Box>
			<Box sx={{ height: 320 }}>
				<DataGridNoPersist>
					<DataGrid
						columns={SIGNATURE_GRID_COLUMNS}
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

export const Issue3467Item36ViewFitsItsBox: Story = {
	parameters: {
		docs: {
			description: {
				story:
					"ISSUE-3467-ITEM-36: a signature field's read-only view in cells of 240x160 (a portrait signature as a phone saves it, 450x900, and a landscape one), in a cell without a height (the portrait one) and with a signature smaller than its box (60x20), and a grid with the portrait and the landscape signature in its cells. The read-only view takes the place the field would: the signature's box takes what the label leaves of a cell of definite height, and is 100px tall in a cell without a height. In a grid the box is the cell. The signature is scaled down to fit its box, keeping its aspect ratio, never enlarged, at the box's top start corner.",
			},
		},
		a11y: { test: "error" },
	},
	render: () => <SignatureViews />,
	play: async ({ canvas, canvasElement }) => {
		for (const cell of canvas.getAllByTestId("view-cell")) {
			const [img] = await imagesLoaded(cell, 1);
			const box = cell.getBoundingClientRect();
			const field = cell.firstElementChild;
			if (!(field instanceof HTMLElement)) throw new Error("field missing");
			await expect(
				field.getBoundingClientRect().height,
				`${img.alt}: height of the read-only field in a 160px cell`,
			).toBe(box.height);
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
			"size of a signature smaller than its box",
		).toEqual([60, 20]);

		const cells = await waitFor(() => {
			const found = Array.from(
				canvasElement.querySelectorAll<HTMLElement>(
					'.CcDataGrid-dataCell[data-field="signature"]',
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

type Story = StoryObj;
