/**
 * @jest-environment @happy-dom/jest-environment
 */
import { parseDict, parseList } from "./parseElements";

const XML = `<visualization>
    <specs>
        <variant>dark</variant>
    </specs>
    <settings>
        <input>
            <name>layer</name>
            <type>conditional</type>
            <test_param>
                <name>type</name>
                <type>select</type>
                <value>point</value>
                <data>
                    <data>
                        <label>Point</label>
                        <value>point</value>
                    </data>
                </data>
            </test_param>
            <cases>
                <cases>
                    <value>point</value>
                    <inputs>
                        <inputs>
                            <name>radius</name>
                            <type>integer</type>
                            <min>1</min>
                        </inputs>
                    </inputs>
                </cases>
            </cases>
        </input>
    </settings>
</visualization>`;

function parse(tagName: string): Element {
    const xmlDoc = new DOMParser().parseFromString(XML, "text/xml");
    return xmlDoc.documentElement.getElementsByTagName(tagName)[0];
}

test("parse settings into plain arrays and objects", () => {
    const settings = parseList(parse("settings"));
    expect(settings).toEqual([
        {
            name: "layer",
            type: "conditional",
            test_param: {
                name: "type",
                type: "select",
                value: "point",
                data: [{ label: "Point", value: "point" }],
            },
            cases: [{ value: "point", inputs: [{ name: "radius", type: "integer", min: "1" }] }],
        },
    ]);
    expect(Object.getPrototypeOf(settings)).toBe(Array.prototype);
    expect(Object.getPrototypeOf(settings[0])).toBe(Object.prototype);
    expect(Object.getPrototypeOf(settings[0].cases)).toBe(Array.prototype);
    expect(settings.map((input) => input.name)).toEqual(["layer"]);
    expect(settings[0].cases.map((inputCase: { value: string }) => inputCase.value)).toEqual(["point"]);
});

test("parse specs into a plain object", () => {
    const specs = parseDict(parse("specs"));
    expect(specs).toEqual({ variant: "dark" });
    expect(Object.getPrototypeOf(specs)).toBe(Object.prototype);
});
