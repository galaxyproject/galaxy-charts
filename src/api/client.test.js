import { describe, it, expect, vi, beforeEach } from "vitest";

vi.stubGlobal("fetch", vi.fn());

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe("GalaxyApi queue behavior", () => {
    let GalaxyApi;

    beforeEach(async () => {
        // Reset fetch mock for each test
        fetch.mockReset();

        // Inline mock setup before import
        vi.doMock("@/store/configStore", () => {
            return {
                useConfigStore: () => ({
                    getRoot: () => "https://api.example.com/",
                    getCredentials: () => "include",
                }),
            };
        });

        // Now dynamically import GalaxyApi *after* the mock is in place
        GalaxyApi = (await import("./client")).GalaxyApi;
    });

    it("should queue requests and process them one at a time", async () => {
        const log = [];
        fetch.mockImplementation(async (url, options) => {
            log.push(`start-${options.method}`);
            await delay(50);
            log.push(`end-${options.method}`);
            return {
                ok: true,
                json: async () => ({ success: true }),
            };
        });
        const api = GalaxyApi();
        const results = await Promise.all([
            api.GET("/one"),
            api.POST("/two", { foo: "bar" }),
            api.PUT("/three", { id: 3 }),
        ]);
        expect(results[0].data.success).toBe(true);
        expect(results[1].data.success).toBe(true);
        expect(results[2].data.success).toBe(true);
        expect(log).toEqual(["start-GET", "end-GET", "start-POST", "end-POST", "start-PUT", "end-PUT"]);
    });

    it("should propagate fetch errors to consumer", async () => {
        fetch.mockImplementation(async () => {
            throw new Error("Network failed");
        });
        const api = GalaxyApi();
        await expect(api.GET("/fail")).rejects.toThrow("Network failed");
    });

    it("should propagate Galaxy's error message to consumer", async () => {
        fetch.mockImplementation(async () => {
            return new Response(JSON.stringify({ err_msg: "Provided API key is not valid.", err_code: 401001 }), {
                status: 401,
                statusText: "Unauthorized",
            });
        });
        const api = GalaxyApi();
        await expect(api.POST("/fail", {})).rejects.toThrow("Provided API key is not valid.");
    });

    it("should propagate the HTTP status when the error has no message", async () => {
        fetch.mockImplementation(async () => {
            return new Response("<html>Bad Gateway</html>", { status: 502, statusText: "Bad Gateway" });
        });
        const api = GalaxyApi();
        await expect(api.GET("/fail")).rejects.toThrow("Bad Gateway (502)");
    });

    it("names the HTTP status when the response has no status text", async () => {
        fetch.mockImplementation(async () => {
            return new Response("<html>Bad Gateway</html>", { status: 502 });
        });
        const api = GalaxyApi();
        await expect(api.GET("/fail")).rejects.toThrow(/^Request failed \(502\)$/);
    });
});
