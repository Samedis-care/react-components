import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import React from "react";
import path from "node:path";
import ts from "typescript";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createTheme, ThemeProvider } from "@mui/material";
import MatrixCellTile from "../../src/standalone/Matrix/MatrixCellTile";
import type { MatrixTileItem } from "../../src/standalone/Matrix/types";
import { waitForCcI18n } from "../waitForCcI18n";

/**
 * MatrixCellTile's item type as an app uses it: the app extends
 * MatrixTileItem with fields of its own and gets its items back, typed as its
 * own, in onItemClick and renderItem. The types are checked by compiling an
 * app-like file against the Matrix's exports (which the package root
 * re-exports), so a type that does not hold fails this test, not only tsc.
 */

const root = path.resolve(__dirname, "../..") + "/";
const appFileName = root + "test/standalone/__app_matrix_cell_tile_item__.tsx";

const appSource = `import React from "react";
import {
	MatrixCellTile,
	type MatrixCellTileProps,
	type MatrixTileItem,
} from "../../src/standalone/Matrix";

interface ShiftItem extends MatrixTileItem {
	shiftId: string;
}
declare const shifts: ShiftItem[];
declare const open: (shiftId: string) => void;

export const accepted = [
	// handlers typed with the app's item
	<MatrixCellTile key="typed" items={shifts} onItemClick={(item: ShiftItem) => open(item.shiftId)} renderItem={(item: ShiftItem, node) => <div data-shift={item.shiftId}>{node}</div>} />,
	// the item type inferred from items
	<MatrixCellTile key="inferred" items={shifts} onItemClick={(item) => open(item.shiftId)} renderItem={(item, node) => (item.shiftId ? node : null)} />,
	// object literals with the app's own fields
	<MatrixCellTile key="literal" items={[{ key: "a", label: "A", backgroundColor: "#fff", shiftId: "s1" }]} onItemClick={(item) => open(item.shiftId)} />,
	// a handler of any entry takes the app's items too
	<MatrixCellTile key="base" items={shifts} onItemClick={(item: MatrixTileItem) => item.key} />,
];

// the props type names the item type, and is MatrixTileItem's without one
export const shiftProps: MatrixCellTileProps<ShiftItem> = { items: shifts, onItemClick: (item) => open(item.shiftId) };
export const baseProps: MatrixCellTileProps = { items: [], onItemClick: (item: MatrixTileItem) => item.key };

export const rejected = [
	// @ts-expect-error a handler of the app's item needs items of it
	<MatrixCellTile key="wider" items={[] as MatrixTileItem[]} onItemClick={(item: ShiftItem) => open(item.shiftId)} />,
	// @ts-expect-error a MatrixTileItem has no shiftId
	<MatrixCellTile key="base" items={[] as MatrixTileItem[]} renderItem={(item, node) => (item.shiftId ? node : null)} />,
];
// @ts-expect-error the item type is a MatrixTileItem
export type NotAnItem = MatrixCellTileProps<{ key: string }>;
`;

const libraryOptions = (): ts.CompilerOptions => {
	const config = ts.getParsedCommandLineOfConfigFile(
		root + "tsconfig.json",
		{},
		{
			...ts.sys,
			onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
				throw new Error(
					ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
				);
			},
		},
	);
	if (!config) throw new Error("tsconfig.json not found");
	return config.options;
};

let appDiagnostics: string[];

beforeAll(() => {
	const options: ts.CompilerOptions = {
		...libraryOptions(),
		noEmit: true,
		declaration: false,
	};
	const host = ts.createCompilerHost(options);
	const fileExists = host.fileExists.bind(host);
	const readFile = host.readFile.bind(host);
	const getSourceFile = host.getSourceFile.bind(host);
	host.fileExists = (fileName) =>
		fileName === appFileName || fileExists(fileName);
	host.readFile = (fileName) =>
		fileName === appFileName ? appSource : readFile(fileName);
	host.getSourceFile = (fileName, languageVersion, ...rest) =>
		fileName === appFileName
			? ts.createSourceFile(fileName, appSource, languageVersion, true)
			: getSourceFile(fileName, languageVersion, ...rest);
	const program = ts.createProgram({
		rootNames: [appFileName],
		options,
		host,
	});
	const sourceFile = program.getSourceFile(appFileName)!;
	appDiagnostics = [
		...program.getSyntacticDiagnostics(sourceFile),
		...program.getSemanticDiagnostics(sourceFile),
	].map((diagnostic) => {
		const { line } = sourceFile.getLineAndCharacterOfPosition(
			diagnostic.start ?? 0,
		);
		return `line ${line + 1}: ${ts.flattenDiagnosticMessageText(
			diagnostic.messageText,
			" ",
		)}`;
	});
}, 120000);

// the "+N" marker of the left out entries is translated
beforeAll(async () => {
	await waitForCcI18n();
});

const theme = createTheme();

afterEach(() => {
	cleanup();
});

interface ShiftItem extends MatrixTileItem {
	shiftId: string;
}

const shifts: ShiftItem[] = [
	{ key: "a", label: "F", backgroundColor: "#2e7d32", shiftId: "s1" },
	{ key: "b", label: "S", backgroundColor: "#1565c0", shiftId: "s2" },
	{ key: "c", label: "N", backgroundColor: "#6a1b9a", shiftId: "s3" },
];

describe("MatrixCellTile, with an app's own item type", () => {
	it("[ISSUE-3481-ITEM-27] types items, onItemClick and renderItem with the app's item", () => {
		expect(appDiagnostics).toEqual([]);
	});

	it("[ISSUE-3481-ITEM-27] hands onItemClick and renderItem the very items it was given, with the app's fields", () => {
		const onItemClick = vi.fn<(item: ShiftItem) => void>();
		const renderItem = vi.fn((item: ShiftItem, node: React.ReactNode) => (
			<div data-shift={item.shiftId}>{node}</div>
		));
		const { container } = render(
			<ThemeProvider theme={theme}>
				<MatrixCellTile
					items={shifts}
					onItemClick={onItemClick}
					renderItem={renderItem}
				/>
			</ThemeProvider>,
		);
		// the two entries drawn, wrapped by the app with its own field
		expect(
			Array.from(container.querySelectorAll("[data-shift]"), (node) =>
				node.getAttribute("data-shift"),
			),
		).toEqual(["s1", "s2"]);
		for (const [item] of renderItem.mock.calls) {
			expect(shifts.slice(0, 2)).toContain(item);
		}
		fireEvent.click(screen.getByRole("button", { name: "S" }));
		expect(onItemClick).toHaveBeenCalledTimes(1);
		expect(onItemClick.mock.calls[0][0]).toBe(shifts[1]);
	});

	it("[ISSUE-3481-ITEM-27] hands the first item itself to onItemClick and renderItem in the diagonal layout", () => {
		const onItemClick = vi.fn<(item: ShiftItem) => void>();
		const renderItem = vi.fn((item: ShiftItem, node: React.ReactNode) => (
			<div data-shift={item.shiftId}>{node}</div>
		));
		const { container } = render(
			<ThemeProvider theme={theme}>
				<MatrixCellTile
					items={shifts.slice(0, 2)}
					pairLayout={"diagonal"}
					onItemClick={onItemClick}
					renderItem={renderItem}
				/>
			</ThemeProvider>,
		);
		expect(
			Array.from(container.querySelectorAll("[data-shift]"), (node) =>
				node.getAttribute("data-shift"),
			),
		).toEqual(["s1"]);
		for (const [item] of renderItem.mock.calls) {
			expect(item).toBe(shifts[0]);
		}
		fireEvent.click(screen.getByRole("button"));
		expect(onItemClick).toHaveBeenCalledTimes(1);
		expect(onItemClick.mock.calls[0][0]).toBe(shifts[0]);
	});
});
