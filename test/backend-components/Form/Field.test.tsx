import { describe, expect, it, vi } from "vitest";
import React from "react";
import { act, screen } from "@testing-library/react";
import FormField, {
	FormFieldContextType,
	useFormFieldContext,
} from "../../../src/backend-components/Form/Field";
import { useFormContext } from "../../../src/backend-components/Form/Form";
import {
	ModelDataType,
	ModelDataTypeStringRendererMUI,
	ModelFieldDefinitionUnknown,
	ModelRenderParams,
	ModelUnknown,
} from "../../../src/backend-integration";
import {
	capture,
	loaded,
	makeModel,
	mountForm,
	settle,
	setupFormTests,
	Sink,
} from "./formFixture";

setupFormTests();

/**
 * A string type that records the render params of every render
 */
const recordingType = () => {
	const type = new ModelDataTypeStringRendererMUI();
	const renders: ModelRenderParams<string>[] = [];
	const original = type.render.bind(type);
	type.render = (params: ModelRenderParams<string>) => {
		renders.push(params);
		return original(params);
	};
	return { type, renders };
};

/**
 * Makes the type render the field again when one of the given fields changes
 */
const setUpdateHooks = (type: ModelDataType<string>, updateHooks: string[]) => {
	type.settings = { updateHooks };
};

describe("FormField: render params", () => {
	it("[ISSUE-3501-ITEM-22] initialValue of a dot-notation field is its server value", async () => {
		const { type, renders } = recordingType();
		const sink: Sink = {};
		mountForm(
			makeModel({ "address.city": { type } }),
			capture(sink, () => <FormField name={"address.city"} />),
		);
		await loaded(sink);
		const last = renders[renders.length - 1];
		expect(last.value).toBe("C1");
		expect(last.initialValue).toBe("C1");
	});
});

describe("FormField: updateHooks", () => {
	it("[ISSUE-3501-ITEM-33] switching the overriding type to one with more updateHooks does not break the field's memo", async () => {
		const errors = vi.spyOn(console, "error").mockImplementation(() => {});
		const oneHook = new ModelDataTypeStringRendererMUI();
		setUpdateHooks(oneHook, ["reason"]);
		const twoHooks = new ModelDataTypeStringRendererMUI();
		setUpdateHooks(twoHooks, ["reason", "note"]);
		const sink: Sink = {};
		let setWide: (wide: boolean) => void = () => {};
		const Content = () => {
			sink.ctx = useFormContext<ModelUnknown>();
			const [wide, set] = React.useState(false);
			setWide = set;
			const overrides = React.useMemo(
				() => ({ type: wide ? twoHooks : oneHook }),
				[wide],
			);
			return <FormField name={"title"} overrides={overrides} />;
		};
		mountForm(makeModel(), Content);
		await loaded(sink);
		act(() => setWide(true));
		await settle();
		expect(
			errors.mock.calls.filter((call) =>
				String(call[0]).includes("changed size between renders"),
			),
		).toEqual([]);
	});

	it("[ISSUE-3501-ITEM-33] after the overriding type switched to one with more updateHooks, a change of the added hook's field renders the field again", async () => {
		// React's warning about the memo's dependency list, logged before the fix
		vi.spyOn(console, "error").mockImplementation(() => {});
		const oneHook = new ModelDataTypeStringRendererMUI();
		setUpdateHooks(oneHook, ["reason"]);
		const { type: twoHooks, renders } = recordingType();
		setUpdateHooks(twoHooks, ["reason", "note"]);
		const sink: Sink = {};
		let setWide: (wide: boolean) => void = () => {};
		const Content = () => {
			sink.ctx = useFormContext<ModelUnknown>();
			const [wide, set] = React.useState(false);
			setWide = set;
			const overrides = React.useMemo(
				() => ({ type: wide ? twoHooks : oneHook }),
				[wide],
			);
			return <FormField name={"title"} overrides={overrides} />;
		};
		mountForm(makeModel(), Content);
		await loaded(sink);
		act(() => setWide(true));
		await settle();
		expect(renders.length).toBeGreaterThan(0);
		act(() => sink.ctx!.setFieldValue("note", "Changed"));
		await settle();
		expect(renders[renders.length - 1].values.note).toBe("Changed");
	});

	it("[ISSUE-3501-ITEM-33] a change of a field the type does not hook leaves the field as it is", async () => {
		const { type, renders } = recordingType();
		setUpdateHooks(type, ["reason"]);
		const sink: Sink = {};
		mountForm(
			makeModel({ title: { type } }),
			capture(sink, () => <FormField name={"title"} />),
		);
		await loaded(sink);
		const before = renders.length;
		act(() => sink.ctx!.setFieldValue("note", "Changed"));
		await settle();
		expect(renders).toHaveLength(before);
		act(() => sink.ctx!.setFieldValue("reason", "Changed"));
		await settle();
		expect(renders.length).toBeGreaterThan(before);
		expect(renders[renders.length - 1].values.reason).toBe("Changed");
	});
});

describe("FormField: FormFieldContext", () => {
	it("[ISSUE-3501-ITEM-22] a dot-notation field's initialValue in the context stays its server value while the user edits it", async () => {
		const seen: FormFieldContextType<unknown>[] = [];
		const Probe = () => {
			seen.push(useFormFieldContext());
			return null;
		};
		const type = new ModelDataTypeStringRendererMUI();
		type.render = () => <Probe />;
		const sink: Sink = {};
		mountForm(
			makeModel({ "address.city": { type } }),
			capture(sink, () => <FormField name={"address.city"} />),
		);
		await loaded(sink);
		expect(seen[seen.length - 1]).toMatchObject({
			value: "C1",
			initialValue: "C1",
		});
		act(() => sink.ctx!.setFieldValue("address.city", "Edited"));
		await settle();
		expect(seen[seen.length - 1]).toMatchObject({
			value: "Edited",
			initialValue: "C1",
		});
	});
});

describe("FormField: overrides", () => {
	it("[ISSUE-3501-ITEM-24] a function override that changes its argument does not change the model", async () => {
		const model = makeModel();
		const mutate = (original: ModelFieldDefinitionUnknown) => {
			original.getLabel = () => "Company name";
			return original;
		};
		const sink: Sink = {};
		mountForm(
			model,
			capture(sink, () => <FormField name={"title"} overrides={mutate} />),
		);
		await loaded(sink);
		expect(screen.getByLabelText(/Company name/)).toBeTruthy();
		expect(model.fields.title.getLabel()).toBe("Title");
	});

	it("[ISSUE-3501-ITEM-24] a FormField rendered after one whose function override changes its argument keeps the model's label", async () => {
		const mutate = (original: ModelFieldDefinitionUnknown) => {
			original.getLabel = () => "Company name";
			return original;
		};
		const sink: Sink = {};
		mountForm(
			makeModel(),
			capture(sink, () => (
				<>
					<FormField name={"title"} overrides={mutate} />
					<FormField name={"title"} />
				</>
			)),
		);
		await loaded(sink);
		expect(screen.getAllByLabelText(/Company name/)).toHaveLength(1);
		expect(screen.getAllByLabelText(/Title/)).toHaveLength(1);
	});
});
