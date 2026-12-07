import type { DatasetPayloadType } from "@/schema/inputOptions";

interface Column {
    label: string;
    value: string;
}

function matchesType(type: string | undefined, isText: boolean, isNumber: boolean): boolean {
    return (isNumber && ["int", "float"].includes(type ?? "")) || (isText && type === "str") || (!isNumber && !isText);
}

export function parseColumns(
    dataset: DatasetPayloadType,
    isAuto: boolean,
    isText: boolean,
    isNumber: boolean,
): Array<Column> {
    const columns: Array<Column> = [];

    if (isAuto) {
        columns.push({ label: "Column: Default", value: "auto" });
    }

    const meta = dataset.metadata_column_types ?? {};
    for (const key in meta) {
        if (matchesType(meta[key], isText, isNumber)) {
            columns.push({ label: "Column: " + (parseInt(key) + 1), value: key });
        }
    }

    return columns;
}

/** Fields by name, from column metadata or else property metadata, filtered by type like `parseColumns`. */
export function parseFields(dataset: DatasetPayloadType, isText: boolean, isNumber: boolean): Array<Column> {
    const hasColumns = Array.isArray(dataset.metadata_column_names);
    const names = (hasColumns ? dataset.metadata_column_names : dataset.metadata_property_names) ?? [];
    const types: Record<number, string> =
        (hasColumns ? dataset.metadata_column_types : dataset.metadata_property_types) ?? {};
    return names.flatMap((name, index) =>
        matchesType(types[index], isText, isNumber) ? [{ label: name, value: name }] : [],
    );
}
