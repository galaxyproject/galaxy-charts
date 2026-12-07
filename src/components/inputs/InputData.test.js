import { describe, test, expect, vi, afterEach } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import InputData from "@/components/inputs/InputData.vue";
import InputSelect from "@/components/inputs/InputSelect.vue";

// Shared Galaxy API mock: a dataset names the history its siblings are listed from
const mockGet = vi.fn().mockImplementation(async (path) =>
    path.includes("/api/datasets/")
        ? { data: { id: "ds", history_id: "h1" } }
        : {
              data: [
                  { id: "1", hid: "1", name: "dataset1.csv" },
                  { id: "2", hid: "2", name: "dataset2.csv" },
              ],
          },
);

vi.mock("@/api/client", () => ({
    GalaxyApi: () => ({
        GET: mockGet,
    }),
}));

describe("InputData.vue", () => {
    const mountComponent = (props = {}) =>
        mount(InputData, {
            props: {
                datasetId: "123",
                input: { name: "ds", type: "data" },
                optional: false,
                ...props,
            },
        });

    afterEach(() => {
        vi.clearAllMocks();
    });

    test("loads datasets on mount", async () => {
        const wrapper = mountComponent();
        await flushPromises();
        await wrapper.vm.$nextTick();
        const options = wrapper.vm.currentOptions;
        expect(mockGet).toHaveBeenCalled();
        expect(options.length).toBe(2);
        expect(options[0].label).toBe("1: dataset1.csv");
    });

    test("applies extension filter", async () => {
        mountComponent({ input: { name: "ds", type: "data", extension: "bed" } });
        await flushPromises();
        expect(mockGet).toHaveBeenCalled();
        const calledUrl = mockGet.mock.calls.map(([url]) => url).find((url) => url.includes("/contents"));
        expect(calledUrl).toContain("extension-in");
        expect(calledUrl).toContain("bed");
    });

    test("a search with no matches clears the previous options", async () => {
        const wrapper = mountComponent();
        await flushPromises();
        expect(wrapper.vm.currentOptions.length).toBe(2);
        mockGet.mockImplementationOnce(async () => ({ data: [] }));
        await wrapper.findComponent(InputSelect).vm.$emit("search", "nothing");
        await flushPromises();
        expect(mockGet.mock.calls.at(-1)[0]).toContain("name-contains&qv=nothing");
        expect(wrapper.vm.currentOptions).toEqual([]);
    });

    test("shows selected dataset name", async () => {
        const wrapper = mountComponent({
            value: { id: "1", name: "dataset1.csv" },
        });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.currentValue.name).toBe("dataset1.csv");
        await wrapper.setProps({ value: { id: "100", name: "dataset100.csv" } });
        expect(wrapper.vm.currentValue.name).toBe("dataset100.csv");
    });

    test("shows warning if not optional and no selection", async () => {
        const wrapper = mountComponent({ optional: false });
        wrapper.vm.currentValue = null;
        await wrapper.vm.$nextTick();
        expect(wrapper.html()).toContain("Please select a dataset");
    });
});
