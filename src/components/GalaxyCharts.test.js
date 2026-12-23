import { describe, test, expect, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";

import * as visualizations from "@/api/visualizations";
import ChartsLogo from "@/components/ChartsLogo.vue";
import SideButton from "@/components/SideButton.vue";
import SidePanel from "@/components/SidePanel.vue";
import Target from "@/components/GalaxyCharts.vue";

const VIEWPORT = ".grid-cols-\\[1fr_20rem\\]";
function mountTarget({ collapse, incoming }) {
    return mount(Target, {
        props: { collapse, incoming },
        slots: {
            default: `<template #default="{ datasetId, datasetUrl, root, settings, specs, tracks }">
                <pre>{{ datasetId }}</pre>
                <pre>{{ datasetUrl }}</pre>
                <pre>{{ root }}</pre>
                <pre>{{ settings }}</pre>
                <pre>{{ specs }}</pre>
                <pre>{{ tracks }}</pre>
            </template>`,
        },
    });
}

describe("build user interface", () => {
    test("Load user interface only dataset id", async () => {
        const incoming = {
            visualization_config: { dataset_id: "MY_DATASET_ID" },
        };
        const wrapper = mountTarget({ collapse: false, incoming });
        await wrapper.vm.$nextTick();
        const elements = wrapper.findAll("pre");
        const values = ["MY_DATASET_ID", "/api/datasets/MY_DATASET_ID/display", "/", "{}", "{}", "[]"];
        values.forEach((x, index) => expect(elements[index].text()).toEqual(x));
        expect(wrapper.findComponent(SidePanel).exists()).toBe(false);
    });

    test("Load user interface", async () => {
        const incoming = {
            root: "ROOT",
            visualization_config: {
                dataset_id: "MY_DATASET_ID",
                settings: { settings: "SETTINGS" },
                tracks: [{ track: "TRACK" }, { track: "TRACK" }],
            },
            visualization_plugin: {
                specs: { spec: "SPECS" },
                settings: [{}],
            },
        };
        const wrapper = mountTarget({ collapse: false, incoming });
        await wrapper.vm.$nextTick();
        const elements = wrapper.findAll("pre");
        const values = [
            "MY_DATASET_ID",
            "ROOTapi/datasets/MY_DATASET_ID/display",
            "ROOT",
            '{"settings":"SETTINGS"}',
            '{"spec":"SPECS"}',
            '[{"track":"TRACK"},{"track":"TRACK"}]',
        ];
        values.forEach((x, index) => expect(elements[index].text().replace(/\s+/g, "")).toEqual(x));
        expect(wrapper.findComponent(ChartsLogo).exists()).toBeTruthy();
    });

    test("datasetUrl fallback to constructed URL", async () => {
        const incoming = {
            visualization_config: { dataset_id: "XYZ123" },
        };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.html()).toContain("/api/datasets/XYZ123/display");
    });

    test("computed logoUrl is constructed from root and logo", async () => {
        const incoming = {
            root: "/ROOT",
            visualization_plugin: { logo: "/static/logo.svg" },
            visualization_config: {},
        };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.logoUrl).toBe("/ROOT/static/logo.svg");
    });

    test("postMessage failure is caught and sets errorMessage", async () => {
        const incoming = { visualization_config: {} };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        window.postMessage = () => {
            throw new Error("Boom");
        };
        wrapper.vm["postMessage"]();
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.errorMessage).toContain("Failed to postMessage");
    });

    describe("whether the state is saved", () => {
        const incoming = {
            visualization_config: { dataset_id: "DATASET_1", settings: { locus: "chr1:1-100" } },
            visualization_id: "vis-1",
            visualization_plugin: { name: "igv" },
            visualization_title: "My view",
        };

        async function opened() {
            const wrapper = mountTarget({ incoming });
            await flushPromises();
            const posted = [];
            window.postMessage = (message) => posted.push(message);
            const saved = () => posted.map((m) => m.visualization_saved);
            return { wrapper, saved };
        }

        test("an update that changes nothing is not unsaved work", async () => {
            const { wrapper, saved } = await opened();
            wrapper.vm["update"]({ settings: { locus: "chr1:1-100" } });
            expect(saved()).toEqual([true]);
        });

        test("a change is unsaved until it is undone", async () => {
            const { wrapper, saved } = await opened();
            wrapper.vm["update"]({ settings: { locus: "chr2:1-100" } });
            wrapper.vm["update"]({ settings: { locus: "chr1:1-100" } });
            expect(saved()).toEqual([false, true]);
        });

        test("an update is a change unless it is silent", async () => {
            const { wrapper, saved } = await opened();
            wrapper.vm["update"]({ settings: { locus: "chr2:1-100" }, silent: false });
            wrapper.vm["update"]({ settings: { locus: "chr1:1-100" } });
            wrapper.vm["update"]({ settings: { locus: "chr3:1-100" } });
            expect(saved()).toEqual([false, true, false]);
        });

        test("a silent update keeps a clean visualization saved and becomes its saved state", async () => {
            const { wrapper, saved } = await opened();
            wrapper.vm["update"]({ settings: { locus: "chr2:1-100" }, silent: true });
            wrapper.vm["update"]({ settings: { locus: "chr3:1-100" } });
            wrapper.vm["update"]({ settings: { locus: "chr2:1-100" } });
            expect(saved()).toEqual([true, false, true]);
        });

        test("a silent update leaves unsaved changes unsaved", async () => {
            const { wrapper, saved } = await opened();
            wrapper.vm["update"]({ settings: { locus: "chr2:1-100" } });
            wrapper.vm["update"]({ tracks: [{ name: "Track" }], silent: true });
            wrapper.vm["update"]({ settings: { locus: "chr1:1-100" } });
            expect(saved()).toEqual([false, false, false]);
        });

        test("an update posts its whole configuration once", async () => {
            const { wrapper } = await opened();
            const posted = [];
            window.postMessage = (message) => posted.push(message);
            wrapper.vm["update"]({ settings: { locus: "chr2:1-100" }, tracks: [{ name: "Track" }], silent: true });
            wrapper.vm["update"]({ collapse: true, silent: true });
            expect(posted).toHaveLength(1);
            expect(posted[0].visualization_saved).toBe(true);
            expect(posted[0].visualization_config).toMatchObject({
                settings: { locus: "chr2:1-100" },
                tracks: [{ name: "Track" }],
            });
        });

        test("a rename is a change", async () => {
            const { wrapper, saved } = await opened();
            wrapper.vm["updateVisualizationTitle"]("Renamed");
            expect(saved()).toEqual([false]);
        });

        test("a save makes the current state the saved one", async () => {
            const { wrapper, saved } = await opened();
            vi.spyOn(visualizations, "visualizationsSave").mockResolvedValueOnce(undefined);
            await wrapper.vm["save"]({ settings: { locus: "chr2:1-100" } });
            wrapper.vm["update"]({ settings: { locus: "chr2:1-100" } });
            wrapper.vm["update"]({ settings: { locus: "chr1:1-100" } });
            expect(saved()).toEqual([false, true, true, false]);
        });

        test("a failed save leaves the work unsaved", async () => {
            const { wrapper, saved } = await opened();
            vi.spyOn(visualizations, "visualizationsSave").mockRejectedValueOnce(new Error("fail"));
            await wrapper.vm["save"]({ settings: { locus: "chr2:1-100" } });
            expect(saved()).toEqual([false]);
        });
    });

    test("posts to the origin the host declared, not to any parent", async () => {
        const incoming = {
            root: "https://galaxy.example/galaxy/",
            visualization_config: { dataset_id: "DATASET_1" },
        };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();

        const targets = [];
        const originalParent = Object.getOwnPropertyDescriptor(window, "parent");
        Object.defineProperty(window, "parent", {
            value: { postMessage: (message, origin) => targets.push(origin) },
            configurable: true,
        });
        wrapper.vm["postMessage"]();
        if (originalParent) {
            Object.defineProperty(window, "parent", originalParent);
        }

        expect(targets).toEqual(["https://galaxy.example"]);
    });

    test("a root carrying no origin falls back to any parent", async () => {
        const wrapper = mountTarget({ incoming: { root: "/", visualization_config: {} } });
        await wrapper.vm.$nextTick();

        const targets = [];
        const originalParent = Object.getOwnPropertyDescriptor(window, "parent");
        Object.defineProperty(window, "parent", {
            value: { postMessage: (message, origin) => targets.push(origin) },
            configurable: true,
        });
        wrapper.vm["postMessage"]();
        if (originalParent) {
            Object.defineProperty(window, "parent", originalParent);
        }

        expect(targets).toEqual(["*"]);
    });

    test("posts to the host window rather than its own", async () => {
        const incoming = { visualization_config: {} };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();

        const host = [];
        const own = [];
        const originalParent = Object.getOwnPropertyDescriptor(window, "parent");
        const originalPost = window.postMessage;
        Object.defineProperty(window, "parent", {
            value: { postMessage: (message) => host.push(message) },
            configurable: true,
        });
        window.postMessage = (message) => own.push(message);

        wrapper.vm["postMessage"]();
        await wrapper.vm.$nextTick();

        window.postMessage = originalPost;
        if (originalParent) {
            Object.defineProperty(window, "parent", originalParent);
        }

        expect(host).toHaveLength(1);
        expect(host[0].from).toBe("galaxy-visualization");
        expect(own).toHaveLength(0);
    });

    test("a later successful save clears the previous error", async () => {
        const incoming = {
            visualization_config: { dataset_id: "DATASET_1" },
            visualization_id: "vis-1",
            visualization_plugin: {},
        };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        vi.spyOn(visualizations, "visualizationsSave").mockRejectedValueOnce(new Error("fail"));
        await wrapper.vm["save"]();
        expect(wrapper.vm.errorMessage).toContain("Failed to save");
        vi.spyOn(visualizations, "visualizationsSave").mockResolvedValueOnce(undefined);
        await wrapper.vm["save"]();
        expect(wrapper.vm.errorMessage).toBe("");
    });

    test("save failure sets error message", async () => {
        const incoming = { visualization_config: {}, visualization_plugin: {} };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        vi.spyOn(visualizations, "visualizationsSave").mockRejectedValueOnce(new Error("fail"));
        await wrapper.vm["save"]({});
        expect(wrapper.vm.errorMessage).toBe("Failed to save: fail");
    });

    test("an error overlays the visualization, leaving the layout and the panel in place", async () => {
        const incoming = {
            visualization_config: { dataset_id: "MY_DATASET_ID" },
            visualization_plugin: { settings: [{ name: "color", type: "text" }] },
        };
        const wrapper = mountTarget({ incoming });
        await flushPromises();
        vi.spyOn(visualizations, "visualizationsSave").mockRejectedValueOnce(new Error("fail"));
        await wrapper.vm["save"]({});
        await wrapper.vm.$nextTick();
        const root = wrapper.find(".h-screen");
        const overlay = wrapper.find(".n-alert").element.closest(".absolute");
        expect(root.classes()).toContain("relative");
        expect(overlay.parentElement).toBe(root.element);
        expect([...overlay.classList]).toEqual(
            expect.arrayContaining(["absolute", "top-0", "left-0", "right-[20rem]"]),
        );
        expect(wrapper.find(".grid").classes()).toEqual(expect.arrayContaining(["flex-1", "min-h-0"]));
        await wrapper.find(".n-alert .n-base-close").trigger("click");
        expect(wrapper.vm.errorMessage).toBe("");
    });

    test("onToggle switches currentCollapse state", async () => {
        const wrapper = mountTarget({ incoming: { visualization_config: {} } });
        await wrapper.vm.$nextTick();
        const original = wrapper.vm.currentCollapse;
        await wrapper.vm["onToggle"]();
        expect(wrapper.vm.currentCollapse).toBe(!original);
    });

    test("update merges settings correctly", async () => {
        const wrapper = mountTarget({ incoming: { visualization_config: {} } });
        await wrapper.vm.$nextTick();
        wrapper.vm.settingValues = { foo: "bar" };
        wrapper.vm["update"]({ settings: { baz: "qux" } });
        expect(wrapper.vm.settingValues).toEqual({ foo: "bar", baz: "qux" });
    });

    test("a save that creates records the new id and reports it as a create", async () => {
        const wrapper = mountTarget({ incoming: { visualization_config: {} } });
        await wrapper.vm.$nextTick();
        vi.spyOn(visualizations, "visualizationsSave").mockResolvedValueOnce("NEW_ID");
        expect(await wrapper.vm["save"]()).toEqual({ status: "created" });
        expect(wrapper.vm.currentVisualizationId).toBe("NEW_ID");
    });

    test("a create that yields no id is reported as an error", async () => {
        const wrapper = mountTarget({ incoming: { visualization_config: {} } });
        await wrapper.vm.$nextTick();
        vi.spyOn(visualizations, "visualizationsSave").mockResolvedValueOnce(undefined);
        expect(await wrapper.vm["save"]()).toEqual({
            status: "error",
            message: "Verify that you are logged in and Galaxy is accessible.",
        });
        expect(wrapper.vm.errorMessage).toContain("Verify that you are logged in");
    });

    test("the save button shows unless the plugin is embedded", async () => {
        const config = { dataset_id: "DATASET_1" };
        const plugin = { settings: [{ name: "color", type: "text" }] };
        for (const [visualizationEmbedded, shown] of [
            [undefined, true],
            [false, true],
            [true, false],
        ]) {
            const wrapper = mountTarget({
                collapse: false,
                incoming: {
                    visualization_embedded: visualizationEmbedded,
                    visualization_config: config,
                    visualization_plugin: plugin,
                },
            });
            await new Promise((resolve) => setTimeout(resolve, 0));
            const titles = wrapper.findAllComponents(SideButton).map((button) => button.props("title"));
            expect(titles.includes("Save")).toBe(shown);
        }
    });

    test("a hidden setting cleared with undefined is not persisted", async () => {
        const incoming = {
            visualization_config: { dataset_id: "DATASET_1", settings: { job_dataset_id: "abc123" } },
            visualization_id: "vis-1",
            visualization_plugin: { settings: [{ name: "job_dataset_id", type: "hidden" }] },
        };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        const saved = vi.spyOn(visualizations, "visualizationsSave").mockResolvedValue(undefined);

        await wrapper.vm["save"]();
        expect(saved.mock.lastCall[3].settings.job_dataset_id).toBe("abc123");

        wrapper.vm["update"]({ settings: { job_dataset_id: undefined } });
        await wrapper.vm["save"]();
        const persisted = JSON.parse(JSON.stringify(saved.mock.lastCall[3]));
        expect("job_dataset_id" in persisted.settings).toBe(false);
        saved.mockRestore();
    });

    test("a successful save tells the host the state is saved", async () => {
        const incoming = {
            visualization_config: { dataset_id: "DATASET_1" },
            visualization_id: "vis-1",
            visualization_plugin: {},
        };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        const host = [];
        const originalParent = Object.getOwnPropertyDescriptor(window, "parent");
        Object.defineProperty(window, "parent", {
            value: { postMessage: (message) => host.push(message) },
            configurable: true,
        });
        vi.spyOn(visualizations, "visualizationsSave").mockResolvedValueOnce(undefined);
        await wrapper.vm["save"]();
        if (originalParent) {
            Object.defineProperty(window, "parent", originalParent);
        }
        expect(host.filter((message) => message.visualization_saved)).toHaveLength(1);
    });

    test("updateVisualizationTitle sets new title and posts message", async () => {
        const wrapper = mountTarget({ incoming: { visualization_config: {} } });
        await wrapper.vm.$nextTick();
        wrapper.vm["updateVisualizationTitle"]("NEW_TITLE");
        expect(wrapper.vm.currentVisualizationTitle).toBe("NEW_TITLE");
    });

    test("updateSettings updates settings and posts message", async () => {
        const wrapper = mountTarget({ incoming: { visualization_config: {} } });
        await wrapper.vm.$nextTick();
        wrapper.vm["updateSettings"]({ x: 1 });
        expect(wrapper.vm.settingValues).toEqual({ x: 1 });
    });

    test("updateTracks updates tracks and posts message", async () => {
        const wrapper = mountTarget({ incoming: { visualization_config: {} } });
        await wrapper.vm.$nextTick();
        wrapper.vm["updateTracks"]([{ y: 2 }]);
        expect(wrapper.vm.trackValues).toEqual([{ y: 2 }]);
    });

    test("update merges tracks correctly when incoming has fewer tracks", async () => {
        const wrapper = mountTarget({ incoming: { visualization_config: {} } });
        await wrapper.vm.$nextTick();
        wrapper.vm.trackValues = [{ a: 1 }, { b: 2 }];
        wrapper.vm["update"]({ tracks: [{ b: 20 }] }); // only one incoming track
        expect(wrapper.vm.trackValues).toEqual([{ a: 1, b: 20 }, { b: 2 }]);
    });

    test("update merges tracks correctly when incoming has more tracks", async () => {
        const wrapper = mountTarget({ incoming: { visualization_config: {} } });
        await wrapper.vm.$nextTick();
        wrapper.vm.trackValues = [{ a: 1 }];
        wrapper.vm["update"]({ tracks: [{ a: 10 }, { b: 2 }] }); // two incoming tracks
        expect(wrapper.vm.trackValues).toEqual([{ a: 10 }, { b: 2 }]);
    });

    test("update merges tracks correctly when original trackValues is empty", async () => {
        const wrapper = mountTarget({ incoming: { visualization_config: {} } });
        await wrapper.vm.$nextTick();
        wrapper.vm.trackValues = [];
        wrapper.vm["update"]({ tracks: [{ x: 1 }] });
        expect(wrapper.vm.trackValues).toEqual([{ x: 1 }]);
    });

    test("update merges tracks correctly when incoming tracks is empty", async () => {
        const wrapper = mountTarget({ incoming: { visualization_config: {} } });
        await wrapper.vm.$nextTick();
        wrapper.vm.trackValues = [{ a: 1 }, { b: 2 }];
        wrapper.vm["update"]({}); // empty incoming tracks
        expect(wrapper.vm.trackValues).toEqual([{ a: 1 }, { b: 2 }]); // unchanged
    });

    test("Panel should be hidden when no dataset, no settings, no tracks, no assistant", async () => {
        const incoming = {
            visualization_config: {},
            visualization_plugin: {
                settings: [],
                tracks: [],
                specs: {},
            },
        };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.hasDataset).toBe(false);
        expect(wrapper.vm.hasPanel).toBe(false);
        expect(wrapper.find(VIEWPORT).exists()).toBe(false);
        expect(wrapper.findComponent(SidePanel).exists()).toBe(true);
    });

    test("Panel should be visible when has dataset and settings", async () => {
        const incoming = {
            visualization_config: { dataset_id: "DATASET_1" },
            visualization_plugin: {
                settings: [{ name: "setting1", type: "text" }],
                tracks: [],
                specs: {},
            },
        };
        const wrapper = mountTarget({ collapse: false, incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.hasDataset).toBe(true);
        expect(wrapper.vm.hasSettings).toBe(true);
        expect(wrapper.vm.hasPanel).toBe(true);
        expect(wrapper.find(VIEWPORT).exists()).toBe(true);
    });

    test("Panel should be visible when has dataset and tracks", async () => {
        const incoming = {
            visualization_config: { dataset_id: "DATASET_1" },
            visualization_plugin: {
                settings: [],
                tracks: [{ name: "track1", type: "text" }],
                specs: {},
            },
        };
        const wrapper = mountTarget({ collapse: false, incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.hasDataset).toBe(true);
        expect(wrapper.vm.hasTracks).toBe(true);
        expect(wrapper.vm.hasPanel).toBe(true);
        expect(wrapper.find(VIEWPORT).exists()).toBe(true);
    });

    test("Panel should be visible when has dataset and chat", async () => {
        const incoming = {
            visualization_config: { dataset_id: "DATASET_1" },
            visualization_plugin: {
                settings: [],
                tracks: [],
                specs: { ui: { chat: true } },
            },
        };
        const wrapper = mountTarget({ collapse: false, incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.hasDataset).toBe(true);
        expect(wrapper.vm.hasChat).toBe(true);
        expect(wrapper.vm.hasPanel).toBe(true);
        expect(wrapper.find(VIEWPORT).exists()).toBe(true);
    });

    test("Panel should be hidden when collapsed (hasPanel true but currentCollapse true)", async () => {
        const wrapper = mountTarget({
            collapse: true,
            incoming: {
                visualization_config: { dataset_id: "DATASET_1" },
                visualization_plugin: {
                    settings: [{ name: "setting1", type: "text" }],
                    tracks: [],
                    specs: {},
                },
            },
        });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.hasPanel).toBe(true);
        expect(wrapper.vm.currentCollapse).toBe(true);
        expect(wrapper.find(VIEWPORT).exists()).toBe(false);
        const shouldShowPanel = (!wrapper.vm.currentCollapse && wrapper.vm.hasPanel) || !wrapper.vm.hasDataset;
        expect(shouldShowPanel).toBe(false);
        expect(wrapper.findComponent(SidePanel).exists()).toBe(false);
    });

    test("Panel should always be visible when no dataset (even if no settings/tracks/assistant)", async () => {
        const incoming = {
            visualization_config: {},
            visualization_plugin: {
                settings: [],
                tracks: [],
                specs: {},
            },
        };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.hasDataset).toBe(false);
        expect(wrapper.vm.hasPanel).toBe(false);
        expect(wrapper.findComponent(SidePanel).exists()).toBe(true);
    });

    test("SideButton should be visible when panel is collapsed but should be shown", async () => {
        const incoming = {
            collapse: true,
            visualization_config: { dataset_id: "DATASET_1" },
            visualization_plugin: {
                settings: [{ name: "setting1", type: "text" }],
                tracks: [],
                specs: {},
            },
        };
        const wrapper = mountTarget({ collapse: false, incoming });
        await wrapper.vm.$nextTick();
        const sideButton = wrapper.findComponent(SideButton);
        expect(sideButton.exists()).toBe(true);
        expect(wrapper.findComponent(SidePanel).exists()).toBe(true);
    });

    test("SideButton should be hidden when no panel content", async () => {
        const incoming = {
            visualization_config: { dataset_id: "DATASET_1" },
            visualization_plugin: {
                settings: [],
                tracks: [],
                specs: {},
            },
        };
        const wrapper = mountTarget({ collapse: true, incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.findComponent(SideButton).exists()).toBe(false);
    });
});

describe("Computed property edge cases", () => {
    test("hasChat should be false when chat is not set", async () => {
        const incoming = {
            visualization_config: {},
            visualization_plugin: {},
        };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.hasChat).toBe(false);
    });

    test("hasDataset should handle empty string dataset_id", async () => {
        const incoming = {
            visualization_config: { dataset_id: "" },
        };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.hasDataset).toBe(false);
    });

    test("hasDataset should handle null dataset_id", async () => {
        const incoming = {
            visualization_config: { dataset_id: null },
        };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.hasDataset).toBe(false);
    });

    test("hasDataset should handle undefined dataset_id", async () => {
        const incoming = {
            visualization_config: {},
        };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.hasDataset).toBe(false);
    });
});

describe("Slot rendering conditions", () => {
    test("Slot should not render when no dataset", async () => {
        const incoming = {
            visualization_config: {},
            visualization_plugin: {
                settings: [{ name: "setting1", type: "text" }],
            },
        };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.find("pre").exists()).toBe(false);
        expect(wrapper.findComponent(SidePanel).exists()).toBe(true);
    });

    test("Slot should render when dataset exists", async () => {
        const incoming = {
            visualization_config: { dataset_id: "DATASET_1" },
            visualization_plugin: {},
        };
        const wrapper = mountTarget({ incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.find("pre").exists()).toBe(true); // Slot content
        expect(wrapper.text()).toContain("DATASET_1");
    });

    test("the layout renders as soon as the plugin is parsed on mount", async () => {
        const incoming = {
            visualization_config: { dataset_id: "DATASET_1" },
        };
        const wrapper = mountTarget({ incoming });
        expect(wrapper.find(".grid").exists()).toBe(true);
    });

    test("a plugin that fails to parse shows its error instead of a layout", async () => {
        const incoming = {
            visualization_config: { dataset_id: "MY_DATASET_ID" },
            visualization_plugin: { settings: "not a list" },
        };
        const wrapper = mountTarget({ incoming });
        await flushPromises();
        expect(wrapper.find(".n-alert").text()).toContain("Failed to load plugin");
        expect(wrapper.find(".grid").exists()).toBe(false);
        expect(wrapper.find("pre").exists()).toBe(false);
    });

    test("SidePanel receives correct props", async () => {
        const incoming = {
            visualization_config: {
                dataset_id: "DATASET_1",
                settings: { color: "red" },
            },
            visualization_plugin: {
                name: "Test Plugin",
                description: "Test Description",
                html: "<p>Test HTML</p>",
                logo: "/logo.png",
                settings: [{ name: "color", type: "text" }],
            },
        };
        const wrapper = mountTarget({ collapse: false, incoming });
        await wrapper.vm.$nextTick();

        const sidePanel = wrapper.findComponent(SidePanel);
        expect(sidePanel.props()).toMatchObject({
            datasetId: "DATASET_1",
            pluginName: "Test Plugin",
            pluginDescription: "Test Description",
            pluginHtml: "<p>Test HTML</p>",
            settingInputs: [{ name: "color", type: "text" }],
            settingValues: { color: "red" },
        });
    });

    test("SideButton receives correct props", async () => {
        const incoming = {
            visualization_config: { dataset_id: "DATASET_1" },
            visualization_plugin: {
                settings: [{ name: "setting1", type: "text" }],
            },
        };
        const wrapper = mountTarget({ collapse: false, incoming });
        await wrapper.vm.$nextTick();
        expect(wrapper.findComponent(SidePanel).exists()).toBe(true);
        await wrapper.vm.onToggle();
        await wrapper.vm.$nextTick();
        expect(wrapper.findComponent(SidePanel).exists()).toBe(false);
    });
});
