import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import React from "react";
import {
	act,
	cleanup,
	createEvent,
	fireEvent,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import { Framework } from "../../../src/framework";
import CrudMultiImage, {
	BackendMultiImageImage,
	CrudMultiImageProps,
} from "../../../src/backend-components/FileUpload/CrudMultiImage";
import type { MultiImageImage } from "../../../src/standalone/FileUpload/MultiImage/MultiImage";
import type { ErrorComponentProps } from "../../../src/backend-components/Form";
import DefaultErrorComponent from "../../../src/backend-components/Form/DefaultErrorComponent";
import type PartialApplyError from "../../../src/backend-components/Form/PartialApplyError";
import MockConnector from "../../../src/stories/test-utils/MockConnector";
import Connector from "../../../src/backend-integration/Connector/Connector";
import LazyConnector from "../../../src/backend-integration/Connector/LazyConnector";
import type ApiConnector from "../../../src/backend-integration/Connector/ApiConnector";
import { CcErrorNames } from "../../../src/framework/ErrorReporting";
import ccI18n from "../../../src/i18n";

// jsdom has no canvas, so the image pipeline itself is replaced (as in
// test/standalone/MultiImage.test.tsx): a picked file is used as it is
const processImageMock = vi.hoisted(() => vi.fn());
vi.mock("../../../src/utils/processImage", () => ({
	default: processImageMock,
}));

beforeAll(() => {
	// jsdom does not implement matchMedia, which the Framework's ThemeProvider needs
	if (!window.matchMedia) {
		window.matchMedia = (query: string) => ({
			matches: false,
			media: query,
			onchange: null,
			addListener: () => {},
			removeListener: () => {},
			addEventListener: () => {},
			removeEventListener: () => {},
			dispatchEvent: () => false,
		});
	}
	// jsdom has no layout, so it ships no Element.scrollTo, which ImageBox calls on mount
	(Element.prototype as unknown as { scrollTo: unknown }).scrollTo ??= () =>
		undefined;
});

afterEach(() => {
	cleanup();
	processImageMock.mockReset();
	serialize.mockClear();
});

const t = (key: string) => ccI18n.t(key);
const png = (name: string) => new File([name], name, { type: "image/png" });
// ImageDialogEntry reads a dropped list with files.item(0)
const fileList = (files: File[]) =>
	Object.assign([...files], {
		item: (i: number) => files[i] ?? null,
	}) as unknown as FileList;
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const settle = () =>
	act(async () => {
		await tick();
		await tick();
	});

/** A promise the test resolves when it wants to */
const gate = () => {
	let release!: () => void;
	const promise = new Promise<void>((resolve) => {
		release = resolve;
	});
	return { promise, release };
};

/** serialize as an app writes it: async, the picked Blob or the stored URL */
const serialize = vi.fn(async (data: MultiImageImage, id: string | null) => {
	await Promise.resolve();
	return {
		...data,
		image: data.image instanceof Blob ? data.image : undefined,
		image_url: data.image instanceof Blob ? undefined : data.image,
		id: id ?? undefined,
	};
});
const deserialize = (
	data: Record<string, unknown>,
): BackendMultiImageImage => ({
	id: data.id as string,
	name: data.name as string,
	image: (data.image_url ?? data.image) as string,
});

/**
 * An image backend that records what it was asked to do, refuses what it is told to, and
 * holds requests behind gates
 * @remarks A created image gets the URL `<name>.url`, an updated one `<name>.upd`, so
 *          the dialog shows which response an entry came from. MockConnector only stores
 *          the records.
 */
class Backend extends Connector {
	/** The payload of every create that went through */
	public creates: Record<string, unknown>[] = [];
	/** The payload of every update */
	public updates: Record<string, unknown>[] = [];
	/** The ids of every delete attempt, refused or not */
	public deleteCalls: string[] = [];
	public indexParams: unknown[] = [];
	public rejectCreates = new Set<string>();
	public rejectDeletes = new Set<string>();
	/** the ids whose update is refused */
	public rejectUpdates = new Set<string>();
	public indexGate: Promise<void> | null = null;
	public indexError: Error | null = null;
	/** one gate per create call, in order; a call without one goes through at once */
	public createGates: Promise<void>[] = [];
	public deleteGate: Promise<void> | null = null;
	private readonly store: MockConnector;

	constructor(data: Record<string, unknown>[]) {
		super();
		this.store = new MockConnector(data);
	}

	async index(params?: Parameters<MockConnector["index"]>[0]) {
		this.indexParams.push(params);
		if (this.indexGate) await this.indexGate;
		if (this.indexError) throw this.indexError;
		return this.store.index(params);
	}

	read(id: string) {
		return this.store.read(id);
	}

	async create(data: Record<string, unknown>) {
		const createGate = this.createGates.shift();
		if (createGate) await createGate;
		const name = data.name as string;
		if (this.rejectCreates.has(name))
			throw new Error(`upload of ${name} refused`);
		this.creates.push(data);
		return this.store.create({
			...data,
			image: undefined,
			image_url: `${name}.url`,
		});
	}

	async update(data: Record<string, unknown>) {
		await Promise.resolve();
		const id = data.id as string;
		if (this.rejectUpdates.has(id)) throw new Error(`update of ${id} refused`);
		this.updates.push(data);
		return this.store.update({
			...data,
			image: undefined,
			image_url: `${data.name as string}.upd`,
		});
	}

	async delete(id: string) {
		this.deleteCalls.push(id);
		if (this.deleteGate) await this.deleteGate;
		if (this.rejectDeletes.has(id)) throw new Error(`delete of ${id} refused`);
		this.store.delete(id);
	}
}

/** The names of the images the backend holds, in the order it lists them */
const onServer = async (connector: Connector) =>
	(await connector.index({ rows: Number.MAX_SAFE_INTEGER }))[0].map(
		(record) => record.name as string,
	);

const OWN = [
	{ id: "1", name: "a", image_url: "a.png" },
	{ id: "2", name: "b", image_url: "b.png" },
];

/**
 * What the control could not write, where a test can read it
 * @remarks An alert, as an inline error component should be. DefaultErrorComponent
 *          pushes a dialog and renders nothing.
 */
const ErrorSink = (props: ErrorComponentProps) => (
	<div id={props.id} role={"alert"} data-testid={"error"}>
		{props.error.message}
	</div>
);

type ControlProps = Partial<CrudMultiImageProps> &
	Pick<CrudMultiImageProps, "connector">;

const renderMI = (props: ControlProps) => {
	const element = (extra?: Partial<CrudMultiImageProps>) => (
		<Framework>
			<CrudMultiImage
				label={"Images"}
				uploadImage={"upload.png"}
				captureImage={"capture.png"}
				errorComponent={ErrorSink}
				serialize={serialize}
				deserialize={deserialize}
				primary={null}
				{...props}
				{...extra}
			/>
		</Framework>
	);
	const utils = render(element());
	return {
		...utils,
		/** Renders the same control again with these props changed */
		update: (extra: Partial<CrudMultiImageProps>) =>
			utils.rerender(element(extra)),
	};
};

/**
 * Holds the primary like an owner that stores it with the parent record: what
 * onPrimaryChange reports is stored and passed back (as it is, "" included)
 */
interface PrimaryLog {
	/** every id onPrimaryChange reported, in order */
	reported: (string | null)[];
	/** the primary the owner holds now */
	current: string | null;
}
const Owner = (
	props: Omit<ControlProps, "primary" | "onPrimaryChange"> & {
		initialPrimary: string | null;
		log: PrimaryLog;
	},
) => {
	const { initialPrimary, log, ...rest } = props;
	const [primary, setPrimary] = React.useState(initialPrimary);
	log.current = primary;
	const onPrimaryChange = React.useCallback(
		(_name: string | undefined, id: string | null) => {
			log.reported.push(id);
			setPrimary(id);
		},
		[log],
	);
	return (
		<CrudMultiImage
			label={"Images"}
			uploadImage={"upload.png"}
			captureImage={"capture.png"}
			errorComponent={ErrorSink}
			serialize={serialize}
			deserialize={deserialize}
			primary={primary}
			onPrimaryChange={onPrimaryChange}
			{...rest}
		/>
	);
};
const renderOwner = (
	props: Omit<ControlProps, "primary" | "onPrimaryChange"> & {
		initialPrimary: string | null;
	},
) => {
	const log: PrimaryLog = { reported: [], current: null };
	return {
		...render(
			<Framework>
				<Owner log={log} {...props} />
			</Framework>,
		),
		log,
	};
};

/** What CrudMultiImage throws when a render passes another connector than its first */
const CONNECTOR_CHANGED =
	"[Components-Care] CrudMultiImage: its connector changed. A CrudMultiImage lists and writes one connector for as long as it is mounted: to show another collection, remount it with a key per collection (e.g. key={recordId}); otherwise pass the same connector on every render (e.g. from useMemo).";

/** Loaded: the field (with its file input) replaced the Loader */
const ready = (container: HTMLElement) =>
	waitFor(() =>
		expect(container.querySelector('input[type="file"]')).not.toBe(null),
	);
// found by its text, so it keeps working once the link becomes a button (ISSUE-3491-ITEM-28)
const openEdit = () => {
	fireEvent.click(
		screen.getByText(t("standalone.file-upload.multi-image.edit")),
	);
	return screen.getByRole("dialog");
};
const entries = (dialog: HTMLElement) =>
	Array.from(
		dialog.querySelectorAll<HTMLElement>('[class*="CcImageDialogEntry-root"]'),
	);
/** The image of each dialog entry, in order */
const srcs = (dialog: HTMLElement) =>
	entries(dialog).map((entry) =>
		entry.querySelector("img")!.getAttribute("src"),
	);
const pick = (container: HTMLElement, files: File[]) =>
	act(async () => {
		fireEvent.change(
			container.querySelector<HTMLInputElement>('input[type="file"]')!,
			{ target: { files } },
		);
		await tick();
		await tick();
	});
/** Drops files on a dialog entry, which replaces its image */
const dropOn = (entry: HTMLElement, files: File[]) =>
	act(async () => {
		const target = entry
			.querySelector("img")!
			.closest<HTMLElement>('[class*="CcImageBox-root"]')!;
		fireEvent(
			target,
			createEvent.drop(target, { dataTransfer: { files: fileList(files) } }),
		);
		await tick();
		await tick();
	});
/** Drops files on the page preview, which adds them and makes the first one primary */
const dropOnPage = (container: HTMLElement, files: File[]) =>
	act(async () => {
		const target = container.querySelector<HTMLElement>(
			'[class*="CcMultiImage-root"] [class*="CcImageBox-root"]',
		)!;
		fireEvent(
			target,
			createEvent.drop(target, { dataTransfer: { files: fileList(files) } }),
		);
		await tick();
		await tick();
	});
// Remove is named after its image too, so it is found by its label
const removeEntry = (dialog: HTMLElement, index: number) =>
	act(async () => {
		fireEvent.click(
			within(entries(dialog)[index]).getByLabelText(
				t("standalone.file-upload.multi-image.remove"),
			),
		);
		await tick();
		await tick();
	});
// the star and text inside the make-primary button; a click on them reaches the button
const makePrimary = (dialog: HTMLElement, index: number) =>
	act(async () => {
		fireEvent.click(
			entries(dialog)[index].querySelector<HTMLElement>(
				'[class*="CcImageDialogEntry-makePrimary"]',
			)!,
		);
		await tick();
	});
const usePassThroughImages = () =>
	processImageMock.mockImplementation((file: File) => Promise.resolve(file));

describe("CrudMultiImage", () => {
	it("lists every image of the connector in one request, after a Loader", async () => {
		const backend = new Backend(OWN);
		const onChange = vi.fn();
		const { container } = renderMI({
			connector: backend,
			name: "pics",
			onChange,
		});
		expect(screen.getByRole("progressbar")).toBeInTheDocument();

		await ready(container);

		expect(backend.indexParams).toEqual([
			{ page: 1, rows: Number.MAX_SAFE_INTEGER },
		]);
		expect(srcs(openEdit())).toEqual(["a.png", "b.png"]);
		const [name, images] = onChange.mock.calls.at(-1)! as [
			string,
			BackendMultiImageImage[],
		];
		expect(name).toBe("pics");
		expect(images.map((img) => img.id)).toEqual(["1", "2"]);
	});

	it("is a group named by its label, with an Edit control", async () => {
		const { container } = renderMI({ connector: new Backend(OWN) });
		await ready(container);

		const group = screen.getByRole("group", { name: "Images" });
		// by its text: the link becomes a button with the fix of ISSUE-3491-ITEM-28
		expect(
			within(group).getByText(t("standalone.file-upload.multi-image.edit")),
		).toBeInTheDocument();
	});

	it("creates a picked image once, with its position and no primary flag", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const { container } = renderMI({ connector: backend });
		await ready(container);

		await pick(container, [png("c.png")]);

		await waitFor(() => expect(backend.creates).toHaveLength(1));
		expect(backend.creates[0]).toMatchObject({
			name: "c.png",
			index: 2,
			primary: false,
		});
		expect(backend.creates[0].image).toBeInstanceOf(File);
		expect(backend.updates).toEqual([]);
		expect(backend.deleteCalls).toEqual([]);
		await waitFor(() =>
			expect(srcs(openEdit())).toEqual(["a.png", "b.png", "c.png.url"]),
		);
	});

	it("deletes only the removed image", async () => {
		const backend = new Backend(OWN);
		const { container } = renderMI({ connector: backend });
		await ready(container);
		const dialog = openEdit();

		await removeEntry(dialog, 0);

		await waitFor(() => expect(backend.deleteCalls).toEqual(["1"]));
		expect(backend.creates).toEqual([]);
		expect(backend.updates).toEqual([]);
		await waitFor(() => expect(srcs(dialog)).toEqual(["b.png"]));
		expect(await onServer(backend)).toEqual(["b"]);
	});

	it("updates a replaced image in place", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const { container } = renderMI({ connector: backend });
		await ready(container);
		const dialog = openEdit();

		await dropOn(entries(dialog)[1], [png("new.png")]);

		await waitFor(() => expect(backend.updates).toHaveLength(1));
		expect(backend.updates[0].id).toBe("2");
		expect((backend.updates[0].image as File).name).toBe("new.png");
		expect(backend.creates).toEqual([]);
		expect(backend.deleteCalls).toEqual([]);
		// the entry shows the update's response, in place; its name is ISSUE-3491-ITEM-16's to settle
		await waitFor(() => expect(srcs(dialog)[1]).toMatch(/\.upd$/));
		expect(srcs(dialog)).toHaveLength(2);
		expect(srcs(dialog)[0]).toBe("a.png");
	});

	it("lists read-only additional images first and never writes them", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const extras = [{ id: "x1", name: "x1", image: "x1.png", readOnly: true }];
		const { container } = renderMI({
			connector: backend,
			additionalImages: extras,
		});
		await ready(container);

		await pick(container, [png("c.png")]);

		await waitFor(() => expect(backend.creates).toHaveLength(1));
		expect(backend.creates.map((data) => data.name)).toEqual(["c.png"]);
		expect(backend.updates).toEqual([]);
		expect(backend.deleteCalls).toEqual([]);
		await waitFor(() =>
			expect(srcs(openEdit())).toEqual([
				"x1.png",
				"a.png",
				"b.png",
				"c.png.url",
			]),
		);
	});

	it("queues a pick on a LazyConnector until the queue is worked", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const lazy = new LazyConnector(backend as unknown as ApiConnector, false);
		const { container } = renderMI({ connector: lazy });
		await ready(container);

		await pick(container, [png("c.png")]);
		await waitFor(() => expect(lazy.isQueueEmpty()).toBe(false));
		expect(backend.creates).toEqual([]);

		await act(async () => {
			await lazy.workQueue();
		});

		expect(backend.creates.map((data) => data.name)).toEqual(["c.png"]);
		expect(await onServer(backend)).toEqual(["a", "b", "c.png"]);
	});

	it("[ISSUE-3505-ITEM-6] an image replaced twice on a LazyConnector is updated with the second image once the queue is worked", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const lazy = new LazyConnector(backend as unknown as ApiConnector, false);
		const { container } = renderMI({ connector: lazy });
		await ready(container);
		const dialog = openEdit();

		await dropOn(entries(dialog)[1], [png("first.png")]);
		await waitFor(() => expect(lazy.isQueueEmpty()).toBe(false));
		await dropOn(entries(dialog)[1], [png("second.png")]);
		await waitFor(() => expect(serialize).toHaveBeenCalledTimes(2));
		await settle();
		expect(backend.updates).toEqual([]);

		await act(async () => {
			await lazy.workQueue();
		});

		expect(
			backend.updates.map((data) => [data.id, (data.image as File).name]),
		).toEqual([["2", "second.png"]]);
	});

	it("[ISSUE-3511-ITEM-27] names each image the backend refuses when a LazyConnector's queue is worked, a replaced one as the image it was to replace", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		backend.rejectCreates.add("bad.png");
		backend.rejectUpdates.add("2");
		const lazy = new LazyConnector(backend as unknown as ApiConnector, false);
		const { container } = renderMI({ connector: lazy });
		await ready(container);
		await pick(container, [png("good.png")]);
		await pick(container, [png("bad.png")]);
		const dialog = openEdit();
		await dropOn(entries(dialog)[1], [png("new.png")]);
		await waitFor(() => expect(serialize).toHaveBeenCalledTimes(3));
		await settle();

		let error: unknown = null;
		await act(async () => {
			error = await lazy.workQueue().catch((e: unknown) => e);
		});

		expect(backend.creates.map((data) => data.name)).toEqual(["good.png"]);
		expect((error as Error).message).toBe(
			"Could not upload bad.png: upload of bad.png refused. Could not replace b: update of 2 refused.",
		);
		expect(
			(error as PartialApplyError<BackendMultiImageImage>).failures.map(
				(failure) => [failure.action, failure.entry.name],
			),
		).toEqual([
			["create", "bad.png"],
			["update", "b"],
		]);
	});

	it("reports a refused upload through errorComponent", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		backend.rejectCreates.add("bad.png");
		const { container } = renderMI({ connector: backend });
		await ready(container);

		await pick(container, [png("bad.png")]);

		await waitFor(() =>
			expect(screen.getByTestId("error").textContent).toBe(
				"Could not upload bad.png: upload of bad.png refused.",
			),
		);
		expect(await onServer(backend)).toEqual(["a", "b"]);
	});

	it("keeps the primary when another image is added", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const { container, log } = renderOwner({
			connector: backend,
			initialPrimary: "2",
		});
		await ready(container);

		await pick(container, [png("c.png")]);
		await waitFor(() => expect(backend.creates).toHaveLength(1));
		await settle();

		expect(backend.creates[0].primary).toBe(false);
		expect(log.current).toBe("2");
		expect(log.reported.filter((id) => id !== "2")).toEqual([]);
	});
});

describe("CrudMultiImage: bugs", () => {
	it("[TOOLING-CRUD-UPLOAD-CONNECTOR-THROW] another connector after the first throws while the control renders, naming the control and a key, and is neither loaded nor written", async () => {
		const first = new Backend(OWN);
		const second = new Backend([
			{ id: "1", name: "other", image_url: "other.png" },
		]);
		const { container, update } = renderMI({ connector: first });
		await ready(container);

		expect(() => update({ connector: second })).toThrow(CONNECTOR_CHANGED);
		await settle();

		expect(second.indexParams).toEqual([]);
		expect(second.creates).toEqual([]);
		expect(second.updates).toEqual([]);
		expect(second.deleteCalls).toEqual([]);
	});

	it("[TOOLING-CRUD-UPLOAD-CONNECTOR-THROW] null after a connector throws nothing, and the control keeps listing and writing that connector", async () => {
		const backend = new Backend(OWN);
		const { container, update } = renderMI({ connector: backend });
		await ready(container);

		update({ connector: null });
		await settle();
		const dialog = openEdit();
		expect(srcs(dialog)).toEqual(["a.png", "b.png"]);
		await removeEntry(dialog, 0);

		await waitFor(() => expect(backend.deleteCalls).toEqual(["1"]));
		expect(backend.indexParams).toHaveLength(1);
	});

	it("[TOOLING-CRUD-UPLOAD-CONNECTOR-THROW] the same connector passed again neither throws nor loads again", async () => {
		const backend = new Backend(OWN);
		const { container, update } = renderMI({ connector: backend });
		await ready(container);

		update({ connector: backend, label: "Photos" });
		await settle();

		expect(srcs(openEdit())).toEqual(["a.png", "b.png"]);
		expect(backend.indexParams).toHaveLength(1);
	});

	it("[TOOLING-CRUD-UPLOAD-CONNECTOR-THROW] null, then a connector, then that connector again lists its images without throwing", async () => {
		const backend = new Backend(OWN);
		const { container, update } = renderMI({ connector: null });

		update({ connector: backend });
		await ready(container);
		update({ connector: backend, label: "Photos" });
		await settle();

		expect(srcs(openEdit())).toEqual(["a.png", "b.png"]);
		expect(backend.indexParams).toHaveLength(1);
	});

	it("[TOOLING-CRUD-UPLOAD-CONNECTOR-THROW] a key per record lists another record's images, and writes go to its connector", async () => {
		const first = new Backend(OWN);
		const second = new Backend([
			{ id: "1", name: "other", image_url: "other.png" },
		]);
		let showSecond!: () => void;
		const RecordOwner = () => {
			const [record, setRecord] = React.useState({ id: "A", connector: first });
			showSecond = () => setRecord({ id: "B", connector: second });
			return (
				<CrudMultiImage
					key={record.id}
					label={"Images"}
					uploadImage={"upload.png"}
					captureImage={"capture.png"}
					errorComponent={ErrorSink}
					serialize={serialize}
					deserialize={deserialize}
					primary={null}
					connector={record.connector}
				/>
			);
		};
		const { container } = render(
			<Framework>
				<RecordOwner />
			</Framework>,
		);
		await ready(container);

		act(() => showSecond());
		await waitFor(() => expect(second.indexParams).toHaveLength(1));
		await ready(container);
		const dialog = openEdit();
		expect(srcs(dialog)).toEqual(["other.png"]);
		await removeEntry(dialog, 0);

		await waitFor(() => expect(second.deleteCalls).toEqual(["1"]));
		expect(first.deleteCalls).toEqual([]);
	});

	it("[ISSUE-3511-ITEM-10] onChange never reports an empty list for a field that has images", async () => {
		const onChange = vi.fn();
		const { container } = renderMI({ connector: new Backend(OWN), onChange });
		await ready(container);
		await waitFor(() => expect(onChange).toHaveBeenCalled());

		expect(
			onChange.mock.calls.map(([, images]) => (images as unknown[]).length),
		).not.toContain(0);
	});

	it("[ISSUE-3511-ITEM-10] onChange is not called again when only the handler changes", async () => {
		const calls: number[] = [];
		let rerenderOwner!: () => void;
		const InlineOwner = () => {
			const [, setCount] = React.useState(0);
			rerenderOwner = () => setCount((count) => count + 1);
			return (
				<CrudMultiImage
					label={"Images"}
					uploadImage={"upload.png"}
					captureImage={"capture.png"}
					errorComponent={ErrorSink}
					serialize={serialize}
					deserialize={deserialize}
					primary={"1"}
					connector={backend}
					// inline, so a new function on every render
					onChange={(_name, images) => calls.push(images.length)}
				/>
			);
		};
		const backend = new Backend(OWN);
		const { container } = render(
			<Framework>
				<InlineOwner />
			</Framework>,
		);
		await ready(container);
		await waitFor(() => expect(calls).toContain(2));
		const before = calls.length;

		act(() => rerenderOwner());
		act(() => rerenderOwner());

		expect(calls).toHaveLength(before);
	});

	it("[ISSUE-3511-ITEM-11] an error is cleared by a later change that goes through", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		backend.rejectCreates.add("bad.png");
		const { container } = renderMI({ connector: backend });
		await ready(container);
		await pick(container, [png("bad.png")]);
		await waitFor(() =>
			expect(screen.getByTestId("error")).toBeInTheDocument(),
		);

		await pick(container, [png("ok.png")]);
		await waitFor(() => expect(backend.creates).toHaveLength(1));
		await settle();

		expect(screen.queryByTestId("error")).toBe(null);
	});

	it("[ISSUE-3511-ITEM-12] a primary among the additional images stays primary when an own image is added", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const extras = [
			{ id: "x1", name: "x1", image: "x1.png", readOnly: true },
			{ id: "x2", name: "x2", image: "x2.png", readOnly: true },
		];
		const { container, log } = renderOwner({
			connector: backend,
			additionalImages: extras,
			initialPrimary: "x2",
		});
		await ready(container);

		await pick(container, [png("c.png")]);
		await waitFor(() => expect(backend.creates).toHaveLength(1));
		await settle();

		expect(log.current).toBe("x2");
	});

	it("[ISSUE-3511-ITEM-12] a primary chosen while an upload runs is not reverted when it lands", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const uploading = gate();
		backend.createGates.push(uploading.promise);
		const { container, log } = renderOwner({
			connector: backend,
			initialPrimary: "2",
		});
		await ready(container);
		await pick(container, [png("c.png")]);

		await makePrimary(openEdit(), 0);
		expect(log.current).toBe("1");
		await act(async () => {
			uploading.release();
			await tick();
		});
		await waitFor(() => expect(backend.creates).toHaveLength(1));
		await settle();

		expect(log.current).toBe("1");
	});

	it("[ISSUE-3511-ITEM-12] no primary is reported as null, never as an empty id", async () => {
		usePassThroughImages();
		const backend = new Backend([]);
		const { container, log } = renderOwner({
			connector: backend,
			initialPrimary: null,
		});
		await ready(container);

		await pick(container, [png("c.png")]);
		await waitFor(() => expect(backend.creates).toHaveLength(1));
		await settle();

		expect(log.reported).not.toContain("");
	});

	it("[ISSUE-3511-ITEM-12] a primary that is no longer listed (an image deleted elsewhere) is left alone by a change", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const { container, log } = renderOwner({
			connector: backend,
			additionalImages: [
				{ id: "x1", name: "x1", image: "x1.png", readOnly: true },
			],
			initialPrimary: "x9",
		});
		await ready(container);
		await settle();
		// what MultiImage itself makes of the unknown id is ISSUE-3491-ITEM-6
		const before = log.reported.length;

		await pick(container, [png("c.png")]);
		await waitFor(() => expect(backend.creates).toHaveLength(1));
		await settle();

		expect(log.reported.slice(before)).toEqual([]);
	});

	it("[ISSUE-3511-ITEM-12] removing the primary image reports no primary, as null", async () => {
		const backend = new Backend(OWN);
		const { container, log } = renderOwner({
			connector: backend,
			initialPrimary: "2",
		});
		await ready(container);
		await settle();
		const before = log.reported.length;

		await removeEntry(openEdit(), 1);
		await waitFor(() => expect(backend.deleteCalls).toEqual(["2"]));
		await settle();

		// which image is shown as primary then is ISSUE-3491-ITEM-40
		expect(log.reported[before]).toBe(null);
	});

	it("[ISSUE-3491-ITEM-6] images loaded without a primary make the first one primary once they are loaded, which repairs a reference to a deleted image", async () => {
		const backend = new Backend(OWN);
		const loading = gate();
		backend.indexGate = loading.promise;
		const { container, log } = renderOwner({
			connector: backend,
			initialPrimary: null,
		});
		await settle();
		expect(log.reported).toEqual([]);

		await act(async () => {
			loading.release();
			await tick();
		});
		await ready(container);
		await settle();

		expect(log.reported).toEqual(["1"]);
	});

	it("[ISSUE-3491-ITEM-6] the first image added to an empty field becomes primary under the id it was created with", async () => {
		usePassThroughImages();
		const backend = new Backend([]);
		const { container, log } = renderOwner({
			connector: backend,
			initialPrimary: null,
		});
		await ready(container);

		await pick(container, [png("c.png")]);
		await waitFor(() => expect(backend.creates).toHaveLength(1));
		await settle();

		expect(log.reported).toEqual(["1"]);
	});

	it("[ISSUE-3491-ITEM-6] an image dropped on the page preview stays primary, under the id it was created with", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const { container, log } = renderOwner({
			connector: backend,
			initialPrimary: "2",
		});
		await ready(container);

		await dropOnPage(container, [png("c.png")]);
		await waitFor(() => expect(backend.creates).toHaveLength(1));
		await settle();

		expect(log.reported).toEqual([
			expect.stringMatching(/^MultiImage-New-/),
			"3",
		]);
		expect(log.current).toBe("3");
	});

	it("[ISSUE-3491-ITEM-6] an image dropped on the page preview stays primary while its upload runs, and then under the id it was created with", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const uploading = gate();
		backend.createGates.push(uploading.promise);
		const { container, log } = renderOwner({
			connector: backend,
			initialPrimary: "2",
		});
		await ready(container);

		await dropOnPage(container, [png("c.png")]);
		await settle();
		const droppedId = log.current!;
		expect(droppedId).toMatch(/^MultiImage-New-/);

		await act(async () => {
			uploading.release();
			await tick();
		});
		await waitFor(() => expect(backend.creates).toHaveLength(1));
		await settle();

		expect(log.reported).toEqual([droppedId, "3"]);
	});

	it("[ISSUE-3491-ITEM-6] an image dropped on the page preview of a LazyConnector field is primary under its queued id, which the queue maps to the stored one", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const lazy = new LazyConnector(backend as unknown as ApiConnector, false);
		const { container, log } = renderOwner({
			connector: lazy,
			initialPrimary: "2",
		});
		await ready(container);

		await dropOnPage(container, [png("c.png")]);
		await waitFor(() => expect(lazy.isQueueEmpty()).toBe(false));
		await settle();
		const queuedId = log.current!;
		expect(log.reported).toEqual([
			expect.stringMatching(/^MultiImage-New-/),
			expect.stringMatching(/^fake-id-/),
		]);

		await act(async () => {
			await lazy.workQueue();
		});

		expect(lazy.mapId(queuedId)).toBe("3");
	});

	it("[ISSUE-3491-ITEM-6] an image dropped on the page preview whose upload is refused is reported as null, which the first image then replaces", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		backend.rejectCreates.add("c.png");
		const { container, log } = renderOwner({
			connector: backend,
			initialPrimary: "2",
		});
		await ready(container);

		await dropOnPage(container, [png("c.png")]);
		await waitFor(() =>
			expect(screen.getByTestId("error")).toBeInTheDocument(),
		);
		await settle();

		expect(log.reported).toEqual([
			expect.stringMatching(/^MultiImage-New-/),
			null,
			"1",
		]);
		expect(log.current).toBe("1");
	});

	it("[ISSUE-3511-ITEM-13] two removals in a row both leave the list", async () => {
		const backend = new Backend([
			...OWN,
			{ id: "3", name: "c", image_url: "c.png" },
		]);
		const deleting = gate();
		backend.deleteGate = deleting.promise;
		const { container } = renderMI({ connector: backend });
		await ready(container);
		const dialog = openEdit();

		await removeEntry(dialog, 0);
		// the first removal is still being written, so a is still listed first
		await removeEntry(dialog, 1);
		await act(async () => {
			deleting.release();
			await tick();
		});
		await settle();

		expect(await onServer(backend)).toEqual(["c"]);
		expect(srcs(dialog)).toEqual(["c.png"]);
	});

	it("[ISSUE-3511-ITEM-13] two picks in a row are both listed", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const uploading = gate();
		backend.createGates.push(uploading.promise);
		const { container } = renderMI({ connector: backend });
		await ready(container);

		await pick(container, [png("c.png")]);
		await pick(container, [png("d.png")]);
		await act(async () => {
			uploading.release();
			await tick();
		});
		await waitFor(() => expect(backend.creates).toHaveLength(2));
		await settle();

		expect(srcs(openEdit())).toEqual([
			"a.png",
			"b.png",
			"c.png.url",
			"d.png.url",
		]);
	});

	it("[ISSUE-3511-ITEM-14] the uploads of a selection that went through are listed when another is refused", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		backend.rejectCreates.add("bad.png");
		const { container } = renderMI({ connector: backend });
		await ready(container);

		await pick(container, [png("good.png"), png("bad.png")]);
		await waitFor(() =>
			expect(screen.getByTestId("error")).toBeInTheDocument(),
		);
		await settle();

		expect(await onServer(backend)).toEqual(["a", "b", "good.png"]);
		expect(srcs(openEdit())).toEqual(["a.png", "b.png", "good.png.url"]);
	});

	it("[ISSUE-3511-ITEM-15] a removal does not serialize the images it leaves untouched", async () => {
		const backend = new Backend(OWN);
		const { container } = renderMI({ connector: backend });
		await ready(container);
		const dialog = openEdit();

		await removeEntry(dialog, 0);
		await waitFor(() => expect(backend.deleteCalls).toEqual(["1"]));
		await settle();

		expect(serialize).not.toHaveBeenCalled();
	});

	it("[ISSUE-3511-ITEM-13] replacing an image an earlier change removed writes nothing", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const deleting = gate();
		backend.deleteGate = deleting.promise;
		const { container } = renderMI({ connector: backend });
		await ready(container);
		const dialog = openEdit();

		await removeEntry(dialog, 0);
		// the removal is still being written, so a is still listed and takes a drop
		await dropOn(entries(dialog)[0], [png("new.png")]);
		await act(async () => {
			deleting.release();
			await tick();
		});
		await settle();

		expect(backend.updates).toEqual([]);
		expect(backend.creates).toEqual([]);
		expect(await onServer(backend)).toEqual(["b"]);
		expect(srcs(dialog)).toEqual(["b.png"]);
	});

	it("[ISSUE-3511-ITEM-14] a refused removal keeps the image listed", async () => {
		const backend = new Backend(OWN);
		backend.rejectDeletes.add("1");
		const { container } = renderMI({ connector: backend });
		await ready(container);
		const dialog = openEdit();

		await removeEntry(dialog, 0);
		await waitFor(() => expect(backend.deleteCalls).toEqual(["1"]));
		await settle();

		expect(screen.getByTestId("error")).toHaveTextContent(
			"delete of 1 refused",
		);
		expect(srcs(dialog)).toEqual(["a.png", "b.png"]);
	});

	it("[ISSUE-3511-ITEM-16] replacing an additional image that is not marked read-only creates no copy here", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const extras = [{ id: "x1", name: "x1", image: "x1.png" }];
		const { container } = renderMI({
			connector: backend,
			additionalImages: extras,
		});
		await ready(container);
		const dialog = openEdit();

		await dropOn(entries(dialog)[0], [png("new.png")]);
		await settle();

		expect(backend.creates).toEqual([]);
		expect(await onServer(backend)).toEqual(["a", "b"]);
	});

	it("[ISSUE-3511-ITEM-16] an additional image that is not marked read-only offers no Remove", async () => {
		const { container } = renderMI({
			connector: new Backend(OWN),
			additionalImages: [{ id: "x1", name: "x1", image: "x1.png" }],
		});
		await ready(container);
		const dialog = openEdit();
		const remove = t("standalone.file-upload.multi-image.remove");

		// the additional images come first
		expect(within(entries(dialog)[0]).queryByLabelText(remove)).toBe(null);
		expect(within(entries(dialog)[1]).queryByLabelText(remove)).not.toBe(null);
	});
	it("[ISSUE-3505-ITEM-33] a refused removal reported by a PartialDeleteError that is not this copy's class names its cause", async () => {
		// a connector built against another copy of the library, whose backend names
		// the ids it refused: its PartialDeleteError has the name and fields of this
		// copy's, but another class
		class ForeignPartialDeleteBackend extends Backend {
			async deleteMultiple(ids: string[]) {
				const failedIds: string[] = [];
				let cause: unknown;
				for (const id of ids) {
					try {
						await this.delete(id);
					} catch (e) {
						failedIds.push(id);
						cause ??= e;
					}
				}
				if (failedIds.length === 0) return;
				throw Object.assign(
					new Error(`${failedIds.length} of ${ids.length} deletes refused`, {
						cause,
					}),
					{ name: CcErrorNames.PartialDeleteError, failedIds },
				);
			}
		}
		const backend = new ForeignPartialDeleteBackend(OWN);
		backend.rejectDeletes.add("1");
		const { container } = renderMI({ connector: backend });
		await ready(container);
		const dialog = openEdit();

		await removeEntry(dialog, 0);
		await waitFor(() => expect(backend.deleteCalls).toEqual(["1"]));
		await settle();

		expect(screen.getByTestId("error")).toHaveTextContent(
			"Could not remove a: delete of 1 refused.",
		);
		expect(srcs(dialog)).toEqual(["a.png", "b.png"]);
	});
});

describe("CrudMultiImage: accessibility bugs", () => {
	it("[ISSUE-3511-ITEM-17] keeps the field's label and marks it busy while it loads", async () => {
		const backend = new Backend(OWN);
		backend.indexGate = new Promise(() => undefined);
		renderMI({ connector: backend });
		await act(tick);

		const group = screen.queryByRole("group", { name: "Images" });
		expect(group).not.toBe(null);
		expect(group).toHaveAttribute("aria-busy", "true");
	});

	it("[ISSUE-3511-ITEM-17] keeps the field's label after a failed load and announces a translated message", async () => {
		const backend = new Backend(OWN);
		backend.indexError = new Error("Failed to fetch");
		renderMI({ connector: backend });
		await waitFor(() => expect(screen.queryByRole("progressbar")).toBe(null));

		expect(screen.queryByRole("group", { name: "Images" })).not.toBe(null);
		const alert = screen.getByRole("alert");
		expect(alert.textContent).not.toBe("");
		expect(alert.textContent).not.toBe("Failed to fetch");
	});

	it("[ISSUE-3511-ITEM-17] a failed load says so in the user's language, with the error's message", async () => {
		const backend = new Backend(OWN);
		backend.indexError = new Error("Failed to fetch");
		renderMI({ connector: backend });

		const alert = await screen.findByRole("alert");

		expect(alert).toHaveTextContent("The images could not be loaded");
		expect(alert).toHaveTextContent("Failed to fetch");
	});

	it("[ISSUE-3511-ITEM-18] a write that fails while the edit dialog is open is reported where assistive technology can reach it", async () => {
		const backend = new Backend(OWN);
		backend.rejectDeletes.add("2");
		const { container } = renderMI({ connector: backend });
		await ready(container);
		const dialog = openEdit();

		await removeEntry(dialog, 1);
		await waitFor(() => expect(backend.deleteCalls).toEqual(["2"]));
		await settle();

		// getByRole skips what is aria-hidden, as the modal makes the rest of the page
		expect(screen.getByRole("dialog")).toBe(dialog);
		expect(screen.getByRole("alert")).toHaveTextContent("delete of 2 refused");
	});

	it("[ISSUE-3511-ITEM-18] an error shown in the edit dialog is dismissed with it, and not shown again when it reopens", async () => {
		const backend = new Backend(OWN);
		backend.rejectDeletes.add("2");
		const { container } = renderMI({ connector: backend });
		await ready(container);
		const dialog = openEdit();
		await removeEntry(dialog, 1);
		await waitFor(() => expect(backend.deleteCalls).toEqual(["2"]));
		await settle();

		fireEvent.click(
			within(dialog).getByLabelText(t("standalone.file-upload.close")),
		);
		await waitFor(() => expect(screen.queryByRole("dialog")).toBe(null));
		expect(screen.queryByTestId("error")).toBe(null);

		openEdit();
		await settle();
		expect(screen.queryByTestId("error")).toBe(null);
	});

	it("[ISSUE-3511-ITEM-18] an error that arrives while the dialog is closed is shown with the field, and stays when the dialog opens and closes", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		backend.rejectCreates.add("bad.png");
		const { container } = renderMI({ connector: backend });
		await ready(container);
		await pick(container, [png("bad.png")]);
		await waitFor(() =>
			expect(screen.getByTestId("error")).toHaveTextContent(
				"upload of bad.png refused",
			),
		);
		expect(container).toContainElement(screen.getByTestId("error"));

		const dialog = openEdit();
		fireEvent.click(
			within(dialog).getByLabelText(t("standalone.file-upload.close")),
		);
		await waitFor(() => expect(screen.queryByRole("dialog")).toBe(null));

		expect(screen.getByRole("alert")).toHaveTextContent(
			"upload of bad.png refused",
		);
	});

	it("[ISSUE-3511-ITEM-18] an error after the field turned read-only with the dialog open is shown with the field", async () => {
		const backend = new Backend(OWN);
		backend.rejectDeletes.add("2");
		const deleting = gate();
		backend.deleteGate = deleting.promise;
		const { container, update } = renderMI({ connector: backend });
		await ready(container);
		const dialog = openEdit();
		await removeEntry(dialog, 1);

		// closes the dialog, while the removal is still being written
		update({ readOnly: true });
		await waitFor(() => expect(screen.queryByRole("dialog")).toBe(null));
		await act(async () => {
			deleting.release();
			await tick();
		});

		await waitFor(() =>
			expect(screen.getByRole("alert")).toHaveTextContent(
				"delete of 2 refused",
			),
		);
	});

	it("[ISSUE-3511-ITEM-18] DefaultErrorComponent shows the error once, however often the edit dialog opens and closes", async () => {
		const backend = new Backend(OWN);
		backend.rejectDeletes.add("2");
		const { container } = renderMI({
			connector: backend,
			errorComponent: DefaultErrorComponent,
		});
		await ready(container);
		const dialog = openEdit();
		await removeEntry(dialog, 1);
		await waitFor(() => expect(backend.deleteCalls).toEqual(["2"]));
		await settle();
		// it renders nothing in place: each occurrence is an error dialog
		const errorDialogs = () =>
			screen.queryAllByText("Could not remove b: delete of 2 refused.");
		expect(errorDialogs()).toHaveLength(1);
		fireEvent.click(
			screen.getByRole("button", { name: t("common.buttons.ok") }),
		);
		await waitFor(() => expect(errorDialogs()).toHaveLength(0));

		// closed and opened again, by the edit dialog's own controls
		fireEvent.click(
			within(dialog).getByLabelText(t("standalone.file-upload.close")),
		);
		await waitFor(() => expect(entries(document.body)).toHaveLength(0));
		fireEvent.click(
			screen.getByText(t("standalone.file-upload.multi-image.edit")),
		);
		await settle();

		expect(entries(document.body)).not.toHaveLength(0);
		expect(errorDialogs()).toHaveLength(0);
	});

	it("[ISSUE-3511-ITEM-19] a second Remove while the first removal is being written sends no second delete", async () => {
		const backend = new Backend(OWN);
		const deleting = gate();
		backend.deleteGate = deleting.promise;
		const { container } = renderMI({ connector: backend });
		await ready(container);
		const dialog = openEdit();

		await removeEntry(dialog, 1);
		// still listed, and nothing says the removal is under way
		if (entries(dialog).length > 1) await removeEntry(dialog, 1);
		await act(async () => {
			deleting.release();
			await tick();
		});
		await settle();

		expect(backend.deleteCalls).toEqual(["2"]);
	});

	it("[ISSUE-3511-ITEM-19] marks the field busy while a removal is being written", async () => {
		const backend = new Backend(OWN);
		const deleting = gate();
		backend.deleteGate = deleting.promise;
		const { container } = renderMI({ connector: backend });
		await ready(container);
		const field = screen.getByRole("group", { name: "Images" });
		expect(field).not.toHaveAttribute("aria-busy");

		await removeEntry(openEdit(), 1);
		expect(field).toHaveAttribute("aria-busy", "true");
		await act(async () => {
			deleting.release();
			await tick();
		});
		await settle();

		expect(field).not.toHaveAttribute("aria-busy");
	});

	it("[ISSUE-3511-ITEM-20] a refused replacement is reported as the image it was to replace", async () => {
		usePassThroughImages();
		const reported: Error[] = [];
		const Capture = (props: ErrorComponentProps) => {
			reported.push(props.error);
			return <ErrorSink {...props} />;
		};
		const backend = new Backend(OWN);
		backend.rejectUpdates.add("1");
		const { container } = renderMI({
			connector: backend,
			errorComponent: Capture,
		});
		await ready(container);
		const dialog = openEdit();

		await dropOn(entries(dialog)[0], [png("new.png")]);
		await settle();

		expect(screen.getByRole("alert")).toHaveTextContent(
			"Could not replace a: update of 1 refused.",
		);
		const error = reported[
			reported.length - 1
		] as PartialApplyError<BackendMultiImageImage>;
		// the listed image, not the replacement that was refused
		expect(
			error.failures.map((failure) => [
				failure.action,
				failure.entry.id,
				failure.entry.image,
			]),
		).toEqual([["update", "1", "a.png"]]);
	});

	it("[ISSUE-3511-ITEM-20] the field is described by an error shown with it", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		backend.rejectCreates.add("bad.png");
		const { container } = renderMI({ connector: backend });
		await ready(container);

		await pick(container, [png("bad.png")]);

		await waitFor(() =>
			expect(
				screen.getByRole("group", { name: "Images" }),
			).toHaveAccessibleDescription(
				"Could not upload bad.png: upload of bad.png refused.",
			),
		);
	});

	it("[ISSUE-3511-ITEM-20] keeps the attributes passed for the field's frame, and adds the error to their description", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		backend.rejectCreates.add("bad.png");
		const { container } = renderMI({
			connector: backend,
			slotProps: {
				groupBox: { id: "images-field", "aria-describedby": "hint" },
			},
		});
		await ready(container);
		const field = screen.getByRole("group", { name: "Images" });
		expect(field).toHaveAttribute("id", "images-field");
		expect(field).toHaveAttribute("aria-describedby", "hint");

		await pick(container, [png("bad.png")]);
		await waitFor(() =>
			expect(field.getAttribute("aria-describedby")).toMatch(/^hint \S+$/),
		);
		const errorId = field.getAttribute("aria-describedby")!.split(" ")[1];
		expect(document.getElementById(errorId)).toHaveTextContent(
			"Could not upload bad.png",
		);
	});

	it("[ISSUE-3511-ITEM-21] the edit dialog stays open while additional images reload", async () => {
		const { container, update } = renderMI({ connector: new Backend(OWN) });
		await ready(container);
		openEdit();

		update({ additionalImagesLoading: true });
		update({ additionalImagesLoading: false });
		await settle();

		expect(screen.queryByRole("dialog")).not.toBe(null);
	});

	it("[ISSUE-3511-ITEM-21] while additional images reload, the field keeps listing the ones it had, so a primary among them stays, and is busy", async () => {
		const extras = [{ id: "x1", name: "x1", image: "x1.png", readOnly: true }];
		const props = {
			connector: new Backend(OWN),
			additionalImages: extras,
			initialPrimary: "x1",
		};
		const { container, log, rerender } = renderOwner(props);
		await ready(container);
		await settle();
		const before = log.reported.length;
		const dialog = openEdit();
		const field = screen.getByRole("group", { name: "Images", hidden: true });

		// the owner passes what it has while loading: here, none of them
		rerender(
			<Framework>
				<Owner
					log={log}
					{...props}
					additionalImages={[]}
					additionalImagesLoading
				/>
			</Framework>,
		);
		await settle();
		expect(srcs(dialog)).toEqual(["x1.png", "a.png", "b.png"]);
		expect(field).toHaveAttribute("aria-busy", "true");
		expect(dialog).toContainElement(document.activeElement as HTMLElement);

		rerender(
			<Framework>
				<Owner log={log} {...props} />
			</Framework>,
		);
		await settle();
		expect(field).not.toHaveAttribute("aria-busy");
		expect(log.reported.slice(before)).toEqual([]);
	});

	it("[ISSUE-3511-ITEM-21] shows that the field is loading until the additional images have arrived once", async () => {
		const { container, update } = renderMI({
			connector: new Backend(OWN),
			additionalImagesLoading: true,
		});
		await settle();
		expect(container.querySelector('input[type="file"]')).toBe(null);
		expect(screen.getByRole("group", { name: "Images" })).toHaveAttribute(
			"aria-busy",
			"true",
		);

		update({
			additionalImagesLoading: false,
			additionalImages: [{ id: "x1", name: "x1", image: "x1.png" }],
		});

		await ready(container);
	});

	it("[ISSUE-3511-ITEM-20] a write marks the field busy over the aria-busy passed for its frame, which applies otherwise", async () => {
		const backend = new Backend(OWN);
		const deleting = gate();
		backend.deleteGate = deleting.promise;
		const { container } = renderMI({
			connector: backend,
			slotProps: { groupBox: { "aria-busy": false } },
		});
		await ready(container);
		const field = screen.getByRole("group", { name: "Images" });
		expect(field).toHaveAttribute("aria-busy", "false");

		await removeEntry(openEdit(), 1);
		expect(field).toHaveAttribute("aria-busy", "true");
		await act(async () => {
			deleting.release();
			await tick();
		});
		await settle();

		expect(field).toHaveAttribute("aria-busy", "false");
	});

	it("[ISSUE-3511-ITEM-22] a removal onDelete declines deletes nothing, and one it confirms is deleted", async () => {
		const backend = new Backend(OWN);
		const onDelete = vi.fn<(image: MultiImageImage) => boolean>(
			(image) => image.id === "2",
		);
		const { container } = renderMI({ connector: backend, onDelete });
		await ready(container);
		const dialog = openEdit();

		await removeEntry(dialog, 0);
		await settle();
		expect(onDelete).toHaveBeenLastCalledWith(
			expect.objectContaining({ id: "1" }),
		);
		expect(backend.deleteCalls).toEqual([]);
		expect(srcs(dialog)).toEqual(["a.png", "b.png"]);

		await removeEntry(dialog, 1);
		await settle();
		expect(backend.deleteCalls).toEqual(["2"]);
		expect(srcs(dialog)).toEqual(["a.png"]);
	});
});

describe("CrudMultiImage: API traps", () => {
	const edit = () =>
		screen.queryByText(t("standalone.file-upload.multi-image.edit"));

	it("[ISSUE-3511-ITEM-23] connector null renders a read-only control with the additional images", () => {
		const { container } = renderMI({
			connector: null,
			additionalImages: [{ id: "x1", name: "x1", image: "x1.png" }],
		});

		expect(screen.queryByRole("progressbar")).toBe(null);
		expect(
			Array.from(container.querySelectorAll("img")).map((img) =>
				img.getAttribute("src"),
			),
		).toContain("x1.png");
		expect(edit()).toBe(null);
	});

	it("[ISSUE-3511-ITEM-23] a connector passed after null is loaded", async () => {
		const backend = new Backend(OWN);
		const { update } = renderMI({ connector: null });
		expect(edit()).toBe(null);

		update({ connector: backend });

		await waitFor(() => expect(edit()).not.toBe(null));
		expect(srcs(openEdit())).toEqual(["a.png", "b.png"]);
	});
});

/**
 * An image backend whose index answers each call with its own list, once the test
 * releases that call
 */
class SequencedBackend extends MockConnector {
	public lists: Record<string, unknown>[][] = [];
	public gates: Promise<void>[] = [];
	public indexCalls = 0;

	async index(): Promise<
		[Record<string, unknown>[], { totalRows: number; filteredRows: number }]
	> {
		const call = this.indexCalls++;
		await this.gates[call];
		const list = this.lists[call];
		return [list, { totalRows: list.length, filteredRows: list.length }];
	}
}

describe("CrudMultiImage: conventions", () => {
	it("[ISSUE-3511-ITEM-24] lists the load of the effect run that stays, when StrictMode runs it twice", async () => {
		const backend = new SequencedBackend();
		const first = gate();
		const second = gate();
		backend.gates = [first.promise, second.promise];
		backend.lists = [[OWN[0]], [OWN[1]]];
		render(
			<React.StrictMode>
				<Framework>
					<CrudMultiImage
						connector={backend}
						label={"Images"}
						uploadImage={"upload.png"}
						captureImage={"capture.png"}
						errorComponent={ErrorSink}
						serialize={serialize}
						deserialize={deserialize}
						primary={null}
					/>
				</Framework>
			</React.StrictMode>,
		);
		await waitFor(() => expect(backend.indexCalls).toBe(2));

		// the first run's load answers last
		await act(async () => {
			second.release();
			await tick();
		});
		await waitFor(() =>
			expect(
				screen.queryByText(t("standalone.file-upload.multi-image.edit")),
			).not.toBe(null),
		);
		await act(async () => {
			first.release();
			await tick();
		});

		expect(srcs(openEdit())).toEqual(["b.png"]);
	});

	it("[ISSUE-3511-ITEM-24] a load uses the deserialize passed last, without loading again", async () => {
		const backend = new Backend(OWN);
		const loading = gate();
		backend.indexGate = loading.promise;
		const { container, update } = renderMI({ connector: backend });
		await waitFor(() => expect(backend.indexParams).toHaveLength(1));

		update({
			deserialize: (data) => ({
				...deserialize(data),
				image: `new-${data.image_url as string}`,
			}),
		});
		await act(async () => {
			loading.release();
			await tick();
		});
		await ready(container);

		expect(srcs(openEdit())).toEqual(["new-a.png", "new-b.png"]);
		expect(backend.indexParams).toHaveLength(1);
	});
});

describe("CrudMultiImage: primary of an image dropped on the page preview", () => {
	/** The payload of each create the backend took, by image name */
	const createdByName = (backend: Backend) =>
		Object.fromEntries(
			backend.creates.map((record) => [record.name as string, record]),
		);

	it("[ISSUE-3491-ITEM-44] an image dropped on the page preview is written as the primary one", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const { container } = renderOwner({
			connector: backend,
			initialPrimary: "2",
		});
		await ready(container);

		await dropOnPage(container, [png("c.png")]);
		await waitFor(() => expect(backend.creates).toHaveLength(1));

		expect(backend.creates[0]).toMatchObject({ name: "c.png", primary: true });
	});

	it("[ISSUE-3491-ITEM-44] of the images dropped on the page preview together, only the first is written as the primary one", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const { container } = renderOwner({
			connector: backend,
			initialPrimary: "2",
		});
		await ready(container);

		await dropOnPage(container, [png("c.png"), png("d.png")]);
		await waitFor(() => expect(backend.creates).toHaveLength(2));

		const created = createdByName(backend);
		expect(created["c.png"]).toMatchObject({ primary: true });
		expect(created["d.png"]).toMatchObject({ primary: false });
	});

	it("[ISSUE-3491-ITEM-44] an image dropped on the page preview of a LazyConnector field is queued and written as the primary one", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const lazy = new LazyConnector(backend as unknown as ApiConnector, false);
		const { container } = renderOwner({
			connector: lazy,
			initialPrimary: "2",
		});
		await ready(container);

		await dropOnPage(container, [png("c.png")]);
		await waitFor(() => expect(lazy.isQueueEmpty()).toBe(false));
		await settle();
		await act(async () => {
			await lazy.workQueue();
		});

		expect(backend.creates).toHaveLength(1);
		expect(backend.creates[0]).toMatchObject({ name: "c.png", primary: true });
	});
});

describe("CrudMultiImage: maxImages", () => {
	const LIMIT_REACHED = () => t("standalone.file-upload.error.limit-reached");
	const TOO_MANY = () => t("standalone.file-upload.error.too-many");
	const addTile = (dialog: HTMLElement) =>
		within(dialog).queryByRole("button", {
			name: t("standalone.file-upload.multi-image.add"),
		});
	const fileInput = (container: HTMLElement) =>
		container.querySelector<HTMLInputElement>('input[type="file"]')!;
	/** The message of each refusal onError got */
	const refusals = (onError: ReturnType<typeof vi.fn>) =>
		(onError.mock.calls as [Error, string][]).map(([, message]) => message);
	/** Lets the held uploads go through, and waits until they are listed */
	const release = async (upload: { release: () => void }) => {
		await act(async () => {
			upload.release();
			await tick();
		});
		await settle();
	};

	it("[ISSUE-3491-ITEM-4] maxImages counts only the own images, not additionalImages", async () => {
		usePassThroughImages();
		const backend = new Backend([{ id: "1", name: "a", image_url: "a.png" }]);
		const extras = [{ id: "x1", name: "x1", image: "x1.png" }];
		const onError = vi.fn();
		const { container } = renderMI({
			connector: backend,
			additionalImages: extras,
			maxImages: 2,
			onError,
		});
		await ready(container);
		// one own image of two: one more may be added, although three are listed
		const input =
			container.querySelector<HTMLInputElement>('input[type="file"]')!;
		expect(input.multiple).toBe(false);
		expect(
			within(openEdit()).queryByRole("button", {
				name: t("standalone.file-upload.multi-image.add"),
			}),
		).not.toBeNull();

		await pick(container, [png("c.png"), png("d.png")]);
		expect(backend.creates).toEqual([]);
		expect(onError).toHaveBeenCalledTimes(1);

		await pick(container, [png("c.png")]);
		await waitFor(() =>
			expect(backend.creates.map((data) => data.name)).toEqual(["c.png"]),
		);
	});

	it("[ISSUE-3491-ITEM-4] an image that takes the last place counts while it uploads: the edit dialog shows no add tile, and another pick is refused", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const upload = gate();
		backend.createGates = [upload.promise];
		const onError = vi.fn();
		const { container } = renderMI({
			connector: backend,
			maxImages: 3,
			onError,
		});
		await ready(container);
		const dialog = openEdit();
		expect(addTile(dialog)).not.toBeNull();

		await pick(container, [png("c.png")]);
		// c.png uploads: not listed yet, but its place is taken
		expect(entries(dialog)).toHaveLength(2);
		expect(addTile(dialog)).toBeNull();
		await pick(container, [png("d.png")]);
		expect(refusals(onError)).toEqual([LIMIT_REACHED()]);

		await release(upload);
		expect(entries(dialog)).toHaveLength(3);
		expect(backend.creates.map((data) => data.name)).toEqual(["c.png"]);
		expect(addTile(dialog)).toBeNull();
	});

	it("[ISSUE-3491-ITEM-4] a drop on the page preview while the image that takes the last place uploads is refused, and reports no primary", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const upload = gate();
		backend.createGates = [upload.promise];
		const onError = vi.fn();
		const { container, log } = renderOwner({
			connector: backend,
			initialPrimary: "1",
			maxImages: 3,
			onError,
		});
		await ready(container);

		await dropOnPage(container, [png("c.png")]);
		await dropOnPage(container, [png("d.png")]);
		expect(refusals(onError)).toEqual([LIMIT_REACHED()]);
		// only c.png was made primary, under its temporary id
		expect(log.reported).toHaveLength(1);

		await release(upload);
		expect(backend.creates.map((data) => data.name)).toEqual(["c.png"]);
		expect(backend.creates[0]).toMatchObject({ primary: true });
	});

	it("[ISSUE-3491-ITEM-4] an upload the backend refuses gives its place back", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const upload = gate();
		backend.createGates = [upload.promise];
		backend.rejectCreates.add("c.png");
		const { container } = renderMI({ connector: backend, maxImages: 3 });
		await ready(container);
		const dialog = openEdit();

		await pick(container, [png("c.png")]);
		expect(addTile(dialog)).toBeNull();

		await release(upload);
		expect(entries(dialog)).toHaveLength(2);
		expect(addTile(dialog)).not.toBeNull();
	});

	it("[ISSUE-3491-ITEM-4] images still uploading leave only the places that are left", async () => {
		usePassThroughImages();
		const backend = new Backend(OWN);
		const upload = gate();
		backend.createGates = [upload.promise];
		const onError = vi.fn();
		const { container } = renderMI({
			connector: backend,
			maxImages: 5,
			onError,
		});
		await ready(container);
		const dialog = openEdit();

		// c.png uploads, d.png waits for it: one place is left
		await pick(container, [png("c.png")]);
		expect(fileInput(container).multiple).toBe(true);
		await pick(container, [png("d.png")]);
		expect(fileInput(container).multiple).toBe(false);
		expect(addTile(dialog)).not.toBeNull();
		await pick(container, [png("e.png"), png("f.png")]);
		expect(refusals(onError)).toEqual([TOO_MANY()]);

		await release(upload);
		expect(entries(dialog)).toHaveLength(4);
		expect(backend.creates.map((data) => data.name)).toEqual([
			"c.png",
			"d.png",
		]);
		expect(addTile(dialog)).not.toBeNull();
		expect(fileInput(container).multiple).toBe(false);
	});
});
