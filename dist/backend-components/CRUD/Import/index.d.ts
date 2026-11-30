import React, { Dispatch, SetStateAction } from "react";
import { ModelFieldDefinitionUnknown, ModelFieldNames, ModelUnknown } from "../../../backend-integration";
import { FileData } from "../../../standalone/FileUpload/Generic";
import { ValidationResult } from "../../Form";
/**
 * Converts one row of the uploaded worksheet into the value of one model field: an entry
 * of CrudImportProps.importConfig, or the script typed in step 2 of the unguided importer.
 *
 * For a date-only field (ModelDataTypeDate, ModelDataTypeDateNullable) return a Date: the
 * importer validates and writes the calendar day it names, at 12:00 UTC as the date
 * pickers do. A Date at exactly 00:00 or 12:00 UTC names its UTC date
 * (`new Date("2024-03-31")`, `toDateOnly(…)`), any other its local date
 * (`new Date(record.Born)` of a date cell, which arrives as local time without an offset,
 * `"2024-03-31T00:00:00"`). In UTC+12 local midnight is 12:00 UTC, so there use
 * `new Date(record.Born.slice(0, 10))`, which names the cell's day in every timezone.
 *
 * `undefined` leaves the field out of the record: a row that updates a record keeps the
 * stored value. A row that creates a record is validated with the field empty (its type's
 * default value: `""` for text, `null` for a nullable type, `[]` for a multi-select), so a
 * required field refuses the row; the field is still left out of the record written. A field
 * the create form doesn't show (create visibility disabled) is not validated then. Which
 * rows create: see CrudImportProps.updateKey.
 *
 * Every other result, `null`, `""`, `0` and `false` included, is validated in step 3
 * (Validation & Review) and written in step 4 (Import data). Each of the two steps calls the
 * function once per row.
 */
export type ConversionScriptFn = (record: Record<string, unknown>) => unknown;
export interface CrudImportProps<M extends ModelUnknown> {
    /**
     * The model to import for
     */
    model: M;
    /**
     * The importer config
     * Record<Field, JavaScript>
     * @remarks Disables step 2
     */
    importConfig?: Partial<Record<ModelFieldNames<M>, ConversionScriptFn>>;
    /**
     * The field used to determine an ID of an existing record for purpose of updating that existing record
     * instead of creating a new record.
     * @remarks Without it every row creates a record. With it a row without a value for it
     *          (`undefined`, `null` or `""`) creates a record; a row with a value updates the
     *          record that has it, and creates one when none does. The review (step 3) doesn't
     *          look records up, so it validates the fields such a row has no value for (see
     *          ConversionScriptFn) in step 4, once the row creates: a row that lacks a
     *          required value fails there and is not written.
     */
    updateKey?: ModelFieldNames<M>;
    /**
     * Additional filter parameter for backend index calls
     */
    updateKeyAdditionalFilters?: Record<string, unknown>;
    /**
     * How-to information
     */
    howTo?: (string | React.ReactNode)[];
    /**
     * Additional validation callback for imported records
     * @param record The model record the row is written as: every conversion result
     *        except `undefined` (see ConversionScriptFn), dotted fields nested
     * @returns Validation errors
     */
    validate?: (record: Record<string, unknown>) => Promise<ValidationResult> | ValidationResult;
    /**
     * Guided version
     */
    guided: boolean;
}
export declare const IMPORT_STEPS: string[];
interface ConversionScript {
    script?: string;
    scriptFn: ConversionScriptFn;
    status: "pending" | "okay" | "error";
    error: Error | null;
}
export interface CrudImporterState {
    files: FileData[];
    data: Record<string, unknown>[];
    conversionScripts: Record<string, ConversionScript>;
    validationPassed: boolean;
    importDone: boolean;
}
export interface CrudImporterStepProps {
    model: ModelUnknown;
    updateKey: string | undefined;
    additionalUpdateKeyFilters: Record<string, unknown> | undefined;
    hasImportConfig: boolean;
    validate: undefined | ((record: Record<string, unknown>) => Promise<ValidationResult> | ValidationResult);
    state: CrudImporterState;
    setState: Dispatch<SetStateAction<CrudImporterState>>;
}
export declare const isFieldImportable: (name: string, field: ModelFieldDefinitionUnknown) => boolean;
export declare const useCrudImportLogic: <M extends ModelUnknown>(props: CrudImportProps<M>) => {
    guided: false | Partial<Record<ModelFieldNames<M>, ConversionScriptFn>> | undefined;
    activeStep: number;
    state: CrudImporterState;
    setState: React.Dispatch<React.SetStateAction<CrudImporterState>>;
    hasImportConfig: boolean;
    next: () => void;
    prev: () => void;
    finish: () => void;
    /**
     * For the element that holds the current step, which takes the keyboard focus when a
     * step change disables the focused Back or Next (Back on the first step, Next until the
     * review passed, Finish until the import is done). Give it `tabIndex={-1}`,
     * `role="group"` and name it by the step's heading (`aria-labelledby` the element
     * with stepHeading), so screen readers announce the step. Once that Next or Finish is
     * enabled again, and the focus is still on the step, it gets the focus back. A focused
     * button that stays enabled keeps the focus, and stepAnnouncement announces the step.
     * Without the ref, focus is left to the browser.
     */
    stepRef: React.RefObject<HTMLDivElement | null>;
    /**
     * The translation keys of the steps the stepper shows, in order: IMPORT_STEPS, without
     * Connect data (`IMPORT_STEPS[1]`) in the guided wizard
     */
    steps: string[];
    /**
     * The position of the current step in `steps`, from 0: the stepper's `activeStep`.
     * Mark that step with `aria-current="step"`, and the steps before it as completed in
     * text screen readers read (`backend-components.crud.import.step_completed`): the
     * stepper shows both only to the eye (by color, and a check icon hidden from assistive
     * technology).
     */
    stepIndex: number;
    /**
     * The heading of the current step, translated: "Step 2 of 4: Connect data", the number
     * and count of the steps the stepper shows. Render it as the step's heading (an `h2`
     * in CrudImport, visually hidden: the stepper shows the step), and name the step's
     * element (stepRef) by it.
     */
    stepHeading: string;
    /**
     * The text of a status message (`role="status"`) that announces a step change which
     * leaves the keyboard focus on the pressed Back or Next: stepHeading of the new step.
     * Empty when the wizard opens, and when the step took the focus (screen readers read
     * its name then). Render the status region all the time, also while it is empty, so
     * screen readers notice when the text changes.
     */
    stepAnnouncement: string;
};
declare const CrudImport: <M extends ModelUnknown>(props: CrudImportProps<M>) => React.JSX.Element;
declare const _default: typeof CrudImport;
export default _default;
export type CrudImportType = typeof CrudImport;
