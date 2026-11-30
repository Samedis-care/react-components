import { ModelRecord, ModelUnknown } from "../../../backend-integration";
import { CrudImporterState } from "./index";
/**
 * One row of the worksheet, converted by convertImportRow
 */
export interface ConvertedImportRow {
    /**
     * The model record of the row: the record step 3 validates and step 4 writes. Every
     * conversion result except `undefined`, dotted field names nested.
     */
    record: ModelRecord<ModelUnknown>;
    /**
     * The importable fields whose conversion's result is `undefined`, left out of record: a
     * row that updates a record keeps their stored values, a row that creates one is
     * validated with them empty (see getImportCreateValues)
     */
    unset: string[];
}
/**
 * Converts one row of the uploaded worksheet into the model record of the import: the
 * record step 3 validates and step 4 writes.
 *
 * Runs the conversion of every importable field (isFieldImportable) once and passes its
 * result through normalizeImportValue. A result of `undefined` is left out of the record
 * and its field listed in unset; a field without a conversion is left out too, but not
 * listed. Every other result is kept, `null`, `""`, `0` and `false` included. Dotted field
 * names ("contact.email") are written nested.
 * @param model The model to import into
 * @param conversionScripts The conversion per field name
 * @param row The row of the worksheet
 * @returns The model record and the fields whose conversion found no value
 * @throws The error of a conversion that throws
 */
declare const convertImportRow: (model: ModelUnknown, conversionScripts: CrudImporterState["conversionScripts"], row: CrudImporterState["data"][number]) => ConvertedImportRow;
/**
 * Whether a row creates a record whatever the backend holds: the import has no update key
 * (CrudImportProps.updateKey), or the row's record has no value for it (`undefined`,
 * `null` or `""`). Step 4 looks every other row up by its update key value: it updates the
 * record that has it, and creates one only when none does.
 * @param updateKey The update key of the import
 * @param record The record of the row (ConvertedImportRow.record)
 */
export declare const isImportCreate: (updateKey: string | undefined, record: ModelRecord<ModelUnknown>) => boolean;
/**
 * The values a row that creates a record is validated with: its record, and each field of
 * unset that the create form asks for (create visibility not disabled) with the value its
 * type gives a new record (the type's getDefaultValue: `""` for text, `null` for a nullable
 * type, `[]` for a multi-select, an enum's default value). Model.validate skips a field
 * without a value, so this way a required field the row has no value for is refused, as
 * the create form refuses it left empty. The import still leaves these fields out of the
 * record it writes.
 * @param model The model to import into
 * @param row The converted row
 * @returns A copy of the record with the empty values added
 */
export declare const getImportCreateValues: (model: ModelUnknown, row: ConvertedImportRow) => ModelRecord<ModelUnknown>;
export default convertImportRow;
