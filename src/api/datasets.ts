import { GalaxyApi } from "@/api/client";
import { rethrowSimple } from "@/utilities/simpleError";

/** Column value can be a string or number */
export type ColumnValueType = string | number;

export async function datasetsGetColumns(
    datasetId: string,
    columnList: string[],
): Promise<ColumnValueType[][] | undefined> {
    const params = new URLSearchParams({
        data_type: "raw_data",
        provider: "dataset-column",
        indeces: columnList.toString(),
    }).toString();

    try {
        const { data } = await GalaxyApi().GET(`/api/datasets/${datasetId}?${params}`);
        if (typeof data === "string") {
            throw new Error(`Dataset ${datasetId} has no column data: ${data}.`);
        }
        const columnLength = columnList.length;
        const rows = data?.data;
        if (!Array.isArray(rows) || rows.some((row) => !Array.isArray(row) || row.length < columnLength)) {
            throw new Error(`Dataset ${datasetId} returned incomplete column data.`);
        }
        const results: ColumnValueType[][] = Array.from({ length: columnLength }, () => []);
        for (const row of rows) {
            for (const j in row) {
                const index = Number(j);
                const value = row[j];
                // One entry per row per column, so the series stay aligned.
                if (value !== undefined && index < columnLength) {
                    results[index].push(value);
                }
            }
        }
        return results;
    } catch (e) {
        rethrowSimple(e);
    }
}

export function datasetsGetUrl(root: string, datasetId: string): string {
    return `${root}api/datasets/${datasetId}/display`;
}
