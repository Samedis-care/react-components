import type {
	FilterComboType,
	IFilterDef,
} from "../standalone/DataGrid/Content/FilterEntry";
import type {
	DataGridRowData,
	IDataGridColumnDef,
	IDataGridLoadDataParameters,
} from "../standalone/DataGrid/DataGrid";

/**
 * Applies the given filters, sort and offset-based pagination settings to the given data.
 * @param rowData The data to filter, sort and paginate
 * @param params The filter, sort and pagination settings
 * @param columnDef Metadata about the columns
 * @returns An array containing the filtered, sorted and paginated data in the first slot
 *          and the total amount of filtered rows before pagination in the second slot
 * @remarks A column filter's chain (nextFilter) ends before its first condition
 *          without a value1, as in the DataGrid's own query
 *          (IDataGridLoadDataParameters.fieldFilter), so a filter whose first
 *          condition has none filters nothing. The empty and notEmpty conditions
 *          carry their type as value1, as the DataGrid's filter popup sets them.
 *          The number conditions (lessThan, lessThanOrEqual, greaterThan,
 *          greaterThanOrEqual, inRange, and equals and notEqual on a number
 *          column) compare decimal numbers, the values and the filter's value1
 *          and value2 read with parseFloat: "Greater than 2.5" keeps 2.7.
 */
export const filterSortPaginate2 = (
	rowData: DataGridRowData[],
	params: Omit<IDataGridLoadDataParameters, "page" | "rows"> & {
		offset: number;
		rows: number;
	},
	columnDef: IDataGridColumnDef[],
): [DataGridRowData[], number] => {
	const { offset, rows: amountRows, quickFilter, fieldFilter, sort } = params;
	// quickfilter
	if (quickFilter) {
		rowData = rowData.filter((row) => {
			for (const key in row) {
				if (!Object.prototype.hasOwnProperty.call(row, key)) continue;
				const value = row[key];
				if (
					value != null &&
					// eslint-disable-next-line @typescript-eslint/no-base-to-string
					value.toString().toLowerCase().includes(quickFilter.toLowerCase())
				) {
					return true;
				}
			}
			return false;
		});
	}

	// field filter
	for (const filterField in fieldFilter) {
		if (!Object.prototype.hasOwnProperty.call(fieldFilter, filterField)) {
			continue;
		}
		let filter: IFilterDef | undefined = fieldFilter[filterField];
		const column = columnDef.find((e) => e.field === filterField);
		if (!column) throw new Error("Non-null assertion failed");

		let lastNextFilterType: FilterComboType | undefined = undefined;
		let finalExpr: (value: string) => boolean = () => true;
		// a condition without value1 has no effect and ends the chain, as in the
		// DataGrid's query (normalizeFilterDef)
		while (filter?.value1) {
			const value1 = filter.value1.toLowerCase();
			const value2 = filter.value2.toLowerCase();
			// the number conditions compare decimal numbers, read with parseFloat
			const number1 = parseFloat(value1);
			const number2 = parseFloat(value2);
			let exprFn: (value: string) => boolean;
			switch (filter.type) {
				case "contains":
					exprFn = (value: string) => value.includes(value1);
					break;
				case "notContains":
					exprFn = (value: string) => !value.includes(value1);
					break;
				case "equals":
					if (column.type === "number") {
						exprFn = (value: string) => parseFloat(value) === number1;
					} else {
						exprFn = (value: string) => value === value1;
					}
					break;
				case "notEqual":
					if (column.type === "number") {
						exprFn = (value: string) => parseFloat(value) !== number1;
					} else {
						exprFn = (value: string) => value !== value1;
					}
					break;
				case "notEmpty":
					exprFn = (value: string) => value !== "";
					break;
				case "empty":
					exprFn = (value: string) => value === "";
					break;
				case "startsWith":
					exprFn = (value: string) => value.startsWith(value1);
					break;
				case "endsWith":
					exprFn = (value: string) => value.endsWith(value1);
					break;
				case "lessThan":
					exprFn = (value: string) => parseFloat(value) < number1;
					break;
				case "lessThanOrEqual":
					exprFn = (value: string) => parseFloat(value) <= number1;
					break;
				case "greaterThan":
					exprFn = (value: string) => parseFloat(value) > number1;
					break;
				case "greaterThanOrEqual":
					exprFn = (value: string) => parseFloat(value) >= number1;
					break;
				case "inRange":
					exprFn = (value: string) => {
						const number = parseFloat(value);
						return number >= number1 && number <= number2;
					};
					break;
				case "inSet":
					exprFn = (value: string) => value1.split(",").includes(value);
					break;
				case "notInSet":
					exprFn = (value: string) => !value1.split(",").includes(value);
					break;
				default:
					throw new Error("Unsupported filterType");
			}

			if (!lastNextFilterType) {
				finalExpr = exprFn;
			} else {
				const prevExpr = finalExpr;
				if (lastNextFilterType === "and") {
					finalExpr = (value: string) => prevExpr(value) && exprFn(value);
				} else if (lastNextFilterType === "or") {
					finalExpr = (value: string) => prevExpr(value) || exprFn(value);
				} else {
					throw new Error("Unsupported nextFilterType");
				}
			}
			lastNextFilterType = filter.nextFilterType;
			filter = filter.nextFilter;
		}

		rowData = rowData.filter((row) => {
			let rawValue = row[filterField];
			if (!rawValue) rawValue = "";
			// eslint-disable-next-line @typescript-eslint/no-base-to-string
			const value = rawValue.toString().toLowerCase();
			try {
				return finalExpr(value);
			} catch (e) {
				// eslint-disable-next-line no-console
				console.error("[Components-Care] [DataGrid] Filter error:", e);
				return false;
			}
		});
	}

	// sort
	rowData.sort((a, b) => {
		for (const sorter of sort) {
			const valA = a[sorter.field];
			const valB = b[sorter.field];
			let res = 0;
			if (typeof valA === "number" && typeof valB === "number") {
				res = valA - valB;
			} else if (valA && valB) {
				// eslint-disable-next-line @typescript-eslint/no-base-to-string
				const av = valA.toString();
				// eslint-disable-next-line @typescript-eslint/no-base-to-string
				const bv = valB.toString();
				res = av.localeCompare(bv);
			} else {
				if (!valA && !valB) res = 0;
				else if (!valA) res = -1;
				else if (!valB) res = 1;
			}
			res *= sorter.direction;
			if (res) return res;
		}
		return 0;
	});

	// pagination
	const filteredRows = rowData.length;
	return [[...rowData].splice(offset, amountRows), filteredRows];
};

/**
 * Applies the given filters, sort and pagination settings to the given data
 * @param rowData The data to filter, sort and paginate
 * @param params The filter, sort and pagination settings
 * @param columnDef Metadata about the columns
 * @returns An array containing the filtered, sorted and paginated data in the first slot
 *          and the total amount of filtered rows before pagination in the second slot
 * @remarks The column filters are read as in filterSortPaginate2: a chain ends
 *          before its first condition without a value1, and the number
 *          conditions compare decimal numbers.
 */
const filterSortPaginate = (
	rowData: DataGridRowData[],
	params: IDataGridLoadDataParameters,
	columnDef: IDataGridColumnDef[],
): [DataGridRowData[], number] => {
	const offset = (params.page - 1) * params.rows;
	return filterSortPaginate2(rowData, { ...params, offset }, columnDef);
};

export default filterSortPaginate;
