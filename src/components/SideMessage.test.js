import { describe, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import SideMessage from "@/components/SideMessage.vue";

describe("SideMessage.vue", () => {
    test("opens links outside the visualization", () => {
        const wrapper = mount(SideMessage, {
            props: {
                content: "See https://galaxyproject.org and [docs](https://docs.galaxyproject.org).",
                role: "assistant",
            },
        });
        const links = wrapper.findAll("a");
        expect(links).toHaveLength(2);
        for (const link of links) {
            expect(link.attributes("target")).toBe("_blank");
            expect(link.attributes("rel")).toBe("noopener noreferrer");
        }
    });

    test("renders raw HTML in a message as text", () => {
        const wrapper = mount(SideMessage, {
            props: {
                content: '<a href="https://x.org" onclick="alert(1)">x</a><script>alert(1)</script>',
                role: "assistant",
            },
        });
        expect(wrapper.find("script").exists()).toBe(false);
        expect(wrapper.findAll("[onclick]")).toHaveLength(0);
    });
});
