import React, { useState } from "react";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import {
	act,
	fireEvent,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import ccI18n from "../../src/i18n";
import type * as PackageRoot from "../../src";
import FormField from "../../src/backend-components/Form/Field";
import { ModelDataTypeSignatureRenderer } from "../../src/backend-integration";
import {
	SignatureNameContext,
	SignatureOpenContext,
	SignatureOpenContextType,
} from "../../src/backend-integration/Model/Types/Renderers/RendererSignature";
import MockConnector from "../../src/stories/test-utils/MockConnector";
import {
	capture,
	editRequired,
	loaded,
	makeModel,
	mountForm,
	recordData,
	settle,
	setupFormTests,
	Sink,
	trySubmit,
} from "../backend-components/Form/formFixture";

setupFormTests();

// The real canvas wrapper cannot mount in jsdom (its CJS build does not
// interoperate with signature_pad's UMD), and jsdom has no 2d context. The fake
// keeps what the sign dialog uses: the canvas ref, isEmpty() (no ink, so Save
// over an unsigned field stores "") and clear().
vi.mock("react-signature-pad-wrapper", async () => {
	const R = await import("react");
	class FakePad extends R.Component<Record<string, unknown>> {
		canvas = R.createRef<HTMLCanvasElement>();
		isEmpty() {
			return true;
		}
		clear() {}
		render() {
			return R.createElement("canvas", {
				ref: this.canvas,
				...(this.props.canvasProps as object | undefined),
			});
		}
	}
	return { default: FakePad };
});

/**
 * A model with a signature field labelled "Trainee signature", on records that
 * hold no signature yet (null, as a backend sends an unsigned field)
 */
const signatureModel = () =>
	makeModel(
		{},
		new MockConnector(
			recordData().map((record) => ({ ...record, signature: null })),
		),
		{
			signature: {
				type: new ModelDataTypeSignatureRenderer(),
				getLabel: () => "Trainee signature",
				visibility: editRequired,
				customData: null,
			},
		},
	);

const signDialog = () => screen.queryByRole("dialog");

describe("RendererSignature", () => {
	it("[ISSUE-3467-ITEM-17] a signature field's button is named by the field's label, described by its message, and marked required and invalid", async () => {
		const sink: Sink = {};
		mountForm(
			makeModel({}, undefined, {
				signature: {
					type: new ModelDataTypeSignatureRenderer(),
					getLabel: () => "Trainer signature",
					visibility: editRequired,
					customData: null,
					validate: (value: unknown) => (value ? null : "Please sign"),
				},
			}),
			capture(sink, () => <FormField name={"signature"} id={"sig"} />),
			{ id: null },
		);
		await loaded(sink, "");
		const button = document.getElementById("sig")!;
		expect(button).toHaveRole("button");
		// the label's asterisk is hidden from assistive technology
		expect(button).toHaveAccessibleName(
			"Trainer signature Sign here digitally",
		);
		expect(button).toHaveAccessibleDescription("Required");
		expect(button).toHaveAttribute("aria-invalid", "false");

		act(() => sink.ctx!.setFieldValue("note", "x"));
		await settle();
		expect(await trySubmit(sink)).not.toBeNull();
		await settle();
		expect(button).toHaveAccessibleDescription("Required Please sign");
		expect(button).toHaveAttribute("aria-invalid", "true");
	});

	it("[ISSUE-3467-ITEM-26] a read-only, unsigned signature field says it is not signed, as the field's non-editable view does, instead of asking to sign", async () => {
		const sink: Sink = {};
		mountForm(
			makeModel({}, undefined, {
				signature: {
					type: new ModelDataTypeSignatureRenderer(),
					getLabel: () => "Trainer signature",
					visibility: editRequired,
					customData: null,
				},
			}),
			capture(sink, () => <FormField name={"signature"} id={"sig"} />),
			{ id: null, readOnly: true },
		);
		await loaded(sink, "");
		const button = document.getElementById("sig")!;
		expect(button).toHaveAttribute("aria-disabled", "true");
		expect(button).toHaveTextContent(
			ccI18n.t("backend-integration.model.types.renderers.signature.not-set"),
		);
		expect(button).not.toHaveTextContent("Sign here digitally");
		expect(button).toHaveAccessibleName("Trainer signature Not signed");
	});

	it("[ISSUE-3467-ITEM-30] a signature field's label is a label element, not a legend outside a fieldset", async () => {
		const sink: Sink = {};
		mountForm(
			makeModel({}, undefined, {
				signature: {
					type: new ModelDataTypeSignatureRenderer(),
					getLabel: () => "Trainer signature",
					visibility: editRequired,
					customData: null,
				},
			}),
			capture(sink, () => <FormField name={"signature"} id={"sig"} />),
			{ id: null },
		);
		await loaded(sink, "");
		const label = document.getElementById("sig-label")!;
		// MUI's FormLabel with its own element: the field is one control, not a group
		expect(label.tagName).toBe("LABEL");
		expect(label).toHaveClass("MuiFormLabel-root");
		expect(label).toHaveTextContent("Trainer signature");
		// a legend names only the fieldset it opens
		const legends = Array.from(document.querySelectorAll("legend"));
		expect(
			legends.filter((legend) => legend.parentElement?.tagName !== "FIELDSET"),
		).toEqual([]);
		// and the label still names the tile's button
		expect(document.getElementById("sig")).toHaveAccessibleName(
			"Trainer signature Sign here digitally",
		);
	});
});

describe("RendererSignature: opening the field's dialog from code", () => {
	it("[ISSUE-3467-ITEM-37] a signature field under SignatureOpenContext with open true shows its own sign dialog; Save stores into the field and calls onClose", async () => {
		const sink: Sink = {};
		const onClose = vi.fn();
		// as an app opens signing for a participant it just added: open as soon
		// as the field shows, closed for good once the user closes the dialog
		const Page = () => {
			const [open, setOpen] = useState(true);
			const signing: SignatureOpenContextType = {
				open,
				onClose: () => {
					onClose();
					setOpen(false);
				},
			};
			return (
				<SignatureNameContext.Provider value={"Alice Müller"}>
					<SignatureOpenContext.Provider value={signing}>
						<FormField name={"signature"} id={"sig"} />
					</SignatureOpenContext.Provider>
				</SignatureNameContext.Provider>
			);
		};
		mountForm(
			signatureModel(),
			capture(sink, () => <Page />),
		);
		await loaded(sink);
		expect(sink.ctx!.values.signature, "the value before Save").toBeNull();
		const dialog = await waitFor(() => {
			const open = signDialog();
			if (!open) throw new Error("the sign dialog is not open");
			return open;
		});
		// the field's own dialog: its signer name and its field name
		expect(within(dialog).getByRole("heading", { level: 2 })).toHaveTextContent(
			"Sign here (Alice Müller)",
		);
		expect(dialog.querySelector('input[name="signature"]')).not.toBeNull();
		expect(onClose, "onClose while the dialog is open").not.toHaveBeenCalled();

		fireEvent.click(
			within(dialog).getByRole("button", { name: "Save Changes" }),
		);
		await settle();
		// the field's own wiring: Save stores through its change handler (an
		// empty canvas saves ""), and the close is the field's blur
		expect(sink.ctx!.values.signature, "the value Save stored").toBe("");
		expect(sink.ctx!.touched.signature, "touched after Save").toBe(true);
		expect(onClose).toHaveBeenCalledTimes(1);
		expect(signDialog()).toBeNull();
	});

	it("[ISSUE-3467-ITEM-37] with SignatureOpenContext's open set, a click on the field's tile calls onOpen and opens nothing until open turns true", async () => {
		const sink: Sink = {};
		const onOpen = vi.fn();
		const Page = () => {
			const [open, setOpen] = useState(false);
			const signing: SignatureOpenContextType = { open, onOpen };
			return (
				<>
					<button onClick={() => setOpen(true)}>sign now</button>
					<SignatureOpenContext.Provider value={signing}>
						<FormField name={"signature"} id={"sig"} />
					</SignatureOpenContext.Provider>
				</>
			);
		};
		mountForm(
			signatureModel(),
			capture(sink, () => <Page />),
		);
		await loaded(sink);
		fireEvent.click(document.getElementById("sig")!);
		expect(onOpen).toHaveBeenCalledTimes(1);
		expect(signDialog(), "the dialog while open is false").toBeNull();
		fireEvent.click(screen.getByRole("button", { name: "sign now" }));
		expect(signDialog(), "the dialog once open is true").not.toBeNull();
	});

	it("[ISSUE-3467-ITEM-37] a read-only form keeps the field's dialog closed while SignatureOpenContext's open is true", async () => {
		const sink: Sink = {};
		const signing: SignatureOpenContextType = { open: true };
		mountForm(
			signatureModel(),
			capture(sink, () => (
				<SignatureOpenContext.Provider value={signing}>
					<FormField name={"signature"} id={"sig"} />
				</SignatureOpenContext.Provider>
			)),
			{ readOnly: true },
		);
		await loaded(sink);
		expect(document.getElementById("sig")).toHaveAttribute(
			"aria-disabled",
			"true",
		);
		expect(signDialog()).toBeNull();
	});

	it("[ISSUE-3467-ITEM-37] without SignatureOpenContext, the field keeps the open state itself: its tile opens the dialog and Escape closes it", async () => {
		const sink: Sink = {};
		mountForm(
			signatureModel(),
			capture(sink, () => <FormField name={"signature"} id={"sig"} />),
		);
		await loaded(sink);
		expect(signDialog()).toBeNull();
		fireEvent.click(document.getElementById("sig")!);
		const dialog = signDialog();
		expect(dialog, "the dialog after a tile click").not.toBeNull();
		fireEvent.keyDown(dialog!, { key: "Escape" });
		expect(signDialog()).toBeNull();
	});

	it("[ISSUE-3467-ITEM-37] exports SignatureOpenContext and SignatureOpenContextType from the package root", () => {
		// checked by tsc (tsconfig-test.json), not at runtime
		expectTypeOf<typeof PackageRoot.SignatureOpenContext>().toEqualTypeOf<
			React.Context<SignatureOpenContextType>
		>();
		expectTypeOf<PackageRoot.SignatureOpenContextType>().toEqualTypeOf<SignatureOpenContextType>();
	});
});
