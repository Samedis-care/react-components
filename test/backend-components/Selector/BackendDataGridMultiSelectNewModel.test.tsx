/**
 * BackendDataGridMultiSelect given a new model instance
 * (BackendDataGridMultiSelectProps.model): the columns follow it at once, while
 * the rows it already loaded stay and nothing is requested. A model for other
 * data loads its rows when the field is remounted with a key, or when
 * forceRefreshToken changes in the same render. As a form field
 * (ModelDataTypeBackendDataGridMultiSelectRenderer) it does the latter itself
 * when the relation model's query key changes.
 *
 * DataGrid and MultiGrid are real here, so the headers and the rows render.
 * AutoSizer measures nothing in jsdom, so it is given a size.
 */
import React, { useEffect } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { Framework } from "../../../src/framework";
import BackendDataGridMultiSelect from "../../../src/backend-components/Selector/BackendDataGridMultiSelect";
import FormField from "../../../src/backend-components/Form/Field";
import {
	Model,
	ModelDataTypeBackendDataGridMultiSelectRenderer,
	ModelDataTypeStringRendererMUI,
	ModelUnknown,
	ModelVisibilityDisabled,
	ModelVisibilityEdit,
	ModelVisibilityGridView,
} from "../../../src/backend-integration";
import MockConnector from "../../../src/stories/test-utils/MockConnector";
import {
	capture,
	makeModel,
	mountForm,
	recordData,
	setupFormTests,
	Sink,
} from "../Form/formFixture";
import { flush, GridTestConnector, Row } from "./backendSelectorFixture";

const SIZE = { width: 1000, height: 500 };
vi.mock("react-virtualized-auto-sizer", () => ({
	AutoSizer: (props: {
		onResize?: (s: { width: number; height: number }) => void;
		renderProp: (s: { width: number; height: number }) => React.ReactNode;
	}) => {
		const { onResize, renderProp } = props;
		useEffect(() => onResize?.(SIZE), [onResize]);
		return <>{renderProp(SIZE)}</>;
	},
}));

setupFormTests();

beforeAll(() => {
	window.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	} as never;
	// MultiGrid syncs the panes with scrollTo, which jsdom lacks
	if (!("scrollTo" in Element.prototype))
		Object.defineProperty(Element.prototype, "scrollTo", {
			configurable: true,
			writable: true,
			value: () => {},
		});
});

afterEach(() => {
	vi.useRealTimers();
});

/** Alice and Bob (ids "1" and "2") */
const firstRows = (): Row[] => [
	{ id: "1", name: "Alice" },
	{ id: "2", name: "Bob" },
];

/** Yves and Zed (ids "8" and "9") */
const secondRows = (): Row[] => [
	{ id: "8", name: "Yves" },
	{ id: "9", name: "Zed" },
];

/**
 * A model of people (an id and a name column) on the given connector, built as an
 * app builds one: under the same name for the same data, with the header of the
 * name column it is given (e.g. in the current language) and the cache keys of
 * its data (e.g. the tenant)
 */
const peopleModel = (
	name: string,
	connector: GridTestConnector,
	nameLabel = "Name",
	cacheKeys?: unknown,
) =>
	new Model(
		name,
		{
			id: {
				type: new ModelDataTypeStringRendererMUI(),
				getLabel: () => "ID",
				visibility: {
					overview: ModelVisibilityDisabled,
					edit: ModelVisibilityEdit,
					create: ModelVisibilityEdit,
				},
				customData: null,
			},
			name: {
				type: new ModelDataTypeStringRendererMUI(),
				getLabel: () => nameLabel,
				visibility: {
					overview: ModelVisibilityGridView,
					edit: ModelVisibilityEdit,
					create: ModelVisibilityEdit,
				},
				customData: null,
			},
		},
		connector,
		cacheKeys,
	);

const modelName = () => "new-model-" + Math.random().toString(16);

const CLASSES = {
	header: "test-header",
	columnHeaderLabel: "test-column-header",
};

/** The grid's header (search, buttons) */
const header = () => document.querySelector<HTMLElement>(".test-header")!;

/** The texts of the column headers */
const columnHeaders = () =>
	Array.from(
		document.querySelectorAll(".test-column-header"),
		(label) => label.textContent,
	);

/** The row checkboxes ("Select <name>"), in the order the grid lists the rows */
const rowCheckboxes = () =>
	screen
		.queryAllByRole("checkbox")
		.filter((box) => /^Select /.test(box.getAttribute("aria-label") ?? ""));

/** Lets the grid's reload delay pass, so a reload it started would have run */
const passReloadDelay = async () => {
	act(() => void vi.advanceTimersByTime(700));
	await flush();
};

describe("BackendDataGridMultiSelect: a new model", () => {
	it("[ISSUE-3510-ITEM-26] a new model instance for the same data, e.g. rebuilt with the labels of another language, shows its headers at once, keeps the rows and sends no request", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const connector = new GridTestConnector(firstRows());
		const name = modelName();
		const field = (nameLabel: string) => (
			<Framework>
				<div style={{ height: 500 }}>
					<BackendDataGridMultiSelect
						model={peopleModel(name, connector, nameLabel)}
						selected={["2"]}
						onChange={() => {}}
						classes={CLASSES}
					/>
				</div>
			</Framework>
		);
		const { rerender } = render(field("Name"));
		expect(await screen.findByText("Alice")).toBeInTheDocument();
		expect(columnHeaders()).toEqual(["Name"]);
		const requests = [...connector.log];

		rerender(field("Nom"));
		expect(columnHeaders(), "the headers of the new instance").toEqual(["Nom"]);
		await passReloadDelay();
		expect(connector.log, "the requests").toEqual(requests);
		expect(screen.getByText("Alice")).toBeInTheDocument();
		expect(screen.getByText("Bob")).toBeInTheDocument();
	});

	it("[ISSUE-3510-ITEM-26] a model for other data with a new forceRefreshToken in the same render loads that data's rows through its own connector, with the search the user typed and the records selected then first", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const first = new GridTestConnector(firstRows());
		const second = new GridTestConnector(secondRows());
		const firstModel = peopleModel(modelName(), first);
		const secondModel = peopleModel(modelName(), second);
		const field = (
			model: ModelUnknown,
			forceRefreshToken: string,
			selected: string[],
		) => (
			<Framework>
				<div style={{ height: 500 }}>
					<BackendDataGridMultiSelect
						model={model}
						forceRefreshToken={forceRefreshToken}
						selected={selected}
						onChange={() => {}}
						classes={CLASSES}
					/>
				</div>
			</Framework>
		);
		const { rerender } = render(field(firstModel, "first", []));
		expect(await screen.findByText("Alice")).toBeInTheDocument();
		fireEvent.change(within(header()).getByRole("textbox"), {
			target: { value: "e" },
		});
		await passReloadDelay();
		await waitFor(() => expect(screen.queryByText("Bob")).toBeNull());
		const firstRequests = [...first.log];

		// the app's value for the other data, set with it
		rerender(field(secondModel, "second", ["9"]));
		await passReloadDelay();
		expect(await screen.findByText("Zed")).toBeInTheDocument();
		expect(screen.getByText("Yves")).toBeInTheDocument();
		expect(screen.queryByText("Alice")).toBeNull();
		expect(
			rowCheckboxes().map((box) => box.getAttribute("aria-label")),
		).toEqual(["Select Zed", "Select Yves"]);
		expect(rowCheckboxes()[0]).toBeChecked();
		expect(second.log).toEqual(["index:e:ids=9", "index2:0+24e:not=9"]);
		expect(first.log, "the old model loaded again").toEqual(firstRequests);
	});

	it("[ISSUE-3510-ITEM-26] a field remounted with a key for a model of other data shows only that data's rows", async () => {
		const first = new GridTestConnector(firstRows());
		const second = new GridTestConnector(secondRows());
		const firstModel = peopleModel(modelName(), first);
		const secondModel = peopleModel(modelName(), second);
		const { rerender } = render(
			<Framework>
				<div style={{ height: 500 }}>
					<BackendDataGridMultiSelect
						key={"first"}
						model={firstModel}
						selected={[]}
						onChange={() => {}}
					/>
				</div>
			</Framework>,
		);
		expect(await screen.findByText("Alice")).toBeInTheDocument();
		const firstRequests = [...first.log];

		rerender(
			<Framework>
				<div style={{ height: 500 }}>
					<BackendDataGridMultiSelect
						key={"second"}
						model={secondModel}
						selected={[]}
						onChange={() => {}}
					/>
				</div>
			</Framework>,
		);
		expect(await screen.findByText("Zed")).toBeInTheDocument();
		expect(screen.queryByText("Alice")).toBeNull();
		expect(first.log, "the old model loaded again").toEqual(firstRequests);
	});
});

describe("ModelDataTypeBackendDataGridMultiSelectRenderer: a new relation model", () => {
	/**
	 * A form whose field "recipients" lists the people of the record's scope ("a":
	 * Alice and Bob, "b": Yves and Zed), with the name column's header in the record's
	 * lang ("en": Name, "fr": Nom). The relation model is built anew whenever one of
	 * them changes, with the scope as its cache keys.
	 */
	const scopedForm = () => {
		const connectors: Record<string, GridTestConnector> = {
			a: new GridTestConnector(firstRows()),
			b: new GridTestConnector(secondRows()),
		};
		const name = modelName();
		const text = {
			type: new ModelDataTypeStringRendererMUI(),
			getLabel: () => "",
			visibility: {
				overview: ModelVisibilityDisabled,
				edit: ModelVisibilityEdit,
				create: ModelVisibilityEdit,
			},
			customData: null,
		};
		const form = makeModel(
			{},
			new MockConnector(
				recordData().map((record) => ({
					...record,
					scope: "a",
					lang: "en",
					recipients: [],
				})),
			),
			{
				scope: text,
				lang: text,
				recipients: {
					type: new ModelDataTypeBackendDataGridMultiSelectRenderer({
						classes: CLASSES,
					}),
					getLabel: () => "Recipients",
					getRelationModelValues: ["scope", "lang"],
					getRelationModel: (_id, values) => {
						const scope = values.scope as string;
						return peopleModel(
							name,
							connectors[scope],
							values.lang === "fr" ? "Nom" : "Name",
							{ scope },
						);
					},
					visibility: {
						overview: ModelVisibilityDisabled,
						edit: ModelVisibilityEdit,
						create: ModelVisibilityEdit,
					},
					customData: null,
				},
			},
		);
		const sink: Sink = {};
		mountForm(
			form,
			capture(sink, () => (
				<div style={{ height: 500 }}>
					<FormField name={"recipients"} />
				</div>
			)),
		);
		return { connectors, sink };
	};

	it("[ISSUE-3510-ITEM-26] a relation model for other data (other cache keys) loads that data's rows through its own connector", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const { connectors, sink } = scopedForm();
		expect(await screen.findByText("Alice")).toBeInTheDocument();
		const firstRequests = [...connectors.a.log];

		act(() => sink.ctx!.setFieldValue("scope", "b"));
		await passReloadDelay();
		expect(await screen.findByText("Zed")).toBeInTheDocument();
		expect(screen.getByText("Yves")).toBeInTheDocument();
		expect(screen.queryByText("Alice")).toBeNull();
		expect(connectors.b.log).toEqual(["index2:0+25:not="]);
		expect(connectors.a.log, "the old model loaded again").toEqual(
			firstRequests,
		);
	});

	it("[ISSUE-3510-ITEM-26] a relation model rebuilt for the same data (same cache keys), e.g. with the labels of another language, shows its headers and keeps the rows without a request", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const { connectors, sink } = scopedForm();
		expect(await screen.findByText("Alice")).toBeInTheDocument();
		expect(columnHeaders()).toEqual(["Name"]);
		const requests = [...connectors.a.log];

		act(() => sink.ctx!.setFieldValue("lang", "fr"));
		await flush();
		expect(columnHeaders(), "the headers of the new instance").toEqual(["Nom"]);
		await passReloadDelay();
		expect(connectors.a.log, "the requests").toEqual(requests);
		expect(screen.getByText("Alice")).toBeInTheDocument();
		expect(screen.getByText("Bob")).toBeInTheDocument();
	});
});
