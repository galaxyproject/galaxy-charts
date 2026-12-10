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
        if (data.data && data.data.length > 0) {
            const columnLength = columnList.length;
            const results: ColumnValueType[][] = Array.from({ length: columnLength }, () => []);
            for (const row of data.data) {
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
        } else {
            return [];
        }
    } catch (e) {
        rethrowSimple(e);
    }
}

export function datasetsGetUrl(root: string, datasetId: string): string {
    return `${root}api/datasets/${datasetId}/display`;
}
