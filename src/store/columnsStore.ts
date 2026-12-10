import { datasetsGetColumns, type ColumnValueType } from "@/api/datasets";

const SPECIAL_KEYS = ["auto"];

// Define the structure for columns
const columns: Record<string, Record<string, Array<ColumnValueType>>> = {};

interface Track {
    [key: string]: string | undefined;
}

export function useColumnsStore() {
    /** Keys not set on every track. */
    function missingColumns(tracks: Track[], keys: string[]): string[] {
        return keys.filter(
            (key) => !tracks.every((track) => typeof track[key] === "string" && track[key].trim() !== ""),
        );
    }

    function checkColumns(tracks: Track[], keys: string[]) {
        return missingColumns(tracks, keys).length === 0;
    }

    function getColumns(tracks: Track[], keys: string[]): string[] {
        const columnsList: string[] = [];
        for (const track of tracks) {
            for (const key of keys) {
                const column = track[key];
                if (column && ![...columnsList, ...SPECIAL_KEYS].includes(column)) {
                    columnsList.push(column);
                }
            }
        }
        return columnsList;
    }

    async function fetchColumns(datasetId: string, tracks: Track[], keys: string[]): Promise<Record<string, any>[]> {
        if (keys.length > 0 && checkColumns(tracks, keys)) {
            columns[datasetId] = columns[datasetId] || {};
            const columnsAvailable = Object.keys(columns[datasetId]);
            const columnsList = getColumns(tracks, keys).filter((x) => !columnsAvailable.includes(x));
            if (columnsList.length > 0) {
                const columnsData = await datasetsGetColumns(datasetId, columnsList);
                if (columnsData) {
                    for (const [index, column] of columnsList.entries()) {
                        columns[datasetId][column] = columnsData[index];
                    }
                }
            }

            const results: Array<Record<string, Array<ColumnValueType>>> = [];
            tracks.forEach((track) => {
                const trackEntry: Record<string, Array<ColumnValueType>> = {};
                keys.forEach((key) => {
                    const column = track[key];
                    if (column && !SPECIAL_KEYS.includes(column)) {
                        trackEntry[key] = columns[datasetId][column];
                    }
                });
                results.push(trackEntry);
            });

            return results;
        } else {
            const missing = missingColumns(tracks, keys);
            if (missing.length > 0) {
                console.debug(`[charts] No columns to plot, unset on at least one track: ${missing.join(", ")}.`);
            }
            return [];
        }
    }

    return {
        checkColumns,
        fetchColumns,
        getColumns,
        missingColumns,
    };
}
