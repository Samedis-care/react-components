import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { createTheme, ThemeProvider } from "@mui/material";
import RendererFiles from "../../src/backend-integration/Model/Types/Renderers/RendererFiles";
import RendererImage from "../../src/backend-integration/Model/Types/Renderers/RendererImage";
import RendererStringArray from "../../src/backend-integration/Model/Types/Renderers/UIKit/RendererStringArray";
import type ModelRenderParams from "../../src/backend-integration/Model/RenderParams";
import type { FileData } from "../../src/standalone/FileUpload/Generic";
import { waitForCcI18n } from "../waitForCcI18n";

/**
 * The renderers whose control sits in a frame (GroupBox): files, image and string list.
 * An error or a warning shows on the frame, as on the outline of an outlined field, and
 * the message is shown below the frame.
 */

beforeAll(async () => {
	await waitForCcI18n();
});

afterEach(cleanup);

const theme = createTheme();

/**
 * The params of an editable field "probe" labelled "Probe", as a form passes them
 * @param value The field's value
 * @param errorMsg The error message, or null
 * @param warningMsg The warning message, or null
 */
const params = <T,>(
	value: T,
	errorMsg: string | null,
	warningMsg: string | null,
): ModelRenderParams<T> => ({
	field: "probe",
	id: "probe",
	messageId: "probe-message",
	describedBy: errorMsg || warningMsg ? "probe-message" : undefined,
	value,
	initialValue: value,
	label: "Probe",
	touched: true,
	dirty: false,
	autoFocus: false,
	visibility: {
		disabled: false,
		hidden: false,
		editable: true,
		readOnly: false,
		required: false,
		grid: false,
	},
	handleChange: vi.fn(),
	handleBlur: vi.fn(),
	errorMsg,
	warningMsg,
	setError: vi.fn(),
	setFieldValue: vi.fn(),
	setFieldTouched: vi.fn(),
	values: {},
});

type Renders = (
	errorMsg: string | null,
	warningMsg: string | null,
) => React.ReactElement;

const FIELDS: [string, Renders][] = [
	[
		"a files field",
		(errorMsg, warningMsg) =>
			new RendererFiles().render(params<FileData[]>([], errorMsg, warningMsg)),
	],
	[
		"an image field",
		(errorMsg, warningMsg) =>
			new RendererImage().render(
				params<string | Blob>("", errorMsg, warningMsg),
			),
	],
	[
		"a string list",
		(errorMsg, warningMsg) =>
			new RendererStringArray().render(
				params<string[]>(["a"], errorMsg, warningMsg),
			),
	],
];

/**
 * Renders the field and returns its frame and the element that holds `message`
 */
const renderField = (
	renders: Renders,
	errorMsg: string | null,
	warningMsg: string | null,
) => {
	render(
		<ThemeProvider theme={theme}>
			<div>{renders(errorMsg, warningMsg)}</div>
		</ThemeProvider>,
	);
	return screen.getByRole("group", { name: "Probe" });
};

/** Expects the message to be shown after the frame, not inside it */
const expectBelow = (frame: HTMLElement, message: string) => {
	const shown = screen.getByText(message);
	expect(frame).not.toContainElement(shown);
	expect(
		frame.compareDocumentPosition(shown) & Node.DOCUMENT_POSITION_FOLLOWING,
	).toBeTruthy();
};

describe("Renderers with a frame: error and warning", () => {
	it.each(FIELDS)(
		"[ISSUE-3462-ITEM-13] %s with an error draws its frame in the error colour, and shows the message below the frame",
		(_, renders) => {
			const frame = renderField(renders, "Probe is wrong", null);
			expect(frame).toHaveClass("Mui-error");
			expect(frame).not.toHaveClass("CcGroupBox-warning");
			expectBelow(frame, "Probe is wrong");
		},
	);

	it.each(FIELDS)(
		"[ISSUE-3462-ITEM-13] %s with a warning draws its frame in the warning colour, and shows the message below the frame",
		(_, renders) => {
			const frame = renderField(renders, null, "Probe is unusual");
			expect(frame).toHaveClass("CcGroupBox-warning");
			expect(frame).not.toHaveClass("Mui-error");
			expectBelow(frame, "Probe is unusual");
		},
	);

	it.each(FIELDS)(
		"[ISSUE-3462-ITEM-13] %s without a message keeps its frame in the plain colour",
		(_, renders) => {
			const frame = renderField(renders, null, null);
			expect(frame).not.toHaveClass("Mui-error");
			expect(frame).not.toHaveClass("CcGroupBox-warning");
		},
	);

	it.each(FIELDS.filter(([name]) => name !== "an image field"))(
		"[ISSUE-3462-ITEM-13] %s: the message below the frame is still the description of its group",
		(_, renders) => {
			const frame = renderField(renders, "Probe is wrong", null);
			expect(frame).toHaveAccessibleDescription("Probe is wrong");
		},
	);
});
