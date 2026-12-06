import { afterEach, expect, test, vi } from "vitest";
import { parseXML } from "./index";

const FILES: Record<string, string> = {
    "plugin.xml": `<visualization name="My Plugin">
        <description>My Description</description>
        <macros>
            <import>macros.xml</import>
        </macros>
        <settings>
            <expand macro="inputs" />
        </settings>
    </visualization>`,
    "macros.xml": `<macros>
        <xml name="inputs">
            <input>
                <name>size</name>
                <type>integer</type>
            </input>
        </xml>
    </macros>`,
};

afterEach(() => {
    vi.unstubAllGlobals();
});

function stubFetch() {
    vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) =>
            url in FILES ? new Response(FILES[url]) : new Response("", { status: 404, statusText: "Not Found" }),
        ),
    );
}

test("parse a plugin XML with its macros", async () => {
    stubFetch();
    const plugin = await parseXML("plugin.xml");
    expect(plugin.name).toEqual("plugin");
    expect(plugin.html).toEqual("My Plugin");
    expect(plugin.description).toEqual("My Description");
    expect(plugin.settings).toEqual([{ name: "size", type: "integer" }]);
});

test("reject a plugin XML that cannot be fetched", async () => {
    stubFetch();
    await expect(parseXML("missing.xml")).rejects.toThrow("Failed to fetch 'missing.xml': 404 Not Found");
});
