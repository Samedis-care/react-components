import React from "react";
import { CrudImporterStepProps } from "./index";
interface ImportCounters {
    todo: number;
    success: number;
    failed: number;
}
/**
 * The logic of step 4 (Import data): when the step mounts, it creates or updates one record
 * per row of state.data and sets state.importDone once every row has settled. The import
 * runs once per mount of the step, also under React.StrictMode, which runs the mount effect
 * twice in development.
 * @param props The step props
 * @returns counters (rows in queue, written, failed) and lastError, the last failure as
 *          JSON, "" while none failed
 */
export declare const useImportStep4Logic: (props: CrudImporterStepProps) => {
    counters: ImportCounters;
    lastError: string;
};
declare const _default: React.MemoExoticComponent<(props: CrudImporterStepProps) => React.JSX.Element>;
export default _default;
