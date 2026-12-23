import { describe, test, expect, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import InputDataColumn from "@/components/inputs/InputDataColumn.vue";

// Correct mock dataset
const mockDataset = {
    metadata_column_types: {
        0: "str", // should match isText
        1: "int", // should match isNumber
        2: "float", // should match isNumber
        3: "bool", // should be ignored
    },
};

// Mock Galaxy API
const mockGet = vi.fn().mockResolvedValue({ data: mockDataset });

vi.mock("@/api/client", () => ({
    GalaxyApi: () => ({
        GET: mockGet,
    }),
}));

describe("InputDataColumn.vue", () => {
    const mountComponent = (props = {}) =>
        mount(InputDataColumn, {
            props: {
                datasetId: "abc123",
                input: { name: "col", type: "data_column", is_auto: "true", is_text: "true", is_number: "true" },
                ...props,
            },
        });

    test("loads and parses columns correctly", async () => {
        const wrapper = mountComponent();
        await flushPromises();
        await wrapper.vm.$nextTick();
        expect(mockGet).toHaveBeenCalledWith("/api/datasets/abc123");
        const options = wrapper.vm.currentOptions;
        expect(options).toEqual([
            { label: "Column: Default", value: "auto" },
            { label: "Column: 1", value: "0" },
            { label: "Column: 2", value: "1" },
            { label: "Column: 3", value: "2" },
        ]);
    });

    test("leaves a required value unset once the columns load", async () => {
        const wrapper = mountComponent({ value: null });
        await flushPromises();
        expect(wrapper.vm.currentOptions.length).toBeGreaterThan(0);
        expect(wrapper.vm.currentValue).toBeNull();
        expect(wrapper.emitted("update:value")).toBeUndefined();
    });

    test("renders NSelect when datasetId is present", async () => {
        const wrapper = mountComponent();
        await wrapper.vm.$nextTick();
        expect(wrapper.find(".n-select").exists()).toBe(true);
    });

    test("leaves an optional value unset", async () => {
        const wrapper = mountComponent({ optional: true, value: null });
        await flushPromises();
        expect(wrapper.vm.currentOptions.length).toBeGreaterThan(0);
        expect(wrapper.vm.currentValue).toBeNull();
    });

    test("asks for a column only while a required value is unset", async () => {
        const hint = (wrapper) => wrapper.find(".text-red-600").exists();
        expect(hint(mountComponent({ value: null }))).toBe(true);
        expect(hint(mountComponent({ value: "0" }))).toBe(false);
        expect(hint(mountComponent({ optional: true, value: null }))).toBe(false);
        expect(hint(mountComponent({ datasetId: "", value: null }))).toBe(false);
    });

    test("renders NInput when datasetId is missing", async () => {
        const wrapper = mountComponent({ datasetId: "" });
        await wrapper.vm.$nextTick();
        expect(wrapper.find(".n-input").exists()).toBe(true);
    });
});
