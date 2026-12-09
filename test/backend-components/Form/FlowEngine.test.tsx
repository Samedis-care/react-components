/**
 * FlowEngine (multi-step forms): stage changes through goToStage / safeGoToStage, the stage
 * API on the props and through useFlowStageContext, the stage config, FlowEngineFormPage and
 * FlowEngineSaveButton. FlowEngineBackButton is in FlowEngineBackButton.test.tsx.
 *
 * Every test mounts a Form with `flowEngine` on record "1" of the formFixture model (title
 * "T1", note "N1", reason "a", other ""), whose page renders a FlowEngine with the stages
 * a, b and c. Each stage component counts its mounts and reports its props and the stage
 * context it sees.
 */
import "@testing-library/jest-dom/vitest";
import React, { useState } from "react";
import {
	assertType,
	describe,
	expect,
	it,
	MockInstance,
	onTestFinished,
	vi,
} from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { createMemoryHistory } from "history";
import FormField from "../../../src/backend-components/Form/Field";
import Form, {
	FormFlowEngineStageConfig,
	PageProps,
	useFormContext,
	useFormFlowEngineStageConfig,
} from "../../../src/backend-components/Form/Form";
import FlowEngine, {
	FlowEngineProps,
	FlowStageContextType,
	FlowStageProps,
	useFlowStageContext,
} from "../../../src/backend-components/Form/FlowEngine/FlowEngine";
import FlowEngineFormPage from "../../../src/backend-components/Form/FlowEngine/FlowEngineFormPage";
import FlowEngineSaveButton from "../../../src/backend-components/Form/FlowEngine/FlowEngineSaveButton";
import FlowEngineBackButton from "../../../src/backend-components/Form/FlowEngine/FlowEngineBackButton";
import { FormDirtyEvent } from "../../../src/backend-components/Form/FormEvents";
import DefaultErrorComponent from "../../../src/backend-components/Form/DefaultErrorComponent";
import { isValidationError } from "../../../src/backend-components/Form/ValidationError";
import MockConnector from "../../../src/stories/test-utils/MockConnector";
import { ModelUnknown } from "../../../src/backend-integration";
import {
	FrameworkHistory,
	setFrameworkHistory,
} from "../../../src/framework/History";
import {
	FieldExtras,
	inputOf,
	loaded,
	makeModel,
	mountForm,
	recordData,
	required,
	settle,
	setupFormTests,
	Sink,
	TestFormProps,
} from "./formFixture";
import { leavePrompts, unloadIsBlocked } from "./pageFixture";
import ActionButton from "../../../src/standalone/UIKit/ActionButton";
import {
	configureErrorReporting,
	getErrorReportingConfig,
} from "../../../src/framework/ErrorReporting";
import FlowEngineFormPageButtons, {
	FlowEngineFormPageButtonsProps,
} from "../../../src/backend-components/Form/FlowEngine/FlowEngineFormPageButtons";
import { CrudFormProps } from "../../../src/backend-components/CRUD";

setupFormTests();

type St = "a" | "b" | "c";

type StageProps = FlowStageProps<ModelUnknown, St, unknown>;

type StageBody = (p: StageProps) => React.ReactNode;

/**
 * What the page and the stages report to the test
 */
interface Flow {
	/**
	 * The PageProps the Form gave the page (and the page gave FlowEngine)
	 */
	pageProps?: PageProps<ModelUnknown, unknown>;
	/**
	 * The props of the stage that rendered last
	 */
	props?: StageProps;
	/**
	 * The stage context that stage saw
	 */
	ctx?: FlowStageContextType<St>;
	/**
	 * Mounts per stage
	 */
	mounts: Partial<Record<St, number>>;
	/**
	 * Changes the defaultStage prop of the FlowEngine after mount
	 */
	setDefault?: (stage: St) => void;
}

/**
 * One component type per stage (made once per test, like module-level stages in an app)
 */
const makeStages = (flow: Flow, body: Partial<Record<St, StageBody>>) => {
	const make = (name: St) => {
		const Stage = (p: StageProps) => {
			flow.props = p;
			flow.ctx = useFlowStageContext<St>();
			useState(() => {
				flow.mounts[name] = (flow.mounts[name] ?? 0) + 1;
				return null;
			});
			return <>{body[name]?.(p)}</>;
		};
		return Stage;
	};
	return { a: make("a"), b: make("b"), c: make("c") };
};

const makePage = (
	sink: Sink,
	flow: Flow,
	stages: ReturnType<typeof makeStages>,
) => {
	const Page = (formProps: PageProps<ModelUnknown, unknown>) => {
		sink.ctx = useFormContext<ModelUnknown>();
		flow.pageProps = formProps;
		const [defaultStage, setDefaultStage] = useState<St>("a");
		flow.setDefault = setDefaultStage;
		return (
			<FlowEngine<ModelUnknown, St, unknown>
				defaultStage={defaultStage}
				formProps={formProps}
			>
				{stages}
			</FlowEngine>
		);
	};
	return Page;
};

interface SetupOptions {
	/**
	 * Form props; customProps is allowed here too
	 */
	formProps?: TestFormProps & { customProps?: unknown };
	extra?: FieldExtras;
}

/**
 * Mounts a flow-engine Form whose page renders the stages
 * @returns The render result, the connector and its update/create spies, the form sink
 *          and the flow report
 */
const setup = (
	body: Partial<Record<St, StageBody>>,
	opts: SetupOptions = {},
) => {
	const connector = new MockConnector(recordData());
	const update = vi.spyOn(connector, "update");
	const create = vi.spyOn(connector, "create");
	const sink: Sink = {};
	const flow: Flow = { mounts: {} };
	const result = mountForm(
		makeModel(opts.extra, connector),
		makePage(sink, flow, makeStages(flow, body)) as never,
		{ flowEngine: true, ...opts.formProps },
	);
	return { ...result, connector, update, create, sink, flow };
};

/**
 * Calls goToStage and returns what it rejected with (null if it resolved)
 */
const go = async (
	flow: Flow,
	stage: St,
	toServer: boolean,
): Promise<unknown> => {
	let error: unknown = null;
	await act(async () => {
		try {
			await flow.props!.goToStage(stage, toServer);
		} catch (e) {
			error = e;
		}
	});
	await settle();
	return error;
};

/**
 * Keeps every update pending until release() (then it is written to the connector)
 */
const hold = (update: MockInstance, connector: MockConnector) => {
	const pending: (() => void)[] = [];
	update.mockImplementation(
		(data: Record<string, unknown>) =>
			new Promise((resolve) => {
				pending.push(() =>
					resolve(MockConnector.prototype.update.call(connector, data)),
				);
			}) as never,
	);
	return async () => {
		act(() => {
			pending.shift()!();
		});
		await settle();
	};
};

const set = async (sink: Sink, field: string, value: unknown) => {
	act(() => sink.ctx!.setFieldValue(field, value));
	await settle();
};

const sent = (spy: MockInstance): unknown[] =>
	(spy.mock.calls as unknown[][]).map((call) => call[0]);

const TITLE: StageBody = () => <FormField name={"title"} />;

const NOTE: StageBody = () => <FormField name={"note"} />;

/**
 * Sets a stage config while mounted (configs are module constants, as the hook wants)
 */
const StageConfig = (props: { config: FormFlowEngineStageConfig }) => {
	useFormFlowEngineStageConfig(props.config);
	return null;
};
const CONFIG_ALL: FormFlowEngineStageConfig = { onlySubmitMounted: false };
const CONFIG_LISTS_NOTE: FormFlowEngineStageConfig = {
	alwaysSubmitFields: ["note"],
};

/**
 * A stage body that renders Title, with the stage config when one is given
 */
const titleStage = (config?: FormFlowEngineStageConfig): StageBody =>
	function TitleStage(p: StageProps) {
		return (
			<>
				{config && <StageConfig config={config} />}
				{TITLE(p)}
			</>
		);
	};

/**
 * A FlowEngineFormPage stage with the field and the buttons (customProps.buttons)
 */
const pageStage = (
	field: string | null,
	buttons: (p: StageProps) => React.ReactNode[],
) =>
	function PageStage(p: StageProps) {
		return (
			<FlowEngineFormPage
				{...p.formProps}
				customProps={{
					...(p.formProps.customProps as object),
					buttons: buttons(p),
				}}
			>
				{field && <FormField name={field} />}
			</FlowEngineFormPage>
		);
	};

const errorBoundary = () => {
	const caught: { message: string | null } = { message: null };
	class Boundary extends React.Component<
		{ children: React.ReactNode },
		{ failed: boolean }
	> {
		state = { failed: false };
		static getDerivedStateFromError() {
			return { failed: true };
		}
		componentDidCatch(e: Error) {
			caught.message = e.message;
		}
		render() {
			return this.state.failed ? null : this.props.children;
		}
	}
	return { Boundary, caught };
};

/**
 * Footer buttons of a stage: "Next <stage>", which goes to the given stage
 */
const nextTo = (stage: St) => (p: StageProps) => [
	<ActionButton key={"n"} onClick={() => void p.safeGoToStage(stage, false)}>
		{"Next " + p.stage}
	</ActionButton>,
];

/**
 * Mounts a flow-engine Form whose page renders the stages with the given FlowEngine props,
 * between an "Outside" text box before the FlowEngine and a focusable container around
 * it (as a dialog's focus trap has)
 */
const setupEngine = (
	body: Partial<Record<St, StageBody>>,
	engine: Partial<FlowEngineProps<ModelUnknown, St, unknown>> = {},
) => {
	const sink: Sink = {};
	const flow: Flow = { mounts: {} };
	const stages = makeStages(flow, body);
	const Page = (formProps: PageProps<ModelUnknown, unknown>) => {
		sink.ctx = useFormContext<ModelUnknown>();
		return (
			<>
				<input aria-label={"Outside"} />
				<div tabIndex={-1} data-testid={"around"}>
					<FlowEngine<ModelUnknown, St, unknown>
						defaultStage={"a"}
						formProps={formProps}
						{...engine}
					>
						{stages}
					</FlowEngine>
				</div>
			</>
		);
	};
	const result = mountForm(
		makeModel({}, new MockConnector(recordData())),
		Page as never,
		{
			flowEngine: true,
		},
	);
	return { ...result, sink, flow };
};

/**
 * Starts a stage change from code and waits until the stage is shown
 */
const goFromCode = async (flow: Flow, stage: St) => {
	await act(async () => {
		await flow.props!.goToStage(stage, false);
	});
	await settle();
};

const TITLE_AND_NEXT = pageStage("title", nextTo("b"));

const NOTE_ONLY = pageStage("note", () => []);

const STAGE_LABELS: Partial<Record<St, string>> = {
	a: "Title step",
	b: "Note step",
};

/**
 * Mounts a read-only flow form whose stage a renders Title and a FlowEngineSaveButton
 * @param readOnlyReasons The Form's readOnlyReasons (undefined: an editable form)
 * @param save Props of the FlowEngineSaveButton
 */
const setupSave = (
	readOnlyReasons: Record<string, string | null> | undefined,
	save: React.ComponentProps<typeof FlowEngineSaveButton> = {},
) =>
	setup(
		{
			a: pageStage("title", () => [
				<FlowEngineSaveButton key={"s"} {...save} />,
			]),
		},
		{ formProps: { readOnlyReasons } },
	);

/**
 * Footer buttons of a stage: a FlowEngineSaveButton
 */
const saveOnly = () => [<FlowEngineSaveButton key={"s"} />];

/**
 * Makes the Framework navigate in a memory history at /page for the rest of the test (set
 * before the Form mounts), so a navigation can be started and a leave prompt observed
 * @returns The history
 */
const memoryHistory = () => {
	const previous = FrameworkHistory;
	const history = createMemoryHistory({ initialEntries: ["/page"] });
	setFrameworkHistory(history);
	onTestFinished(() => setFrameworkHistory(previous));
	// a navigation scrolls to the top, which jsdom does not implement
	vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
	return history;
};

describe("FlowEngine: what a stage change keeps", () => {
	it("[ISSUE-3504-ITEM-13] a stage change resets a value set from code for a field the stage does not render, and the save does not send it, also with the Form's onlySubmitMounted={false}", async () => {
		const { sink, flow, update } = setup(
			{ a: TITLE },
			{ formProps: { onlySubmitMounted: false } },
		);
		await loaded(sink);
		await set(sink, "title", "x");
		await set(sink, "note", "from code");
		expect(await go(flow, "b", false)).toBeNull();
		expect(sink.ctx!.values.title).toBe("x");
		expect(sink.ctx!.values.note).toBe("N1");
		expect(await go(flow, "c", true)).toBeNull();
		expect(sent(update)).toEqual([{ id: "1", title: "x" }]);
	});

	it.each([
		{
			where: "the Form's alwaysSubmitFields",
			form: ["note"],
			stage: undefined,
		},
		{
			where: "the stage config's alwaysSubmitFields",
			form: undefined,
			stage: CONFIG_LISTS_NOTE,
		},
	])(
		"[ISSUE-3504-ITEM-13] a value set from code for a field the stage does not render is staged and saved when $where lists it",
		async ({ form, stage }) => {
			const { sink, flow, update } = setup(
				{ a: titleStage(stage) },
				{ formProps: { alwaysSubmitFields: form } },
			);
			await loaded(sink);
			await set(sink, "note", "from code");
			expect(await go(flow, "b", false)).toBeNull();
			expect(sink.ctx!.values.note).toBe("from code");
			expect(sink.ctx!.stagedDirty).toBe(true);
			expect(await go(flow, "c", true)).toBeNull();
			expect(sent(update)).toEqual([{ id: "1", note: "from code" }]);
		},
	);

	it("[ISSUE-3504-ITEM-13] a stage config with onlySubmitMounted: false stages and saves values set from code", async () => {
		const { sink, flow, update } = setup({ a: titleStage(CONFIG_ALL) });
		await loaded(sink);
		await set(sink, "title", "x");
		await set(sink, "note", "from code");
		expect(await go(flow, "b", true)).toBeNull();
		expect(sink.ctx!.values.note).toBe("from code");
		expect(sent(update)).toEqual([
			expect.objectContaining({ id: "1", title: "x", note: "from code" }),
		]);
	});

	it("[ISSUE-3504-ITEM-13] a stage change validates the fields the stage renders and alwaysSubmitFields, also with the Form's onlyValidateMounted={false}", async () => {
		const extra = { reason: { validate: required } };
		const unlisted = setup(
			{ a: TITLE, b: NOTE },
			{ formProps: { onlyValidateMounted: false }, extra },
		);
		await loaded(unlisted.sink);
		await set(unlisted.sink, "reason", "");
		expect(await go(unlisted.flow, "b", false)).toBeNull();
		expect(unlisted.flow.props!.stage).toBe("b");
		unlisted.unmount();

		const listed = setup(
			{ a: TITLE, b: NOTE },
			{ formProps: { alwaysSubmitFields: ["reason"] }, extra },
		);
		await loaded(listed.sink);
		await set(listed.sink, "reason", "");
		const error = await go(listed.flow, "b", false);
		expect(error).not.toBeNull();
		expect(isValidationError(error as Error)).toBe(true);
		expect(listed.flow.props!.stage).toBe("a");
	});

	it.each([
		{ flowEngine: true, dirty: true },
		{ flowEngine: false, dirty: false },
	])(
		"[ISSUE-3504-ITEM-13] a nested form with flowEngine=$flowEngine and onlySubmitNestedIfMounted: its edits keep the parent dirty once it is hidden: $dirty",
		async ({ flowEngine, dirty }) => {
			const childModel = makeModel({}, new MockConnector(recordData()));
			const parent: Sink = {};
			const child: Sink = {};
			const toggle: { setShow?: (show: boolean) => void } = {};
			const ChildPage = () => {
				child.ctx = useFormContext<ModelUnknown>();
				return <FormField name={"title"} />;
			};
			const Page = () => {
				parent.ctx = useFormContext<ModelUnknown>();
				const [show, setShow] = useState(true);
				toggle.setShow = setShow;
				return show ? (
					<Form
						model={childModel}
						id={"2"}
						nestedFormName={"child"}
						flowEngine={flowEngine}
						onlySubmitNestedIfMounted
						errorComponent={DefaultErrorComponent}
						customProps={undefined}
					>
						{ChildPage}
					</Form>
				) : null;
			};
			mountForm(makeModel(), Page as never);
			await loaded(parent);
			await waitFor(() => expect(child.ctx?.values.title).toBe("T2"));
			await set(child, "title", "child edit");
			expect(parent.ctx!.dirty).toBe(true);

			act(() => toggle.setShow!(false));
			await settle();
			expect(parent.ctx!.dirty, "with the nested form hidden").toBe(dirty);
		},
	);
});

describe("FlowEngine: bugs", () => {
	it("[ISSUE-3504-ITEM-1] staged edits of an earlier stage set stagedDirty and keep the form guarded and savable", async () => {
		const history = memoryHistory();
		const { sink, flow } = setup(
			{ a: pageStage("title", saveOnly), b: pageStage("note", saveOnly) },
			{
				formProps: {
					customProps: { goBack: vi.fn(), hasCustomSubmitHandler: false },
				},
			},
		);
		await loaded(sink);
		await set(sink, "title", "typed in a");
		expect(sink.ctx!.dirty).toBe(true);
		expect(sink.ctx!.stagedDirty, "nothing staged yet").toBe(false);
		expect(unloadIsBlocked()).toBe(true);
		expect(await go(flow, "b", false)).toBeNull();
		expect(sink.ctx!.values.title).toBe("typed in a");

		expect(sink.ctx!.dirty, "stage b's own values are unchanged").toBe(false);
		expect(sink.ctx!.stagedDirty, "stage a's edit is staged, not saved").toBe(
			true,
		);
		expect(unloadIsBlocked(), "the browser asks before unload").toBe(true);
		expect(screen.getByRole("button", { name: "Save" })).not.toHaveAttribute(
			"aria-disabled",
		);
		act(() => history.push("/other"));
		await waitFor(() => expect(leavePrompts()).toHaveLength(1));
	});
	it("[ISSUE-3504-ITEM-1] the page props and the dirty event carry both flags", async () => {
		const events: FormDirtyEvent[] = [];
		const { sink, flow } = setup({ a: TITLE, b: NOTE });
		await loaded(sink);
		sink.ctx!.addEventListener("dirty", (event) => events.push(event));
		await set(sink, "title", "typed in a");
		expect(flow.pageProps).toMatchObject({ dirty: true, stagedDirty: false });
		expect(await go(flow, "b", false)).toBeNull();
		expect(flow.pageProps).toMatchObject({ dirty: false, stagedDirty: true });
		expect(flow.props!.formProps).toMatchObject({
			dirty: false,
			stagedDirty: true,
		});
		expect(events.at(-1)).toEqual({ dirty: false, stagedDirty: true });

		await set(sink, "note", "typed in b");
		expect(events.at(-1)).toEqual({ dirty: true, stagedDirty: true });
		expect(await go(flow, "c", true)).toBeNull();
		expect(events.at(-1)).toEqual({ dirty: false, stagedDirty: false });
		expect(flow.pageProps).toMatchObject({ dirty: false, stagedDirty: false });
	});
	it("[ISSUE-3504-ITEM-1] the flow's Cancel button asks before it leaves staged edits", async () => {
		const history = memoryHistory();
		// a CRUD's goBack navigates to the list
		const goBack = vi.fn(() => history.push("/list"));
		const { sink, flow } = setup(
			{
				a: pageStage("title", saveOnly),
				b: pageStage("note", () => [
					<FlowEngineBackButton key={"c"}>{"Cancel"}</FlowEngineBackButton>,
				]),
			},
			{ formProps: { customProps: { goBack, hasCustomSubmitHandler: false } } },
		);
		await loaded(sink);
		await set(sink, "title", "typed in a");
		expect(await go(flow, "b", false)).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
		await waitFor(() => expect(leavePrompts()).toHaveLength(1));
		expect(goBack, "goBack runs after the answer").not.toHaveBeenCalled();
		expect(history.location.pathname, "not left before the answer").toBe(
			"/page",
		);
	});
	it("[ISSUE-3504-ITEM-1] a new record: what the first stage staged keeps the second stage's Save enabled and saves with it", async () => {
		const { sink, flow, create } = setup(
			{ a: pageStage("title", saveOnly), b: pageStage("note", saveOnly) },
			{ formProps: { id: null } },
		);
		await loaded(sink, "");
		await set(sink, "title", "new title");
		expect(await go(flow, "b", false)).toBeNull();
		expect(sink.ctx!.dirty).toBe(false);
		expect(sink.ctx!.stagedDirty).toBe(true);
		expect(unloadIsBlocked()).toBe(true);
		const save = screen.getByRole("button", { name: "Save" });
		expect(save).not.toHaveAttribute("aria-disabled");
		fireEvent.click(save);
		await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
		expect(sent(create)[0]).toMatchObject({ title: "new title" });
	});
	it("[ISSUE-3504-ITEM-1] Save in a later stage saves the staged edit of an earlier stage, then both flags are clear", async () => {
		const { sink, flow, update } = setup({
			a: pageStage("title", saveOnly),
			b: pageStage("note", saveOnly),
		});
		await loaded(sink);
		await set(sink, "title", "typed in a");
		expect(await go(flow, "b", false)).toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() =>
			expect(sent(update)).toEqual([{ id: "1", title: "typed in a" }]),
		);
		await settle();
		expect(flow.props!.stage).toBe("b");
		expect(sink.ctx!.dirty).toBe(false);
		expect(sink.ctx!.stagedDirty).toBe(false);
		expect(unloadIsBlocked()).toBe(false);
		expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute(
			"aria-disabled",
			"true",
		);
	});
	it("[ISSUE-3504-ITEM-1] a staged edit taken back in its stage leaves stagedDirty clear in the next stage", async () => {
		const { sink, flow } = setup({ a: TITLE, b: NOTE });
		await loaded(sink);
		await set(sink, "title", "typed in a");
		expect(await go(flow, "b", false)).toBeNull();
		expect(sink.ctx!.stagedDirty).toBe(true);
		expect(await go(flow, "a", false)).toBeNull();
		expect(sink.ctx!.dirty, "stage a shows the staged edit").toBe(true);
		await set(sink, "title", "T1");
		expect(sink.ctx!.dirty).toBe(false);
		expect(await go(flow, "b", false)).toBeNull();
		expect(sink.ctx!.values.title).toBe("T1");
		expect(sink.ctx!.dirty).toBe(false);
		expect(sink.ctx!.stagedDirty).toBe(false);
		expect(unloadIsBlocked()).toBe(false);
	});
	it("[ISSUE-3504-ITEM-1] a form without flowEngine never sets stagedDirty", async () => {
		const sink: Sink = {};
		const props: { current?: PageProps<ModelUnknown, undefined> } = {};
		mountForm(makeModel(), (p) => {
			props.current = p;
			sink.ctx = useFormContext<ModelUnknown>();
			return <FormField name={"title"} />;
		});
		await loaded(sink);
		await set(sink, "title", "typed");
		expect(sink.ctx!.dirty).toBe(true);
		expect(sink.ctx!.stagedDirty).toBe(false);
		expect(props.current).toMatchObject({ dirty: true, stagedDirty: false });
	});
	it("[ISSUE-3504-ITEM-2] a refetch with a server change elsewhere keeps the staged values of a stage that is not shown", async () => {
		const { sink, flow, update, connector } = setup({ a: TITLE, b: NOTE });
		await loaded(sink);
		await set(sink, "title", "staged");
		expect(await go(flow, "b", false)).toBeNull();
		// another user changes a field nobody edited here
		MockConnector.prototype.update.call(connector, {
			id: "1",
			reason: "R-server",
		});
		await act(async () => {
			await sink.ctx!.refetchForm();
		});
		await waitFor(() => expect(sink.ctx!.values.reason).toBe("R-server"));
		expect(sink.ctx!.values.title, "the staged title").toBe("staged");
		expect(await go(flow, "c", true)).toBeNull();
		expect(sent(update)).toEqual([{ id: "1", title: "staged" }]);
	});
	it("[ISSUE-3504-ITEM-2] a refetch that changes the staged field on the server keeps the staged value, as it keeps a typed one", async () => {
		const { sink, flow, update, connector } = setup({ a: TITLE, b: NOTE });
		await loaded(sink);
		await set(sink, "title", "staged");
		expect(await go(flow, "b", false)).toBeNull();
		MockConnector.prototype.update.call(connector, {
			id: "1",
			title: "T-server",
		});
		await act(async () => {
			await sink.ctx!.refetchForm();
		});
		// the refetch reached the form once the server's title is the dirty baseline (set in
		// the render that also applies the refetch to the values)
		await waitFor(() => expect(sink.ctx!.initialValues.title).toBe("T-server"));
		expect(sink.ctx!.values.title).toBe("staged");
		expect(await go(flow, "c", true)).toBeNull();
		expect(sent(update)).toEqual([{ id: "1", title: "staged" }]);
	});
	it("[ISSUE-3504-ITEM-2] once the flow saved the staged values, a refetch takes the server's value for them again", async () => {
		const { sink, flow, update, connector } = setup({ a: TITLE, b: NOTE });
		await loaded(sink);
		await set(sink, "title", "staged");
		expect(await go(flow, "b", true)).toBeNull();
		expect(sent(update)).toEqual([{ id: "1", title: "staged" }]);
		MockConnector.prototype.update.call(connector, {
			id: "1",
			title: "T-server",
		});
		await act(async () => {
			await sink.ctx!.refetchForm();
		});
		await waitFor(() => expect(sink.ctx!.values.title).toBe("T-server"));
		expect(sink.ctx!.dirty).toBe(false);
	});
	/**
	 * A nested Form (record "2" of its own connector, nestedFormName "child") in stage a
	 */
	const nestedSetup = (nestedSubmitBeforeParent: boolean) => {
		const childConnector = new MockConnector(recordData());
		const childUpdate = vi.spyOn(childConnector, "update");
		const childModel = makeModel({}, childConnector);
		const child: Sink = {};
		const ChildPage = () => {
			child.ctx = useFormContext<ModelUnknown>();
			return <FormField name={"title"} />;
		};
		const Nested = () => (
			<Form
				model={childModel}
				id={"2"}
				nestedFormName={"child"}
				errorComponent={DefaultErrorComponent}
				customProps={undefined}
				nestedSubmitBeforeParent={nestedSubmitBeforeParent}
			>
				{ChildPage}
			</Form>
		);
		const parent = setup({
			a: () => (
				<>
					<FormField name={"title"} />
					<Nested />
				</>
			),
			b: NOTE,
		});
		return { ...parent, child, childUpdate };
	};

	it("[ISSUE-3504-ITEM-3] the edits of a nested form in a stage that was left keep the form dirty and are saved by the flow's save", async () => {
		const { sink, flow, update, child, childUpdate } = nestedSetup(false);
		await loaded(sink);
		await waitFor(() => expect(child.ctx?.values.title).toBe("T2"));
		await set(child, "title", "child edit");
		expect(sink.ctx!.dirty).toBe(true);
		expect(await go(flow, "b", false)).toBeNull();
		// staged with stage a, like the values of its fields: stage b's own values are unchanged
		expect(sink.ctx!.stagedDirty, "the parent after leaving the stage").toBe(
			true,
		);
		expect(sink.ctx!.dirty, "the values of stage b").toBe(false);

		await set(sink, "note", "n");
		expect(await go(flow, "c", true)).toBeNull();
		expect(sent(update)).toEqual([{ id: "1", note: "n" }]);
		expect(sent(childUpdate), "the nested form's save").toEqual([
			expect.objectContaining({ id: "2", title: "child edit" }),
		]);
		expect(sink.ctx!.stagedDirty, "after the save").toBe(false);
		expect(sink.ctx!.dirty, "after the save").toBe(false);
	});

	it("[ISSUE-3504-ITEM-3] with nestedSubmitBeforeParent, a stage change that only stages saves nothing", async () => {
		const { sink, flow, child, childUpdate } = nestedSetup(true);
		await loaded(sink);
		await waitFor(() => expect(child.ctx?.values.title).toBe("T2"));
		await set(child, "title", "child edit");
		expect(await go(flow, "b", false)).toBeNull();
		expect(
			childUpdate,
			"requests sent by goToStage(b, false)",
		).not.toHaveBeenCalled();
	});

	it("[ISSUE-3504-ITEM-3] with nestedSubmitBeforeParent, the flow's save saves the nested form of a stage that was left, before the parent", async () => {
		const { sink, flow, update, child, childUpdate } = nestedSetup(true);
		await loaded(sink);
		await waitFor(() => expect(child.ctx?.values.title).toBe("T2"));
		await set(child, "title", "child edit");
		expect(await go(flow, "b", false)).toBeNull();
		expect(sink.ctx!.stagedDirty, "after leaving the stage").toBe(true);

		await set(sink, "note", "n");
		expect(await go(flow, "c", true)).toBeNull();
		expect(sent(childUpdate)).toEqual([
			expect.objectContaining({ id: "2", title: "child edit" }),
		]);
		expect(sent(update)).toEqual([{ id: "1", note: "n" }]);
		expect(
			childUpdate.mock.invocationCallOrder[0],
			"the nested form's save, compared to the parent's",
		).toBeLessThan(update.mock.invocationCallOrder[0]);
		expect(sink.ctx!.stagedDirty, "after the save").toBe(false);
	});

	it("[ISSUE-3504-ITEM-3] leaving the stage moves the nested form's edits from dirty to stagedDirty, and the form never looks clean in between", async () => {
		const events: FormDirtyEvent[] = [];
		const { sink, flow, child } = nestedSetup(false);
		await loaded(sink);
		await waitFor(() => expect(child.ctx?.values.title).toBe("T2"));
		await set(child, "title", "child edit");
		sink.ctx!.addEventListener("dirty", (event) => events.push(event));
		expect(await go(flow, "b", false)).toBeNull();
		expect(events.at(-1)).toEqual({ dirty: false, stagedDirty: true });
		expect(events, "the dirty events of the stage change").not.toContainEqual({
			dirty: false,
			stagedDirty: false,
		});
	});

	it('[ISSUE-3504-ITEM-3] a custom field set "staged" counts toward stagedDirty in a flow form', async () => {
		const { sink } = setup({ a: TITLE, b: NOTE });
		await loaded(sink);
		act(() => sink.ctx!.setCustomFieldDirty("queue", "staged"));
		await settle();
		expect(sink.ctx!.stagedDirty).toBe(true);
		expect(sink.ctx!.dirty).toBe(false);
		act(() => sink.ctx!.setCustomFieldDirty("queue", true));
		await settle();
		expect(sink.ctx!.dirty, "set true").toBe(true);
		expect(sink.ctx!.stagedDirty, "set true").toBe(false);
		act(() => sink.ctx!.setCustomFieldDirty("queue", false));
		await settle();
		expect(sink.ctx!.dirty || sink.ctx!.stagedDirty, "set false").toBe(false);
	});

	it('[ISSUE-3504-ITEM-3] without flowEngine a custom field set "staged" counts toward dirty', async () => {
		const sink: Sink = {};
		mountForm(makeModel(), () => {
			sink.ctx = useFormContext<ModelUnknown>();
			return <FormField name={"title"} />;
		});
		await loaded(sink);
		act(() => sink.ctx!.setCustomFieldDirty("queue", "staged"));
		await settle();
		expect(sink.ctx!.dirty).toBe(true);
		expect(sink.ctx!.stagedDirty).toBe(false);
	});

	it("[ISSUE-3504-ITEM-3] a nested form shown again gets its edits back, counts toward dirty again and is saved once", async () => {
		const { sink, flow, child, childUpdate } = nestedSetup(false);
		await loaded(sink);
		await waitFor(() => expect(child.ctx?.values.title).toBe("T2"));
		await set(child, "title", "child edit");
		expect(await go(flow, "b", false)).toBeNull();
		expect(await go(flow, "a", false)).toBeNull();
		await waitFor(() => expect(child.ctx?.values.title).toBe("child edit"));
		expect(sink.ctx!.dirty, "the shown stage's nested form").toBe(true);
		expect(sink.ctx!.stagedDirty).toBe(false);

		expect(await go(flow, "b", true)).toBeNull();
		expect(sent(childUpdate)).toEqual([
			expect.objectContaining({ id: "2", title: "child edit" }),
		]);
		expect(sink.ctx!.dirty || sink.ctx!.stagedDirty, "after the save").toBe(
			false,
		);
	});

	it("[ISSUE-3504-ITEM-3] a nested form hidden within its stage, with nothing staged, follows onlySubmitMounted", async () => {
		const childConnector = new MockConnector(recordData());
		const childUpdate = vi.spyOn(childConnector, "update");
		const childModel = makeModel({}, childConnector);
		const child: Sink = {};
		const toggle: { setShow?: (show: boolean) => void } = {};
		const ChildPage = () => {
			child.ctx = useFormContext<ModelUnknown>();
			return <FormField name={"title"} />;
		};
		const Toggled = () => {
			const [show, setShow] = useState(true);
			toggle.setShow = setShow;
			return show ? (
				<Form
					model={childModel}
					id={"2"}
					nestedFormName={"child"}
					errorComponent={DefaultErrorComponent}
					customProps={undefined}
				>
					{ChildPage}
				</Form>
			) : null;
		};
		const { sink, flow } = setup({ a: () => <Toggled />, b: NOTE });
		await loaded(sink);
		await waitFor(() => expect(child.ctx?.values.title).toBe("T2"));
		await set(child, "title", "child edit");
		expect(sink.ctx!.dirty).toBe(true);

		act(() => toggle.setShow!(false));
		await settle();
		expect(sink.ctx!.dirty, "with the nested form hidden").toBe(false);
		expect(sink.ctx!.stagedDirty, "with the nested form hidden").toBe(false);
		expect(await go(flow, "b", true)).toBeNull();
		expect(childUpdate).not.toHaveBeenCalled();
	});

	it("[ISSUE-3504-ITEM-4] a preSubmit that cancels keeps the stage, and safeGoToStage resolves false", async () => {
		const preSubmit = vi.fn(() => Promise.resolve(true));
		const { sink, flow, update } = setup(
			{ a: TITLE, b: NOTE },
			{ formProps: { preSubmit } },
		);
		await loaded(sink);
		await set(sink, "title", "x");
		let result: boolean | undefined;
		await act(async () => {
			result = await flow.props!.safeGoToStage("b", true);
		});
		await settle();
		expect(preSubmit).toHaveBeenCalledTimes(1);
		expect(update).not.toHaveBeenCalled();
		expect(flow.props!.stage, "the stage after a cancelled save").toBe("a");
		expect(result).toBe(false);
	});

	it("[ISSUE-3504-ITEM-4] a preSubmit that throws keeps the stage, and safeGoToStage resolves false", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const preSubmit = vi.fn(() => Promise.reject(new Error("check failed")));
		const { sink, flow, update } = setup(
			{ a: TITLE, b: NOTE },
			{ formProps: { preSubmit } },
		);
		await loaded(sink);
		await set(sink, "title", "x");
		let result: boolean | undefined;
		await act(async () => {
			result = await flow.props!.safeGoToStage("b", true);
		});
		await settle();
		expect(update).not.toHaveBeenCalled();
		expect(flow.props!.stage, "the stage after a failed preSubmit").toBe("a");
		expect(result).toBe(false);
	});

	it("[ISSUE-3504-ITEM-4] goToStage resolves false while preSubmit cancels, and true once the stage changed", async () => {
		let cancel = true;
		const preSubmit = vi.fn(() => cancel);
		const { sink, flow, update } = setup(
			{ a: TITLE, b: NOTE },
			{ formProps: { preSubmit } },
		);
		await loaded(sink);
		await set(sink, "title", "x");
		const goTo = async (stage: St, toServer: boolean) => {
			let result: boolean | undefined;
			await act(async () => {
				result = await flow.props!.goToStage(stage, toServer);
			});
			await settle();
			return result;
		};
		expect(await goTo("b", false), "a cancelled stage change").toBe(false);
		expect(flow.props!.stage).toBe("a");
		expect(sink.ctx!.dirty, "the edit after a cancelled stage change").toBe(
			true,
		);

		cancel = false;
		expect(await goTo("b", false)).toBe(true);
		expect(flow.props!.stage).toBe("b");
		cancel = true;
		expect(await goTo("b", true), "a cancelled save that stays").toBe(false);
		expect(update).not.toHaveBeenCalled();
		cancel = false;
		expect(await goTo("b", true), "a save that stays").toBe(true);
		expect(update).toHaveBeenCalledTimes(1);
	});

	it("[ISSUE-3504-ITEM-5] a second stage change while one saves is refused, and the form stays busy until the save finished", async () => {
		const { sink, flow, update, connector } = setup({ a: TITLE, b: NOTE });
		await loaded(sink);
		const release = hold(update, connector);
		await set(sink, "title", "x");
		let first!: Promise<boolean>;
		act(() => {
			first = flow.props!.goToStage("c", true);
		});
		await waitFor(() => expect(sink.ctx!.submitting).toBe(true));

		let second: boolean | undefined;
		await act(async () => {
			second = await flow.props!.safeGoToStage("b", false);
		});
		await settle();
		expect(sink.ctx!.submitting, "busy while the first save runs").toBe(true);
		expect(flow.props!.stage, "the stage while the first save runs").toBe("a");
		expect(second).toBe(false);

		await release();
		await act(async () => {
			await first;
		});
		await settle();
		expect(flow.props!.stage).toBe("c");
	});

	it("[ISSUE-3504-ITEM-5] goToStage rejects while a stage change runs, submits nothing, shows and reports nothing, and the next one after it goes through", async () => {
		const before = { ...getErrorReportingConfig() };
		const report = vi.fn();
		configureErrorReporting({ report, shouldReport: () => true });
		onTestFinished(() => configureErrorReporting(before));
		const preSubmit = vi.fn(() => false);
		const { sink, flow, update, connector } = setup(
			{ a: TITLE, b: NOTE },
			{ formProps: { preSubmit } },
		);
		await loaded(sink);
		const release = hold(update, connector);
		await set(sink, "title", "x");
		let first!: Promise<boolean>;
		act(() => {
			first = flow.props!.goToStage("c", true);
		});
		await waitFor(() => expect(sink.ctx!.submitting).toBe(true));

		const error = await go(flow, "b", false);
		expect(String(error), "what the second goToStage rejected with").toContain(
			'"b"',
		);
		expect(preSubmit, "submits run").toHaveBeenCalledTimes(1);
		expect(report, "errors reported").not.toHaveBeenCalled();
		expect(screen.queryByRole("dialog"), "an error dialog").toBeNull();
		expect(sink.ctx!.submitting, "busy while the first save runs").toBe(true);

		await release();
		let firstResult: boolean | undefined;
		await act(async () => {
			firstResult = await first;
		});
		await settle();
		expect(firstResult).toBe(true);
		expect(flow.props!.stage).toBe("c");
		expect(await go(flow, "b", false), "a stage change after it").toBeNull();
		expect(flow.props!.stage).toBe("b");
	});

	it("[ISSUE-3504-ITEM-5] after a stage change whose save failed, the next stage change goes through", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const { sink, flow, update } = setup({ a: TITLE, b: NOTE });
		await loaded(sink);
		await set(sink, "title", "x");
		update.mockRejectedValueOnce(new Error("server down"));
		expect(String(await go(flow, "c", true))).toContain("server down");
		expect(flow.props!.stage, "the stage after the failed save").toBe("a");
		expect(await go(flow, "b", false), "the next stage change").toBeNull();
		expect(flow.props!.stage).toBe("b");
	});

	it("[ISSUE-3504-ITEM-9] a read-only FlowEngineSaveButton says why it is disabled", async () => {
		const { sink } = setup(
			{
				a: pageStage("title", () => [<FlowEngineSaveButton key={"s"} />]),
			},
			{ formProps: { readOnlyReasons: { perm: "You may not edit people" } } },
		);
		await loaded(sink);
		const save = screen.getByRole("button", { name: "Save" });
		expect(save).toHaveAttribute("aria-disabled", "true");
		expect(save).toHaveAccessibleDescription("You may not edit people");
	});
	it("[ISSUE-3504-ITEM-9] the reason shows in a tooltip when the pointer is on the read-only Save", async () => {
		const { sink } = setupSave({ perm: "You may not edit people" });
		await loaded(sink);
		const save = screen.getByRole("button", { name: "Save" });
		expect(screen.queryByRole("tooltip")).toBeNull();
		fireEvent.mouseOver(save);
		expect(await screen.findByRole("tooltip")).toHaveTextContent(
			"You may not edit people",
		);
	});
	it("[ISSUE-3504-ITEM-9] several reasons are joined, reasons without a text are left out", async () => {
		const { sink } = setupSave({ a: "One", b: null, c: "Two" });
		await loaded(sink);
		expect(
			screen.getByRole("button", { name: "Save" }),
		).toHaveAccessibleDescription("One, Two");
	});
	it("[ISSUE-3504-ITEM-9] read-only without a reason text: Save is disabled and has no description", async () => {
		const { sink } = setupSave({ perm: null });
		await loaded(sink);
		const save = screen.getByRole("button", { name: "Save" });
		expect(save).toHaveAttribute("aria-disabled", "true");
		expect(save).not.toHaveAttribute("aria-describedby");
	});
	it("[ISSUE-3504-ITEM-9] an editable form's Save has no description", async () => {
		const { sink } = setupSave(undefined);
		await loaded(sink);
		expect(screen.getByRole("button", { name: "Save" })).not.toHaveAttribute(
			"aria-describedby",
		);
	});
	it("[ISSUE-3504-ITEM-9] the caller's own description is kept in front of the reason", async () => {
		const { sink } = setupSave(
			{ perm: "You may not edit people" },
			{ "aria-describedby": "save-hint" },
		);
		await loaded(sink);
		const hint = document.createElement("p");
		hint.id = "save-hint";
		hint.textContent = "Saves every step.";
		document.body.appendChild(hint);
		try {
			expect(
				screen.getByRole("button", { name: "Save" }),
			).toHaveAccessibleDescription(
				"Saves every step. You may not edit people",
			);
		} finally {
			hint.remove();
		}
	});
	it("[ISSUE-3504-ITEM-9] while the form saves, Save says so and stays the same element", async () => {
		const { sink, update, connector } = setupSave(undefined);
		await loaded(sink);
		const release = hold(update, connector);
		fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
			target: { value: "x" },
		});
		await settle();
		const save = screen.getByRole("button", { name: "Save" });
		fireEvent.click(save);
		await waitFor(() =>
			expect(save).toHaveAccessibleDescription(
				"The form is currently being saved",
			),
		);
		expect(screen.getByRole("button", { name: "Save" })).toBe(save);
		await release();
		await waitFor(() => expect(save).not.toHaveAttribute("aria-describedby"));
		expect(screen.getByRole("button", { name: "Save" })).toBe(save);
		expect(update).toHaveBeenCalledTimes(1);
	});
	it("[ISSUE-3504-ITEM-6] goToStage with a stage name that has no component rejects and keeps the form", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const boundary = errorBoundary();
		const connector = new MockConnector(recordData());
		const sink: Sink = {};
		const flow: Flow = { mounts: {} };
		const stages = makeStages(flow, { a: TITLE, b: NOTE });
		const Page = (formProps: PageProps<ModelUnknown, unknown>) => {
			sink.ctx = useFormContext<ModelUnknown>();
			return (
				<boundary.Boundary>
					<FlowEngine<ModelUnknown, St, unknown>
						defaultStage={"a"}
						formProps={formProps}
					>
						{stages}
					</FlowEngine>
				</boundary.Boundary>
			);
		};
		mountForm(makeModel({}, connector), Page as never, { flowEngine: true });
		await loaded(sink);
		const error = await go(flow, "zzz" as St, false);
		expect(boundary.caught.message, "the render error").toBeNull();
		expect(screen.getByRole("textbox", { name: "Title" })).toBeVisible();
		expect(String(error)).toContain("zzz");
	});
	it("[ISSUE-3504-ITEM-6] goToStage with a stage name that has no component saves and stages nothing", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const { sink, flow, update } = setup({ a: TITLE, b: NOTE });
		await loaded(sink);
		await set(sink, "title", "x");
		const error = await go(flow, "zzz" as St, true);
		expect(String(error)).toContain("zzz");
		expect(update, "sent to the server").not.toHaveBeenCalled();
		expect(sink.ctx!.dirty, "the typed value is still unsaved").toBe(true);
		expect(flow.props!.stage).toBe("a");
		expect(screen.getByRole("textbox", { name: "Title" })).toHaveValue("x");
	});
	it("[ISSUE-3504-ITEM-6] safeGoToStage with a stage name that has no component resolves false and reports the error", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		const before = { ...getErrorReportingConfig() };
		const report = vi.fn();
		configureErrorReporting({ report, shouldReport: () => true });
		try {
			const { sink, flow, update } = setup({ a: TITLE, b: NOTE });
			await loaded(sink);
			let result: boolean | undefined;
			await act(async () => {
				result = await flow.props!.safeGoToStage("zzz" as St, true);
			});
			await settle();
			expect(result).toBe(false);
			expect(update).not.toHaveBeenCalled();
			expect(flow.props!.stage).toBe("a");
			expect(screen.getByRole("textbox", { name: "Title" })).toBeVisible();
			expect(report).toHaveBeenCalledTimes(1);
			const [reported, context] = report.mock.calls[0] as [
				Error,
				{ source: string },
			];
			expect(reported.message).toContain('"zzz"');
			expect(context.source).toBe("FlowEngine.goToStage");
			expect(log, "logged for the developer").toHaveBeenCalledWith(
				expect.any(String),
				reported,
			);
		} finally {
			configureErrorReporting(before);
		}
	});
	it("[ISSUE-3504-ITEM-6] a name every object inherits (constructor) is no stage either", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const { sink, flow, update } = setup({ a: TITLE, b: NOTE });
		await loaded(sink);
		const error = await go(flow, "constructor" as St, true);
		expect(String(error)).toContain('"constructor"');
		expect(update).not.toHaveBeenCalled();
		expect(screen.getByRole("textbox", { name: "Title" })).toBeVisible();
	});
	it("[ISSUE-3504-ITEM-6] an unknown defaultStage fails the render with the error goToStage rejects with", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const { sink, flow, unmount } = setup({ a: TITLE, b: NOTE });
		await loaded(sink);
		const error = await go(flow, "zzz" as St, false);
		expect(error).toBeInstanceOf(Error);
		unmount();

		const boundary = errorBoundary();
		const stages = makeStages({ mounts: {} }, { a: TITLE });
		const Page = (formProps: PageProps<ModelUnknown, unknown>) => (
			<boundary.Boundary>
				<FlowEngine<ModelUnknown, St, unknown>
					defaultStage={"zzz" as St}
					formProps={formProps}
				>
					{stages}
				</FlowEngine>
			</boundary.Boundary>
		);
		mountForm(makeModel({}, new MockConnector(recordData())), Page as never, {
			flowEngine: true,
		});
		await waitFor(() => expect(boundary.caught.message).not.toBeNull());
		expect(boundary.caught.message).toBe((error as Error).message);
	});
	it("[ISSUE-3504-ITEM-6] a stage that children gets after mount can be shown", async () => {
		const sink: Sink = {};
		const flow: Flow = { mounts: {} };
		const all = makeStages(flow, { a: TITLE, b: NOTE, c: TITLE });
		const first = { a: all.a, b: all.b } as typeof all;
		let addC!: () => void;
		const Page = (formProps: PageProps<ModelUnknown, unknown>) => {
			sink.ctx = useFormContext<ModelUnknown>();
			const [stages, setStages] = useState(first);
			addC = () => setStages(all);
			return (
				<FlowEngine<ModelUnknown, St, unknown>
					defaultStage={"a"}
					formProps={formProps}
				>
					{stages}
				</FlowEngine>
			);
		};
		mountForm(makeModel({}, new MockConnector(recordData())), Page as never, {
			flowEngine: true,
		});
		await loaded(sink);
		act(() => addC());
		await settle();
		expect(await go(flow, "c", false)).toBeNull();
		expect(flow.props!.stage).toBe("c");
	});
	it("[ISSUE-3504-ITEM-7] after a stage change from a focused button, focus is in the new stage", async () => {
		const next = (stage: St) => (p: StageProps) => [
			<ActionButton
				key={"n"}
				onClick={() => void p.safeGoToStage(stage, false)}
			>
				{"Next " + p.stage}
			</ActionButton>,
		];
		const { sink, flow } = setup({
			a: pageStage("title", next("b")),
			b: pageStage("note", next("c")),
		});
		await loaded(sink);
		const button = screen.getByRole("button", { name: "Next a" });
		button.focus();
		expect(button).toHaveFocus();
		fireEvent.click(button);
		await waitFor(() => expect(flow.props!.stage).toBe("b"));
		await settle();
		expect(document.activeElement, "focus on the page").not.toBe(document.body);
		expect(
			screen
				.getByRole("textbox", { name: "Note" })
				.closest("form")
				?.contains(document.activeElement),
		).toBe(true);
	});
	it("[ISSUE-3504-ITEM-7] the new stage's container takes the focus, named after the stage's stageLabels entry", async () => {
		const { sink, flow } = setupEngine(
			{
				a: pageStage("title", nextTo("b")),
				b: pageStage("note", nextTo("c")),
				c: pageStage(null, nextTo("a")),
			},
			{ stageLabels: STAGE_LABELS },
		);
		await loaded(sink);
		expect(document.activeElement, "nothing is focused on mount").toBe(
			document.body,
		);
		const first = screen.getByRole("group", { name: "Title step" });
		expect(first).not.toHaveFocus();

		screen.getByRole("button", { name: "Next a" }).focus();
		fireEvent.click(screen.getByRole("button", { name: "Next a" }));
		await waitFor(() => expect(flow.props!.stage).toBe("b"));
		await settle();
		const second = screen.getByRole("group", { name: "Note step" });
		expect(second).toHaveFocus();
		expect(second).toHaveAttribute("tabindex", "-1");
		expect(second).toContainElement(
			screen.getByRole("textbox", { name: "Note" }),
		);

		// a stage without a label: the container is focused, but is no named group
		fireEvent.click(screen.getByRole("button", { name: "Next b" }));
		await waitFor(() => expect(flow.props!.stage).toBe("c"));
		await settle();
		expect(screen.queryByRole("group")).toBeNull();
		expect(document.activeElement).toContainElement(
			screen.getByRole("button", { name: "Next c" }),
		);
	});
	it("[ISSUE-3504-ITEM-7] focus that fell to a container around the flow during the stage change goes to the new stage", async () => {
		const { sink, flow } = setupEngine({ a: TITLE_AND_NEXT, b: NOTE_ONLY });
		await loaded(sink);
		screen.getByRole("button", { name: "Next a" }).focus();
		// a dialog's focus trap takes back the focus of a button that disabled itself
		act(() => screen.getByTestId("around").focus());
		await goFromCode(flow, "b");
		expect(document.activeElement).not.toBe(screen.getByTestId("around"));
		expect(document.activeElement).toContainElement(
			screen.getByRole("textbox", { name: "Note" }),
		);
	});
	it("[ISSUE-3504-ITEM-7] a stage that focuses a field itself keeps that focus", async () => {
		const { sink, flow } = setupEngine({
			a: TITLE_AND_NEXT,
			b: () => <FormField name={"note"} autoFocus />,
		});
		await loaded(sink);
		screen.getByRole("button", { name: "Next a" }).focus();
		await goFromCode(flow, "b");
		expect(screen.getByRole("textbox", { name: "Note" })).toHaveFocus();
	});
	it("[ISSUE-3504-ITEM-7] focus outside the flow stays there", async () => {
		const { sink, flow } = setupEngine({ a: TITLE_AND_NEXT, b: NOTE_ONLY });
		await loaded(sink);
		const outside = screen.getByRole("textbox", { name: "Outside" });
		outside.focus();
		await goFromCode(flow, "b");
		expect(outside).toHaveFocus();
	});
	it("[ISSUE-3504-ITEM-7] a stage change to the shown stage (save and stay) leaves the focus where it is", async () => {
		const { sink, flow } = setupEngine({ a: TITLE_AND_NEXT });
		await loaded(sink);
		const title = screen.getByRole("textbox", { name: "Title" });
		title.focus();
		await goFromCode(flow, "a");
		expect(title).toHaveFocus();
	});
	it("[ISSUE-3504-ITEM-7] disableAutoFocus leaves the focus to the app", async () => {
		const { sink, flow } = setupEngine(
			{ a: TITLE_AND_NEXT, b: NOTE_ONLY },
			{ disableAutoFocus: true, stageLabels: STAGE_LABELS },
		);
		await loaded(sink);
		screen.getByRole("button", { name: "Next a" }).focus();
		await goFromCode(flow, "b");
		expect(document.activeElement).toBe(document.body);
		expect(screen.getByRole("group", { name: "Note step" })).toBeVisible();
	});
	it("[ISSUE-3504-ITEM-21] the stage's container is focusable only while it holds the focus a stage change gave it", async () => {
		const { sink, flow } = setupEngine(
			{ a: TITLE_AND_NEXT, b: NOTE_ONLY },
			{ stageLabels: STAGE_LABELS },
		);
		await loaded(sink);
		const container = screen.getByRole("group", { name: "Title step" });
		expect(container, "on mount").not.toHaveAttribute("tabindex");

		screen.getByRole("button", { name: "Next a" }).focus();
		await goFromCode(flow, "b");
		expect(container).toHaveFocus();
		expect(container).toHaveAttribute("tabindex", "-1");
		act(() => screen.getByRole("textbox", { name: "Note" }).focus());
		expect(container, "after the focus moved on").not.toHaveAttribute(
			"tabindex",
		);

		// the focus falls to the page when the Note field goes with its stage
		await goFromCode(flow, "a");
		expect(container).toHaveFocus();
		expect(container).toHaveAttribute("tabindex", "-1");
		// a pointer press on the stage's blank space, before the browser moves the focus
		fireEvent.pointerDown(container);
		expect(container, "after a pointer press").not.toHaveAttribute("tabindex");
	});
	it("[ISSUE-3504-ITEM-11] FlowEngineSaveButton does not render again on every keystroke", async () => {
		let renders = 0;
		const onRender = () => {
			renders++;
		};
		// a memoized slot with no props: only a context the button reads can render it again
		const SaveSlot = React.memo(function SaveSlot() {
			return (
				<React.Profiler id={"save"} onRender={onRender}>
					<FlowEngineSaveButton />
				</React.Profiler>
			);
		});
		// the Framework applies its language once moment's locale has loaded, which renders
		// every translated text again (the button's label too); under load that comes after
		// the first keystroke. It sets <html lang> then: wait for that before counting.
		document.documentElement.lang = "";
		const { sink, container } = setup({
			a: () => (
				<>
					<FormField name={"title"} />
					<SaveSlot />
				</>
			),
		});
		await loaded(sink);
		await waitFor(() => expect(document.documentElement.lang).not.toBe(""), {
			timeout: 10000,
		});
		// Save is marked with aria-disabled, never the native disabled (toBeEnabled always passes)
		expect(
			screen.getByRole("button", { name: "Save" }),
			"nothing to save before the first keystroke",
		).toHaveAttribute("aria-disabled", "true");
		const input = inputOf(container, "title");
		fireEvent.change(input, { target: { value: "x" } });
		await settle();
		// the first keystroke makes the form dirty, which renders the button once more, now
		// available: wait for that before counting, so only the next two keystrokes count
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Save" })).not.toHaveAttribute(
				"aria-disabled",
			),
		);
		renders = 0;
		fireEvent.change(input, { target: { value: "xy" } });
		fireEvent.change(input, { target: { value: "xyz" } });
		await settle();
		expect(sink.ctx!.values.title).toBe("xyz");
		expect(renders, "renders of the Save button for two keystrokes").toBe(0);
	});
	it("[ISSUE-3504-ITEM-16] the stage is not in the history: stage changes add no entry and keep the URL, and a new mount starts at defaultStage", async () => {
		const entries = window.history.length;
		const href = window.location.href;
		const state: unknown = window.history.state;
		const first = setup({ a: TITLE, b: NOTE, c: TITLE });
		await loaded(first.sink);
		expect(await go(first.flow, "b", false)).toBeNull();
		expect(await go(first.flow, "c", true)).toBeNull();
		expect(first.flow.props!.stage).toBe("c");
		expect(window.history.length, "history entries").toBe(entries);
		expect(window.location.href).toBe(href);
		expect(window.history.state).toEqual(state);
		first.unmount();

		const second = setup({ a: TITLE, b: NOTE, c: TITLE });
		await loaded(second.sink);
		expect(second.flow.props!.stage).toBe("a");
	});
	it("[ISSUE-3504-ITEM-18] FlowEngineFormPage and FlowEngineFormPageButtons keep their type parameter, so customProps is checked against the Form's", () => {
		// A type test: vitest does not type-check, tsc does
		// (node_modules/.bin/tsc -p tsconfig-test.json --noEmit). While React.memo drops
		// the type parameter, the type arguments below do not compile (TS2558), customProps
		// is checked against { buttons } only (the missing goBack goes unnoticed) and
		// customProps written out with goBack does not compile (TS2353).
		const customProps: CrudFormProps = {
			goBack: () => {},
			open: () => {},
			hasCustomSubmitHandler: false,
		};
		const formProps = { customProps } as PageProps<ModelUnknown, CrudFormProps>;
		assertType<React.ReactElement>(
			<FlowEngineFormPage<CrudFormProps>
				{...formProps}
				customProps={{ ...formProps.customProps, buttons: [] }}
			>
				{null}
			</FlowEngineFormPage>,
		);
		assertType<React.ReactElement>(
			<FlowEngineFormPage<CrudFormProps>
				{...formProps}
				// @ts-expect-error CrudFormProps' goBack, open and hasCustomSubmitHandler are missing
				customProps={{ buttons: [] }}
			>
				{null}
			</FlowEngineFormPage>,
		);
		assertType<React.ReactElement>(
			<FlowEngineFormPage
				{...formProps}
				customProps={{ goBack: customProps.goBack, buttons: [] }}
			>
				{null}
			</FlowEngineFormPage>,
		);
		const footerProps = {} as FlowEngineFormPageButtonsProps<CrudFormProps>;
		assertType<React.ReactElement>(
			<FlowEngineFormPageButtons<CrudFormProps> {...footerProps} />,
		);
	});
});
