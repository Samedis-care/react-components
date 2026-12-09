import React, {
	ForwardedRef,
	RefAttributes,
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import FileUpload, {
	FileData,
	FileMeta,
	FileUploadDispatch,
	FileUploadProps,
} from "../../standalone/FileUpload/Generic";
import { Connector } from "../../backend-integration";
import LazyConnector from "../../backend-integration/Connector/LazyConnector";
import { isPartialDeleteError } from "../../backend-integration/Connector/PartialDeleteError";
import PartialApplyError, {
	PartialApplyFailure,
} from "../Form/PartialApplyError";
import describeWriteFailures from "./describeWriteFailures";
import namedQueueErrorFactory from "./namedQueueErrorFactory";
import describeFrameBy from "./describeFrameBy";
import { ErrorComponentProps } from "../Form";
import CrudLoadStatus from "./CrudLoadStatus";
import useFirstConnector from "./useFirstConnector";
import { FileSelectorError } from "../../standalone/FileUpload/Generic/Errors";

/**
 * Props of CrudFileUpload: those of FileUpload, with the files loaded from `connector`
 * @remarks `readOnly` stops the pick dialog, drops and the remove buttons, but not
 *          `addFile` through the ref, which with a direct connector uploads at once.
 */
export interface CrudFileUploadProps extends Omit<
	FileUploadProps,
	"files" | "defaultFiles" | "handleError" | "busy" | "onRestoreFile"
> {
	/**
	 * The backend connector used as CRUD interface
	 * @remarks A LazyConnector queues every write until its queue is written, which a Form
	 *          does after saving. Any other connector is written at once. The control tells
	 *          the two apart with `instanceof LazyConnector`, so a connector that wraps a
	 *          LazyConnector counts as written at once.
	 *
	 *          While the control is mounted, the queue of a LazyConnector rejects for the
	 *          uploads the backend refused (a Form's save) with a PartialApplyError that
	 *          names each by its file, as a change through any other connector does.
	 *
	 *          Null renders a read-only control that lists `additionalFiles`. The first
	 *          connector passed (after null, if any) is listed and written for as long as
	 *          the control is mounted, also when a later render passes null: pass the same
	 *          instance on every render, e.g. from useMemo. Another connector throws while
	 *          the control renders. To show another collection, remount the control with a
	 *          `key` per collection, e.g. `key={recordId}`.
	 */
	connector: Connector | null;
	/**
	 * Renders the error of the last change above the field
	 * @remarks Writes the connector refused come as a PartialApplyError that names each
	 *          failed file, a refused selection (wrong type, too many or too large files,
	 *          an image that cannot be read) or restore (too many or too large files) as
	 *          an Error with the translated message. The outcome of the next change
	 *          replaces it: one that goes through clears it.
	 *
	 *          Outside a Form, DefaultErrorComponent shows each new error in a dialog.
	 */
	errorComponent: React.ComponentType<ErrorComponentProps>;
	/**
	 * Callback for delete confirmation, asked before a file is removed with its remove button
	 * @remarks Without a LazyConnector the removal deletes the file on the server at once,
	 *          with no undo. With one it is only queued, and can be restored until the
	 *          queue is written.
	 * @see FileUploadProps.onDelete
	 */
	onDelete?: FileUploadProps["onDelete"];
	/**
	 * Callback for serializing a picked file before passing it to the backend connector
	 * @param data The picked file: `data.file` is the File as picked. With
	 *             `convertImagesTo`, `imageDownscaleOptions` or `previewImages`, the
	 *             processed image is `data.preview`, whose type and name may differ from
	 *             `data.file`'s, so upload `data.preview ?? data.file`.
	 * @returns Data to be passed to the backend connector's create
	 * @remarks With a LazyConnector the result waits in the queue, and comes back to
	 *          `deserialize` with a client-side id.
	 */
	serialize: (
		data: FileData<File>,
	) => Promise<Record<string, unknown>> | Record<string, unknown>;
	/**
	 * Callback for deserializing data after getting it from the backend connector
	 * @param data A record from the connector: a row of `index` or what `create` returned.
	 *             From a LazyConnector, a queued upload is what `serialize` returned, with
	 *             a client-side `id` (`fake-id-N`), so it holds the picked file where the
	 *             backend would send a URL. It is listed that way by `index` too, until the
	 *             queue is written. A control mounted again over a queued removal also gets
	 *             the record of that removal.
	 * @returns The file data which can be used by the control. Set `file.id`, and the
	 *          `file.downloadLink` key even where it is undefined: a removal drops an
	 *          entry without that key from the list instead of deleting its record.
	 *          Leave `canBeUploaded` and `delete` unset or false: a file listed with
	 *          either is shown added or removed, and the next change uploads it again or
	 *          deletes it.
	 * @remarks With `maxTotalFileSize`, set `file.size`: every file the control lists
	 *          comes from here, a picked one too once its upload is created, and one
	 *          without a size counts as 0 bytes.
	 */
	deserialize: (
		data: Record<string, unknown>,
	) => Promise<FileData<BackendFileMeta>> | FileData<BackendFileMeta>;
	/**
	 * Files of someone else, listed after this control's own files, read-only
	 * @remarks Never written through `connector`, whatever flags they carry: a `delete` or
	 *          `canBeUploaded` only changes how they are shown. A pick of the same name does
	 *          not replace them, and they do not count toward `maxFiles` and
	 *          `maxTotalFileSize`.
	 */
	additionalFiles?: FileData<FileMeta>[];
	/**
	 * Called with this control's own files whenever they change: once they are loaded, and
	 * after each change was written or queued
	 * @param files Neither `additionalFiles` nor a picked file that is still being
	 *              uploaded. A queued removal is listed with `delete` set. With a
	 *              LazyConnector, a file uploaded through it keeps its client-side id,
	 *              also after the queue was written: `LazyConnector.mapId` gives the
	 *              server's.
	 * @remarks Not called before the files are loaded, after a failed load, or for a new
	 *          handler alone.
	 */
	onChange?: FileUploadProps["onChange"];
	/**
	 * Mark the control as modified while file changes are queued
	 * @remarks Off by default, like `FormProps.showDirtyState`. An explicit `dirty` prop
	 *          wins over it, and it shows nothing without a LazyConnector, where a change
	 *          is written before this control hears about it.
	 */
	showDirtyState?: boolean;
	/**
	 * Called with the current state on mount, and whenever queued file changes appear or
	 * are written
	 * @param dirty Are file changes waiting to be written?
	 * @remarks Independent of showDirtyState — pending changes are state, not display —
	 *          and always false without a LazyConnector. Memoize the handler.
	 */
	onDirtyChange?: (dirty: boolean) => void;
}

/**
 * Marks an entry as one of `additionalFiles` rather than one of this control's own
 * @remarks Shape cannot tell the two apart. `FileData<BackendFileMeta>` is assignable to
 *          the `FileData<FileMeta>` the prop asks for, so an extra which was loaded from
 *          a backend and put through a deserializer carries an id exactly like ours do —
 *          and an extra taken for one of ours ends up in `files`, where it is listed a
 *          second time by the union below.
 *
 *          A symbol cannot collide with anything a caller puts on the entry, and it
 *          survives the copies the standalone control makes of every file it holds,
 *          because object spread carries own symbol keys.
 */
const ADDITIONAL_FILE = Symbol("CcCrudFileUpload.additionalFile");

const isAdditionalFile = (
	file: FileData<File | FileMeta | BackendFileMeta>,
): boolean => ADDITIONAL_FILE in file;

/**
 * A file stored behind CrudFileUpload's connector
 */
export interface BackendFileMeta extends FileMeta {
	/**
	 * The record's id
	 * @remarks For a file uploaded through a LazyConnector this is the client-side id
	 *          (`fake-id-N`), also after the queue was written: `LazyConnector.mapId`
	 *          gives the server's.
	 */
	id: string;
}

/**
 * A FileUpload over a collection of file records behind `connector`, one record per file
 * @remarks It lists every record of `connector.index`, in one request, through
 *          `deserialize`, and writes each change of the user after the one before it: a
 *          picked file goes through `serialize`, `connector.create` and `deserialize`,
 *          and a removed file, or a stored one that a pick of the same name replaces,
 *          goes to `connector.deleteMultiple`.
 *
 *          With a LazyConnector the writes are queued: a queued upload is marked added, a
 *          queued removal stays listed struck through and can be restored, and
 *          `showDirtyState` and `onDirtyChange` follow the queue. With any other
 *          connector a removal deletes the file at once and cannot be undone; `onDelete`
 *          can ask first. Through such a connector, an upload the backend refuses leaves
 *          the list; a file whose delete it refuses stays listed as removed, and the next
 *          change sends the delete again.
 *
 *          It does not read the Form it is in: in a Form, use FormCrudFileUpload, which
 *          builds the LazyConnector and takes the Form's `readOnly`, `errorComponent`
 *          and `showDirtyState`.
 *
 *          Through the ref, `addFile` resolves once the file is listed, before it is
 *          uploaded or queued: what became of it arrives through `onChange` and
 *          `errorComponent`. The ref is null while the files load and after a failed load.
 * @throws While it renders, when a render passes another `connector` than the first one
 *         (see CrudFileUploadProps.connector)
 */
const CrudFileUpload = (
	props: CrudFileUploadProps & RefAttributes<FileUploadDispatch>,
	ref: ForwardedRef<FileUploadDispatch>,
) => {
	const {
		connector: connectorProp,
		serialize,
		deserialize,
		onChange,
		additionalFiles,
		showDirtyState,
		onDirtyChange,
		...otherProps
	} = props;
	// the first connector is the collection this control lists and writes for as long as it
	// is mounted: its list, pending changes and uploads in flight all belong to it, so
	// another connector throws, and another collection takes a remount
	const connector = useFirstConnector(connectorProp, "CrudFileUpload");
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<Error | null>(null);
	// for the field to reference the error while it is shown
	const errorId = useId();
	const [loadError, setLoadError] = useState<Error | null>(null);
	const [files, setFiles] = useState<FileData<BackendFileMeta>[]>([]);
	// Only a queued write can be shown as pending and undone. A direct connector has
	// already created or deleted the file by the time this returns, so there is nothing
	// to mark and a restore button would be a lie.
	const lazyConnector = connector instanceof LazyConnector ? connector : null;
	// Whether anything is still waiting to be written, for the dirty flag. The queue is
	// not React state, so working it at submit or cancelling an entry changes nothing
	// React watches; the listener below mirrors it.
	const [queueEmpty, setQueueEmpty] = useState(
		() => lazyConnector?.isQueueEmpty() ?? true,
	);
	useEffect(() => {
		if (!lazyConnector) return;
		setQueueEmpty(lazyConnector.isQueueEmpty());
		return lazyConnector.addQueueChangeListener((queue) => {
			setQueueEmpty(queue.length === 0);
			// A write that left the queue was sent, also when the submit stopped at a
			// later one: a removed file is gone from the server, so it leaves the list
			// rather than losing its mark, and an added one is now simply a file. Left in
			// place, a removed file reads as an existing one, and removing it again sends
			// the same delete against an id the backend no longer knows. The writes this
			// control cancels itself were not sent: a cancelled upload never gets a server
			// id, and a restore clears the mark before it cancels the delete.
			setFiles((prev) => {
				let changed = false;
				const next = prev.flatMap((file) => {
					const id = file.file.id;
					if (
						file.changeState === "removed" &&
						lazyConnector.getQueuedOperation(id) !== "delete"
					) {
						changed = true;
						return [];
					}
					if (file.changeState === "added" && lazyConnector.mapId(id) !== id) {
						changed = true;
						return [{ ...file, changeState: undefined }];
					}
					return [file];
				});
				// a new list replaces the one the standalone control holds
				return changed ? next : prev;
			});
		});
	}, [lazyConnector]);
	// An upload the queue sends later (a Form's save) and the backend refuses is named by
	// its file, as the control lists it under the client-side id of the queued upload
	const filesRef = useRef(files);
	filesRef.current = files;
	useEffect(() => {
		if (!lazyConnector) return;
		return lazyConnector.setQueueErrorFactory(
			namedQueueErrorFactory(
				(id) => filesRef.current.find((file) => file.file.id === id),
				(file) => file.file.name,
			),
		);
	}, [lazyConnector]);

	// What each picked file became once it was uploaded, until the control lists that
	// instead. The list handed to handleChange comes from the standalone control, which
	// keeps its own copy of a picked file until our result reaches it — so a change made
	// before that, removing another file while the upload is still running, hands the
	// picked file back unchanged. Uploading it again would put a second copy on the
	// server. And a change which drops the picked file in that time, removing it or
	// picking another of the same name, drops an upload the control never listed, so
	// nothing marks that upload for deletion.
	const uploadedPicks = useRef(new Map<File, FileData<BackendFileMeta>>());
	// ...which only helps if the upload that fills it has finished, so changes are
	// applied one after the other rather than side by side
	const pendingChange = useRef<Promise<unknown>>(Promise.resolve());
	// the changes handed in that have not settled yet: while there are any, the field is
	// busy
	const [writing, setWriting] = useState(0);
	// The ids a direct connector deleted. A change made while a delete was running hands
	// the file back as the standalone control still lists it: marked for deletion, or
	// restored if the user clicked restore meanwhile. Either way it is gone from the
	// server, and deleting it again would be refused.
	const goneIds = useRef(new Set<string>());
	// The picks the user has made that no change has uploaded or refused yet. The
	// standalone control holds a pick in its own list only, until the upload reaches
	// `files`, and every new list handed down replaces that list: new additionalFiles,
	// or a restore while an upload runs, would drop the pick from view, and the next
	// change would then delete its upload as dropped by the user. So the list handed
	// down carries them.
	const pendingPicks = useRef<FileData<File>[]>([]);

	const applyChange = useCallback(
		async (newFiles: FileData<File | FileMeta | BackendFileMeta>[]) => {
			if (!connector) return;
			// What the connector queue says is pending for a file, rather than what the
			// list this change started with said. A change is applied a moment after it
			// was made, and the queue may have moved on in between — a change which
			// cancels the last queued write lands after the state which cleared the
			// marks, and would otherwise put the stale one back.
			const markOf = (id: string) => {
				const queued = lazyConnector?.getQueuedOperation(id);
				return queued === "create"
					? ("added" as const)
					: queued === "delete"
						? ("removed" as const)
						: undefined;
			};

			// gone from the server, whatever the list handed back says
			newFiles = newFiles.filter((file) => {
				const id = (file.file as Partial<BackendFileMeta>).id;
				return !id || !goneIds.current.has(id);
			});
			const listedFiles = new Set(newFiles.map((file) => file.file));
			const listedIds = new Set(
				newFiles.map((file) => (file.file as Partial<BackendFileMeta>).id),
			);
			const droppedUploads: FileData<BackendFileMeta>[] = [];
			uploadedPicks.current.forEach((uploaded, pick) => {
				// still listed as the picked file, which is swapped for the upload below
				if (listedFiles.has(pick)) return;
				uploadedPicks.current.delete(pick);
				// listed as itself, so from here on it is a file like any other
				if (listedIds.has(uploaded.file.id)) return;
				// dropped before it was ever listed, so it is removed as if it had been
				droppedUploads.push({
					...uploaded,
					delete: true,
					changeState: markOf(uploaded.file.id),
				});
			});
			newFiles = newFiles
				.map(
					(file) =>
						(file.canBeUploaded
							? uploadedPicks.current.get(file.file as File)
							: null) ?? file,
				)
				.concat(droppedUploads);

			// upload new files
			const picked = newFiles.filter((file) => file.canBeUploaded);
			// the names of the picks the connector took, whether or not their response
			// could then be read
			const storedNames = new Set<string>();
			const uploads = await Promise.allSettled(
				picked.map(async (file) => {
					const response = await connector.create(
						await serialize(file as FileData<File>),
					);
					storedNames.add(file.file.name);
					return deserialize(response[0]);
				}),
			);
			// A pick replaces the listed file of the same name, which comes marked for
			// deletion beside it. That file may only go once its replacement is stored,
			// which is why the deletes wait for the uploads: deleting it alongside an
			// upload the server refuses loses both versions. A LazyConnector gets the
			// delete queued behind the upload, so a save stopped by the upload has not
			// sent it either.
			const pickedNames = new Set(picked.map((file) => file.file.name));
			newFiles = newFiles.map((file) =>
				file.delete &&
				pickedNames.has(file.file.name) &&
				!storedNames.has(file.file.name)
					? { ...file, delete: false }
					: file,
			);
			const deletedIds = newFiles
				.filter((file) => file.delete)
				.map((file) => (file.file as BackendFileMeta).id)
				// a queued removal stays marked, see below, and is queued once
				.filter((id) => lazyConnector?.getQueuedOperation(id) !== "delete");
			// A file whose upload is only queued has nothing on the server: removing it
			// cancels that upload, so it leaves the list rather than being shown as
			// removed.
			const cancelledUploads = new Set(
				newFiles
					.filter((file) => file.delete && file.changeState === "added")
					.map((file) => (file.file as BackendFileMeta).id),
			);
			// Every write is accounted for on its own, rather than the first failure
			// taking the rest with it. The list comes back from the standalone control
			// with the picked files still in it, so an upload which went through but was
			// not recorded here is sent again by the next change, leaving a second copy
			// on the server.
			// every write that did not go through, reported together
			const failures: PartialApplyFailure<
				FileData<File | FileMeta | BackendFileMeta>
			>[] = [];
			// the ids whose delete was refused: those files are still on the server
			let refusedIds = new Set<string>();
			try {
				await connector.deleteMultiple(deletedIds);
			} catch (e) {
				// only a PartialDeleteError says which ids went through, and its cause why
				const partial =
					e instanceof Error && isPartialDeleteError(e) ? e : null;
				refusedIds = new Set(partial ? partial.failedIds : deletedIds);
				const reason =
					partial?.cause instanceof Error ? partial.cause : (e as Error);
				newFiles.forEach((file) => {
					if (file.delete && refusedIds.has((file.file as BackendFileMeta).id))
						failures.push({ entry: file, action: "delete", error: reason });
				});
			}
			// a queued delete can still be cancelled, a sent one cannot
			if (!lazyConnector)
				deletedIds
					.filter((id) => !refusedIds.has(id))
					.forEach((id) => goneIds.current.add(id));
			const uploadedFiles: FileData<BackendFileMeta>[] = [];
			uploads.forEach((result, index) => {
				if (result.status === "rejected") {
					failures.push({
						entry: picked[index],
						action: "create",
						error: result.reason as Error,
					});
					return;
				}
				// canBeUploaded is what makes it a File, per FileData's own contract
				uploadedPicks.current.set(picked[index].file as File, result.value);
				uploadedFiles.push(result.value);
			});
			// the outcome of this change: one that went through clears an earlier error
			setError(
				failures.length > 0
					? new PartialApplyError(
							describeWriteFailures(failures, (file) => file.file.name),
							failures,
						)
					: null,
			);

			const kept = newFiles.filter(
				(file) =>
					!file.canBeUploaded &&
					"id" in (file.file as FileMeta | BackendFileMeta) &&
					// a delete the server refused has not happened: the file stays in the
					// list, still marked, for the next change to try again
					(!file.delete ||
						refusedIds.has((file.file as BackendFileMeta).id) ||
						(!!lazyConnector &&
							!cancelledUploads.has((file.file as BackendFileMeta).id))),
			) as FileData<BackendFileMeta>[];

			const finalFiles = kept
				.map((file): FileData<BackendFileMeta> => {
					const changeState = markOf(file.file.id);
					return {
						...file,
						// A delete a direct connector made has happened, so the flag is
						// spent. One the server refused has not, and stays set so that the
						// next change tries it again. A queued one stays set as well: the
						// file is gone once the queue is worked, which is what the flag
						// tells whoever counts the files, maxFiles included.
						delete: changeState === "removed" || refusedIds.has(file.file.id),
						changeState,
					};
				})
				.concat(
					uploadedFiles.map((file) => ({
						...file,
						changeState: markOf(file.file.id),
					})),
				);

			// uploaded or refused, so no longer a pick to carry
			const settledPicks = new Set(picked.map((file) => file.file));
			pendingPicks.current = pendingPicks.current.filter(
				(file) => !settledPicks.has(file.file),
			);

			// update state
			setFiles(finalFiles);
		},
		[connector, deserialize, lazyConnector, serialize],
	);

	/**
	 * Applies one change from the control, after every change before it
	 * @remarks The standalone control fires a change per interaction, without waiting for
	 *          what the last one did. Running them in order is what lets each see the
	 *          uploads the ones before it made.
	 */
	const handleChange = useCallback(
		(newFiles: FileData<File | FileMeta | BackendFileMeta>[]) => {
			// The list handed back includes what was only passed through for display,
			// which this control neither stores nor writes, whatever flags it carries: a
			// `delete` or `canBeUploaded` of another control's list means nothing to this
			// connector, where its id may even be a different record.
			const ownFiles = newFiles.filter((file) => !isAdditionalFile(file));
			// The picks the user has now that no change has uploaded yet, whichever change
			// uploads them. One an earlier change has uploaded comes back as a pick until
			// the standalone control has been handed that upload, which `files` lists
			// already. Only the change that uploads a pick drops it from here, so carried
			// along again it would be listed a second time, for good.
			pendingPicks.current = ownFiles.filter(
				(file) =>
					file.canBeUploaded && !uploadedPicks.current.has(file.file as File),
			) as FileData<File>[];
			setWriting((count) => count + 1);
			const change = pendingChange.current.then(() => applyChange(ownFiles));
			// a failed change must not stop the ones after it
			pendingChange.current = change
				.catch(() => undefined)
				.finally(() => setWriting((count) => count - 1));
			return change;
		},
		[applyChange],
	);

	// A CrudFileUpload is a custom form field: it is not in the model, so the form has no
	// per-field dirty state for it and nothing hands it `dirty`. With a lazy connector it
	// does not need one — a queued write *is* the pending change, which is the same thing
	// useLazyCrudConnector reports through setCustomFieldDirty.
	const pendingChanges = lazyConnector ? !queueEmpty : false;
	// an explicit prop wins, as it does over every other derived state here
	const dirty =
		otherProps.dirty ?? (showDirtyState ? pendingChanges : undefined);
	// state, not display: this reports the pending changes whether or not they are marked
	useEffect(() => {
		if (!onDirtyChange) return;
		onDirtyChange(pendingChanges);
	}, [onDirtyChange, pendingChanges]);

	const handleRestore = useCallback(
		(file: FileData) => {
			if (!lazyConnector) return;
			const id = (file.file as BackendFileMeta).id;
			// by id, not by identity: the control keeps its own copies of the entries
			const unmark = () =>
				setFiles((prev) =>
					prev.map((entry) =>
						entry.file.id === id
							? { ...entry, delete: false, changeState: undefined }
							: entry,
					),
				);
			// Shown restored at once, and cancelled after the changes made before it: they
			// were made while the file was removed, so one still being applied queues its
			// delete again. Unmarked once more before the cancel, which the queue listener
			// would otherwise take for the delete having been sent.
			unmark();
			const restore = pendingChange.current.then(() => {
				unmark();
				lazyConnector.cancelQueuedOperation(id);
			});
			// a failed restore must not stop the changes after it
			pendingChange.current = restore.catch(() => undefined);
		},
		[lazyConnector],
	);

	const handleError = useCallback((_: FileSelectorError, msg: string) => {
		setError(new Error(msg));
	}, []);

	// the deserializer passed last, for a load that is already running
	const deserializeRef = useRef(deserialize);
	deserializeRef.current = deserialize;
	useEffect(() => {
		if (!connector) return;
		// set once the control unmounts, or StrictMode runs the effect again: this load's
		// result is then dropped
		let cancelled = false;
		void (async () => {
			try {
				const initialData = await connector.index({
					page: 1,
					rows: Number.MAX_SAFE_INTEGER,
				});
				const initialFiles = await Promise.all(
					initialData[0].map((value) =>
						Promise.resolve(deserializeRef.current(value)),
					),
				);
				// A pending change outlives this control: the queue sits on the connector,
				// so a control which was unmounted and mounted again — a language switch,
				// a route change — reads its marks back off it instead of starting blank.
				// A queued upload is in the index result already, a queued removal is not:
				// index hides it, and hands it back here.
				const removedFiles = lazyConnector
					? await Promise.all(
							lazyConnector
								.getQueuedDeleteRecords()
								.map((value) => Promise.resolve(deserializeRef.current(value))),
						)
					: [];
				if (cancelled) return;
				setFiles([
					...initialFiles.map((file) =>
						lazyConnector?.getQueuedOperation(file.file.id) === "create"
							? { ...file, changeState: "added" as const }
							: file,
					),
					// at the end rather than where the backend had them: what index
					// hands back carries no position
					...removedFiles.map((file) => ({
						...file,
						delete: true,
						changeState: "removed" as const,
					})),
				]);
			} catch (e) {
				if (!cancelled) setLoadError(e as Error);
			} finally {
				if (!cancelled) setLoading(false);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [connector, lazyConnector]);

	// Reported when the list changes, to the handler passed last: a new handler alone is no
	// change, and an inline one that stores a derived list would otherwise render forever.
	const onChangeRef = useRef(onChange);
	onChangeRef.current = onChange;
	useEffect(() => {
		// The list is the server's only once loaded: before that, a field that has files
		// would report none, and after a failed load nothing is known.
		if ((connector && loading) || loadError) return;
		onChangeRef.current?.(files);
	}, [connector, files, loadError, loading]);

	// The picks are read only when the list changes for another reason: that is when the
	// standalone control would lose them. Until then it lists them itself.
	const finalFiles = useMemo(
		() => [
			...files,
			...(additionalFiles ?? []).map((file) => ({
				...file,
				// read-only as documented: they are not this control's records, so a
				// remove would send a delete for an id which means something else
				// entirely to this connector
				preventDelete: true,
				// and not this control's files to limit
				excludeFromLimits: true,
				[ADDITIONAL_FILE]: true,
			})),
			...pendingPicks.current,
		],
		[files, additionalFiles],
	);

	const describedBy = error ? errorId : undefined;
	const { slotProps } = otherProps;
	const fileUploadSlotProps = useMemo(
		(): FileUploadProps["slotProps"] => ({
			...slotProps,
			root: describeFrameBy(slotProps?.root, describedBy),
		}),
		[slotProps, describedBy],
	);

	// without a connector there is nothing to load, only additionalFiles to list
	if ((connector && loading) || loadError)
		return (
			<CrudLoadStatus
				label={otherProps.label}
				smallLabel={otherProps.smallLabel}
				className={otherProps.className}
				kind={"files"}
				error={loadError}
			/>
		);

	const ErrorComponent = props.errorComponent;

	return (
		<>
			{error && <ErrorComponent error={error} id={errorId} />}
			<FileUpload
				{...otherProps}
				ref={ref}
				files={finalFiles}
				dirty={dirty}
				busy={writing > 0}
				slotProps={fileUploadSlotProps}
				onChange={handleChange}
				onRestoreFile={lazyConnector ? handleRestore : undefined}
				handleError={handleError}
				// undefined unless set, so that the theme's default applies
				readOnly={connector == null ? true : otherProps.readOnly}
			/>
		</>
	);
};

export default React.memo(React.forwardRef(CrudFileUpload));
