import { describe, it, expect, vi, beforeEach } from "vitest";
import { isProxy } from "vue";
import { useColumnsStore } from "@/store/columnsStore";
import { datasetsGetColumns } from "@/api/datasets";

vi.mock("@/api/datasets", () => ({
    datasetsGetColumns: vi.fn(),
}));

describe("useColumnsStore", () => {
    let store;

    beforeEach(() => {
        vi.clearAllMocks();
        store = useColumnsStore();
    });

    describe("checkColumns", () => {
        it("should return true for valid tracks", () => {
            const tracks = [{ x: "0", y: "1" }];
            const keys = ["x", "y"];
            expect(store.checkColumns(tracks, keys)).toBe(true);
        });

        it("should return false if a track is missing a key", () => {
            const tracks = [{ x: "0" }];
            const keys = ["x", "y"];
            expect(store.checkColumns(tracks, keys)).toBe(false);
        });

        it("should return false if a key has an empty string", () => {
            const tracks = [{ x: "0", y: "" }];
            const keys = ["x", "y"];
            expect(store.checkColumns(tracks, keys)).toBe(false);
        });

        it("should return false if a key is undefined", () => {
            const tracks = [{ x: "0", y: undefined }];
            const keys = ["x", "y"];
            expect(store.checkColumns(tracks, keys)).toBe(false);
        });

        it("should return true for multiple valid tracks", () => {
            const tracks = [
                { x: "0", y: "1" },
                { x: "2", y: "3" },
            ];
            const keys = ["x", "y"];
            expect(store.checkColumns(tracks, keys)).toBe(true);
        });
    });

    describe("getColumns", () => {
        it("should return unique column names from tracks", () => {
            const tracks = [
                { x: "col1", y: "col2" },
                { x: "col3", y: "col4" },
            ];
            const keys = ["x", "y"];
            expect(store.getColumns(tracks, keys)).toEqual(["col1", "col2", "col3", "col4"]);
        });

        it("should ignore duplicate column names", () => {
            const tracks = [
                { x: "col1", y: "col2" },
                { x: "col1", y: "col2" },
            ];
            const keys = ["x", "y"];
            expect(store.getColumns(tracks, keys)).toEqual(["col1", "col2"]);
        });

        it("should ignore columns that match SPECIAL_KEYS", () => {
            const tracks = [{ x: "auto", y: "col1" }, { x: "col2" }];
            const keys = ["x", "y"];
            expect(store.getColumns(tracks, keys)).toEqual(["col1", "col2"]); // "auto" is filtered out
        });

        it("should return an empty array when tracks are empty", () => {
            const tracks = [];
            const keys = ["x", "y"];
            expect(store.getColumns(tracks, keys)).toEqual([]);
        });

        it("should return an empty array when no keys are provided", () => {
            const tracks = [{ x: "col1" }, { y: "col2" }];
            const keys = [];
            expect(store.getColumns(tracks, keys)).toEqual([]);
        });

        it("should return an empty array when no valid columns exist", () => {
            const tracks = [{ x: "auto", y: "auto" }];
            const keys = ["x", "y"];
            expect(store.getColumns(tracks, keys)).toEqual([]);
        });

        it("should handle cases where tracks contain undefined values", () => {
            const tracks = [{ x: "col1", y: undefined }, { x: "col2" }];
            const keys = ["x", "y"];
            expect(store.getColumns(tracks, keys)).toEqual(["col1", "col2"]);
        });
    });

    it("should return formatted column data when all columns are available", async () => {
        const datasetId = "dataset1";
        const tracks = [
            { x: "0", y: "1" },
            { x: "1", y: "0" },
        ];
        const keys = ["x", "y"];
        datasetsGetColumns.mockResolvedValue([
            ["Alanine", "Arginine", "Asparagine"],
            [0.61, 0.6, 0.06],
        ]);
        const result = await store.fetchColumns(datasetId, tracks, keys);
        expect(datasetsGetColumns).toHaveBeenCalledWith(datasetId, ["0", "1"]);
        expect(result).toEqual([
            { x: ["Alanine", "Arginine", "Asparagine"], y: [0.61, 0.6, 0.06] },
            { x: [0.61, 0.6, 0.06], y: ["Alanine", "Arginine", "Asparagine"] },
        ]);
    });

    it("hands out the fetched arrays without reactive proxies", async () => {
        datasetsGetColumns.mockResolvedValueOnce([[1, 2, 3]]);
        const [{ x }] = await store.fetchColumns("plain", [{ x: "0" }], ["x"]);
        expect(isProxy(x)).toBe(false);
        expect(x).toEqual([1, 2, 3]);
    });

    it("caches nothing for a dataset that cannot provide columns yet", async () => {
        const tracks = [{ x: "0" }];
        datasetsGetColumns.mockRejectedValueOnce(new Error("Dataset not-ready has no column data: pending."));
        await expect(store.fetchColumns("not-ready", tracks, ["x"])).rejects.toThrow("pending");
        datasetsGetColumns.mockResolvedValueOnce([[1, 2]]);
        expect(await store.fetchColumns("not-ready", tracks, ["x"])).toEqual([{ x: [1, 2] }]);
        expect(datasetsGetColumns).toHaveBeenCalledTimes(2);
    });

    it("should return an empty array when tracks are empty", async () => {
        const datasetId = "dataset1";
        const tracks = [];
        const keys = ["x", "y"];
        const result = await store.fetchColumns(datasetId, tracks, keys);
        expect(result).toEqual([]);
        expect(datasetsGetColumns).not.toHaveBeenCalled();
    });

    it("names the keys that are not set on every track", () => {
        const tracks = [{ x: "0", y: "1" }, { x: "0" }];
        expect(store.missingColumns(tracks, ["x", "y"])).toEqual(["y"]);
        expect(store.missingColumns(tracks, ["x"])).toEqual([]);
        expect(store.checkColumns(tracks, ["x", "y"])).toBe(false);
    });

    it("says why nothing was returned instead of looking like an empty dataset", async () => {
        const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
        const result = await store.fetchColumns("dataset1", [{ x: "0" }], ["x", "y"]);
        expect(result).toEqual([]);
        expect(debug.mock.calls.flat().join(" ")).toContain("y");
        debug.mockRestore();
    });

    it("should return an empty array when keys are empty", async () => {
        const datasetId = "dataset1";
        const tracks = [{ x: "0", y: "1" }];
        const keys = [];
        const result = await store.fetchColumns(datasetId, tracks, keys);
        expect(result).toEqual([]);
        expect(datasetsGetColumns).not.toHaveBeenCalled();
    });
});
