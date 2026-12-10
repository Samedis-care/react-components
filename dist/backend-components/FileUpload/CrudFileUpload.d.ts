import React from "react";
import { FileData, FileMeta, FileUploadDispatch, FileUploadProps } from "../../standalone/FileUpload/Generic";
import { Connector } from "../../backend-integration";
import { ErrorComponentProps } from "../Form";
/**
 * Props of CrudFileUpload: those of FileUpload, with the files loaded from `connector`
 * @remarks `readOnly` stops the pick dialog, drops and the remove buttons, but not
 *          `addFile` through the ref, which with a direct connector uploads at once.
 */
export interface CrudFileUploadProps extends Omit<FileUploadProps, "files" | "defaultFiles" | "handleError" | "busy" | "onRestoreFile"> {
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
    serialize: (data: FileData<File>) => Promise<Record<string, unknown>> | Record<string, unknown>;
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
    deserialize: (data: Record<string, unknown>) => Promise<FileData<BackendFileMeta>> | FileData<BackendFileMeta>;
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
declare const _default: React.NamedExoticComponent<Omit<CrudFileUploadProps & React.RefAttributes<FileUploadDispatch>, "ref"> & React.RefAttributes<FileUploadDispatch>>;
export default _default;
