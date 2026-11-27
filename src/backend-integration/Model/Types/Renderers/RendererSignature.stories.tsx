import React, { useCallback, useMemo, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Box } from "@mui/material";
// eslint-disable-next-line import/no-unresolved
import { expect, waitFor } from "storybook/test";
import RendererSignature from "./RendererSignature";
import RenderParams from "../../RenderParams";
import Visibility from "../../Visibility";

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

type Story = StoryObj;
