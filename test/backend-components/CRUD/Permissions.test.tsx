/**
 * What CRUD derives from the permissions: the BackendDataGrid props (Delete, Export,
 * Edit/View, New, Import), the record form's read-only reason, and the views' forbidden
 * page (routed and with disableRouting).
 */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { createMemoryHistory } from "history";
import { CrudDispatch, CrudProps } from "../../../src/backend-components/CRUD";
import type { ModelUnknown } from "../../../src/backend-integration";
import {
	ALL,
	CP,
	crudEl,
	fillCreateForm,
	lastGrid,
	LOAD,
	peopleModel,
	renderPlain,
	renderRouted,
	setupCrudTests,
} from "./crudFixture";

setupCrudTests();

const Forbidden = () => <div>FORBIDDEN</div>;

type GridProps = CrudProps<ModelUnknown>["gridProps"];

/**
 * Mounts a disableRouting CRUD with the permissions and waits for the stub grid
 * @returns The stub grid's latest props
 */
const gridPropsFor = async (
	perms: string[],
	extra: CP = {},
	withPage = true,
) => {
	renderPlain(
		crudEl(
			peopleModel(),
			{ disableRouting: true, ...extra },
			undefined,
			withPage ? undefined : false,
		),
		perms,
	);
	await screen.findByTestId("grid", undefined, LOAD);
	return lastGrid();
};

describe("the grid's New", () => {
	it("[ISSUE-3507-ITEM-1] without a record page, a function onAddNew still gives the grid its New", async () => {
		const onAddNew = vi.fn();
		const props = await gridPropsFor(ALL, { gridProps: { onAddNew } }, false);
		expect(typeof props.onAddNew).toBe("function");
		act(() => (props.onAddNew as () => void)());
		expect(onAddNew).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3507-ITEM-1] without a record page, newPermissionHint is not shown to a user who may create", async () => {
		const props = await gridPropsFor(
			ALL,
			{ newPermissionHint: "NO-NEW" },
			false,
		);
		expect(props.onAddNew).not.toBe("NO-NEW");
	});

	it("[ISSUE-3507-ITEM-1] without a record page and without onAddNew, a user who may create gets no New", async () => {
		const props = await gridPropsFor(ALL, {}, false);
		expect(props.onAddNew).toBeUndefined();
	});

	it("[ISSUE-3507-ITEM-1] without a record page, a string onAddNew is passed on as is", async () => {
		const props = await gridPropsFor(
			ALL,
			{ gridProps: { onAddNew: "NOT NOW" } },
			false,
		);
		expect(props.onAddNew).toBe("NOT NOW");
	});

	it("[ISSUE-3507-ITEM-1] without a record page, an onAddNew array gives the grid its buttons", async () => {
		const first = vi.fn();
		const gridProps: GridProps = {
			onAddNew: [
				{ label: "Add briefing", onClick: first },
				{ label: "Disabled", onClick: undefined, disableHint: "LATER" },
			],
		};
		const props = await gridPropsFor(ALL, { gridProps }, false);
		const buttons = props.onAddNew as {
			label: string;
			onClick?: () => void;
			disableHint?: string;
		}[];
		expect(buttons.map((b) => b.label)).toEqual(["Add briefing", "Disabled"]);
		expect(buttons[1].onClick).toBeUndefined();
		act(() => buttons[0].onClick!());
		expect(first).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3507-ITEM-1] without a record page, a user without the new permission gets newPermissionHint instead of onAddNew", async () => {
		const onAddNew = vi.fn();
		const props = await gridPropsFor(
			["crud.read"],
			{ gridProps: { onAddNew }, newPermissionHint: "NO-NEW" },
			false,
		);
		expect(props.onAddNew).toBe("NO-NEW");
	});

	it("[ISSUE-3507-ITEM-1] without a record page, a user without the new permission and no hint gets no New", async () => {
		const props = await gridPropsFor(
			["crud.read"],
			{ gridProps: { onAddNew: vi.fn<(showNew: () => void) => void>() } },
			false,
		);
		expect(props.onAddNew).toBeUndefined();
	});
});

describe("the record form's read-only reason", () => {
	const reasonsFor = async (perms: string[], extra: CP) => {
		renderPlain(
			crudEl(peopleModel(), { disableRouting: true, ...extra }),
			perms,
		);
		const reasons = await screen.findByTestId("reasons", undefined, LOAD);
		return JSON.parse(reasons.textContent) as Record<string, unknown>;
	};

	it("[ISSUE-3507-ITEM-7] gives the create form newPermissionHint as its reason, not editPermissionHint", async () => {
		expect(
			await reasonsFor(["crud.read", "crud.edit"], {
				initialView: "new",
				newPermissionHint: "NO-NEW",
				editPermissionHint: "NO-EDIT",
			}),
		).toEqual({ permissions: "NO-NEW" });
	});

	it("[ISSUE-3507-ITEM-7] gives the create form newPermissionHint as its reason also without editPermissionHint", async () => {
		expect(
			await reasonsFor(["crud.read", "crud.edit"], {
				initialView: "new",
				newPermissionHint: "NO-NEW",
			}),
		).toEqual({ permissions: "NO-NEW" });
	});

	it("[ISSUE-3507-ITEM-7] gives a record editPermissionHint as its reason, not newPermissionHint", async () => {
		expect(
			await reasonsFor(["crud.read"], {
				initialView: "1",
				newPermissionHint: "NO-NEW",
				editPermissionHint: "NO-EDIT",
			}),
		).toEqual({ permissions: "NO-EDIT" });
	});

	it("[ISSUE-3507-ITEM-7] gives the record the create form has just saved editPermissionHint as its reason", async () => {
		renderPlain(
			crudEl(peopleModel(), {
				disableRouting: true,
				initialView: "new",
				newPermissionHint: "NO-NEW",
				editPermissionHint: "NO-EDIT",
			}),
			["crud.new"],
		);
		const reasons = () =>
			JSON.parse(screen.getByTestId("reasons").textContent) as unknown;
		await fillCreateForm();
		expect(reasons()).toEqual({});
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() =>
			expect(screen.getByTestId("form-id")).toHaveTextContent("9"),
		);
		await waitFor(() => expect(reasons()).toEqual({ permissions: "NO-EDIT" }));
	});
});

describe("routed views and the forbidden page", () => {
	it("[ISSUE-3507-ITEM-6] shows the forbidden page for a record URL to a user who may only create", async () => {
		const h = createMemoryHistory({ initialEntries: ["/rec/1"] });
		renderRouted(h, crudEl(peopleModel(), { forbiddenPage: Forbidden }), [
			"crud.new",
		]);
		// the routes render in the same commit as the grid
		await screen.findByTestId("grid", undefined, LOAD);
		expect(screen.queryByText("FORBIDDEN")).toBeInTheDocument();
		expect(screen.queryByTestId("form-id")).toBeNull();
	});

	it("[ISSUE-3507-ITEM-6] shows the forbidden page at <url>/new to a user who may not create", async () => {
		const h = createMemoryHistory({ initialEntries: ["/rec/new"] });
		renderRouted(h, crudEl(peopleModel(), { forbiddenPage: Forbidden }), [
			"crud.read",
		]);
		await screen.findByTestId("grid", undefined, LOAD);
		expect(screen.queryByText("FORBIDDEN")).toBeInTheDocument();
		expect(screen.queryByTestId("form-id")).toBeNull();
	});

	it("[ISSUE-3507-ITEM-6] opens a record URL for a user with edit but not read, and <url>/new for a user who may only create", async () => {
		const h = createMemoryHistory({ initialEntries: ["/rec/1"] });
		const { unmount } = renderRouted(
			h,
			crudEl(peopleModel(), { forbiddenPage: Forbidden }),
			["crud.edit"],
		);
		expect(
			await screen.findByDisplayValue("Alice", undefined, LOAD),
		).toBeEnabled();
		expect(screen.queryByText("FORBIDDEN")).toBeNull();
		unmount();

		const h2 = createMemoryHistory({ initialEntries: ["/rec/new"] });
		renderRouted(h2, crudEl(peopleModel(), { forbiddenPage: Forbidden }), [
			"crud.new",
		]);
		expect(
			await screen.findByTestId("form-id", undefined, LOAD),
		).toHaveTextContent("null");
		expect(screen.queryByText("FORBIDDEN")).toBeNull();
	});

	it("[ISSUE-3507-ITEM-6] shows a user who may only create the record they have just saved, also on its tabs, until they leave it", async () => {
		const h = createMemoryHistory({ initialEntries: ["/rec/new"] });
		renderRouted(h, crudEl(peopleModel(), { forbiddenPage: Forbidden }), [
			"crud.new",
		]);
		const inputs = await fillCreateForm();
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(h.location.pathname).toBe("/rec/9"));
		await waitFor(() =>
			expect(screen.getByTestId("form-id")).toHaveTextContent("9"),
		);
		expect(screen.queryByText("FORBIDDEN")).toBeNull();
		// the create form's own page, read-only now
		expect(screen.getAllByRole("textbox")[0]).toBe(inputs[0]);
		expect(inputs[0]).toBeDisabled();
		act(() => h.push("/rec/9/more"));
		expect(screen.getByTestId("form-id")).toHaveTextContent("9");
		expect(screen.queryByText("FORBIDDEN")).toBeNull();

		act(() => h.push("/rec"));
		await waitFor(() => expect(screen.queryByTestId("form-id")).toBeNull());
		act(() => h.push("/rec/9"));
		expect(await screen.findByText("FORBIDDEN")).toBeInTheDocument();
		expect(screen.queryByTestId("form-id")).toBeNull();
	});

	it("[ISSUE-3507-ITEM-6] without a forbidden page, opens a record URL read-only for a user who may only create", async () => {
		const h = createMemoryHistory({ initialEntries: ["/rec/1"] });
		renderRouted(h, crudEl(peopleModel()), ["crud.new"]);
		expect(
			await screen.findByDisplayValue("Alice", undefined, LOAD),
		).toBeDisabled();
	});
});

describe("disableRouting views and the forbidden page", () => {
	it("[ISSUE-3507-ITEM-6] shows the forbidden page for a record to a user who may only create, and the create form", async () => {
		const ref = React.createRef<CrudDispatch>();
		renderPlain(
			crudEl(
				peopleModel(),
				{ disableRouting: true, initialView: "1", forbiddenPage: Forbidden },
				ref,
			),
			["crud.new"],
		);
		expect(
			await screen.findByText("FORBIDDEN", undefined, LOAD),
		).toBeInTheDocument();
		expect(screen.queryByTestId("form-id")).toBeNull();
		act(() => ref.current!.openView("new"));
		expect(
			await screen.findByTestId("form-id", undefined, LOAD),
		).toHaveTextContent("null");
		expect(screen.queryByText("FORBIDDEN")).toBeNull();
	});

	it('[ISSUE-3507-ITEM-6] shows the forbidden page for "new" to a user who may not create, and a record', async () => {
		const ref = React.createRef<CrudDispatch>();
		renderPlain(
			crudEl(
				peopleModel(),
				{ disableRouting: true, initialView: "new", forbiddenPage: Forbidden },
				ref,
			),
			["crud.read"],
		);
		expect(
			await screen.findByText("FORBIDDEN", undefined, LOAD),
		).toBeInTheDocument();
		expect(screen.queryByTestId("form-id")).toBeNull();
		act(() => ref.current!.openView("1"));
		expect(
			await screen.findByDisplayValue("Alice", undefined, LOAD),
		).toBeInTheDocument();
		expect(screen.queryByText("FORBIDDEN")).toBeNull();
	});

	it("[ISSUE-3507-ITEM-6] shows a user who may only create the record they have just saved, until another view opens", async () => {
		const ref = React.createRef<CrudDispatch>();
		renderPlain(
			crudEl(
				peopleModel(),
				{ disableRouting: true, initialView: "new", forbiddenPage: Forbidden },
				ref,
			),
			["crud.new"],
		);
		const inputs = await fillCreateForm();
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() =>
			expect(screen.getByTestId("form-id")).toHaveTextContent("9"),
		);
		expect(screen.queryByText("FORBIDDEN")).toBeNull();
		expect(screen.getAllByRole("textbox")[0]).toBe(inputs[0]);

		act(() => ref.current!.openView("1"));
		expect(await screen.findByText("FORBIDDEN")).toBeInTheDocument();
		act(() => ref.current!.openView("9"));
		expect(screen.getByText("FORBIDDEN")).toBeInTheDocument();
		expect(screen.queryByTestId("form-id")).toBeNull();
	});
});
