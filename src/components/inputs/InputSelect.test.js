import { describe, test, expect, vi, afterEach } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import InputSelect from "@/components/inputs/InputSelect.vue";
import { NSelect } from "naive-ui";

describe("InputSelect.vue", () => {
    const options = [
        { label: "Option 1", value: { id: "1", name: "A", active: true } },
        { label: "Option 2", value: { id: "2", name: "B", active: false } },
    ];

    const mountComponent = (props = {}) =>
        mount(InputSelect, {
            props: {
                options,
                optional: false,
                ...props,
            },
        });

    afterEach(() => {
        vi.clearAllMocks();
    });

    test("renders options correctly", async () => {
        const wrapper = mountComponent();
        await flushPromises();
        const selectOptions = wrapper.vm.mapped;
        expect(selectOptions.length).toBe(2);
        expect(selectOptions[0].label).toBe("Option 1");
        expect(selectOptions[1].label).toBe("Option 2");
    });

    test("handles optional value", async () => {
        const wrapper = mountComponent({ optional: true });
        await flushPromises();
        const selectOptions = wrapper.vm.mapped;
        expect(selectOptions[0].label).toBe("-- Clear Selection --");
        expect(selectOptions.length).toBe(3);
    });

    test("keeps the clear entry first when the options are sorted", async () => {
        const wrapper = mountComponent({
            optional: true,
            sort: true,
            options: [
                { label: "Zulu", value: { id: "z" } },
                { label: "_local", value: { id: "l" } },
            ],
        });
        await flushPromises();
        expect(wrapper.vm.mapped.map((option) => option.label)).toEqual(["-- Clear Selection --", "_local", "Zulu"]);
    });

    test("updates currentValue when selection changes", async () => {
        const wrapper = mountComponent();
        await flushPromises();
        wrapper.vm.onUpdate("2");
        expect(wrapper.vm.currentValue).toEqual({ id: "2", name: "B", active: false });
        expect(wrapper.vm.selectValue).toBe("2");
        wrapper.vm.onUpdate("");
        expect(wrapper.vm.currentValue).toBeNull();
        expect(wrapper.vm.selectValue).toBeNull();
    });

    test("shows warning if not optional and no selection", async () => {
        const wrapper = mountComponent({ optional: false });
        wrapper.vm.currentValue = null;
        await flushPromises();
        expect(wrapper.html()).toContain("Please select a value.");
    });

    test("emits search events", async () => {
        const wrapper = mountComponent();
        const searchTerm = "query";
        const select = wrapper.findComponent(NSelect);
        await select.vm.$emit("search", searchTerm);
        expect(wrapper.emitted("search")?.[0]).toEqual([searchTerm]);
    });

    test("includes currentValue even if not in options", async () => {
        const extraValue = { id: "3", name: "C", active: true };
        const wrapper = mountComponent({ value: extraValue });
        await flushPromises();
        const selectOptions = wrapper.vm.mapped;

        // it should appear at the top before optional clear if optional=false
        expect(selectOptions.some((o) => o.value === "3")).toBe(true);
        const addedOption = selectOptions.find((o) => o.value === "3");
        expect(addedOption?.label).toBe("C");

        // selecting it updates currentValue correctly
        wrapper.vm.onUpdate("3");
        expect(wrapper.vm.currentValue).toEqual(extraValue);
        expect(wrapper.vm.selectValue).toBe("3");
    });

    test("selects the value the parent sets", async () => {
        const wrapper = mountComponent({ value: options[0].value });
        expect(wrapper.findComponent(NSelect).props("value")).toBe("1");
        await wrapper.setProps({ value: options[1].value });
        expect(wrapper.findComponent(NSelect).props("value")).toBe("2");
        await wrapper.setProps({ value: null });
        expect(wrapper.findComponent(NSelect).props("value")).toBeNull();
    });

    test("keeps the selected value when the options change", async () => {
        const wrapper = mountComponent({ value: options[1].value });
        await wrapper.setProps({ options: [options[0]] });
        expect(wrapper.findComponent(NSelect).props("value")).toBe("2");
        expect(wrapper.vm.mapped.find((o) => o.value === "2")?.label).toBe("B");
    });
});
