import { getFileName } from "./getFileName";
import { parseDict, parseList } from "./parseElements";
import type { PluginType } from "./types";
const parser = new DOMParser();

// Fetches a file as text
async function fetchText(url: string): Promise<string> {
    const response = await fetch(url);
    if (response.ok) {
        return response.text();
    } else {
        throw new Error(`Failed to fetch '${url}': ${response.status} ${response.statusText}`);
    }
}

interface MacroEntries {
    [key: string]: Element[];
}

// Parses the base XML with macros and expands nodes
async function parseMacros(xmlBaseString: string, xmlPath: string = ""): Promise<Document> {
    const xmlDoc = parser.parseFromString(xmlBaseString, "text/xml");

    // Parse macros from base XML
    const macroFiles: string[] = [];
    const macrosNodes = xmlDoc.documentElement.getElementsByTagName("macros");
    if (macrosNodes.length > 0) {
        for (const macroNode of Array.from(macrosNodes)) {
            for (const element of Array.from(macroNode.children)) {
                macroFiles.push(element.textContent?.trim() || "");
            }
        }
    }
    console.debug(`Detected ${macroFiles.length} macro file(s) in xml.`);

    // Load and collect macro entries
    const xmlEntries: MacroEntries = {};
    for (const macroFile of macroFiles) {
        const data = await fetchText(`${xmlPath}${macroFile}`);
        const xmlMacro = parser.parseFromString(data, "text/xml");
        const xmlNode = xmlMacro.documentElement.getElementsByTagName("xml");
        if (xmlNode.length > 0) {
            for (const xmlEntry of Array.from(xmlNode)) {
                const xmlName = xmlEntry.getAttribute("name");
                if (xmlName) {
                    for (const entry of Array.from(xmlEntry.children)) {
                        xmlEntries[xmlName] = xmlEntries[xmlName] || [];
                        xmlEntries[xmlName].push(entry);
                    }
                }
            }
        }
    }
    console.debug(`Successfully collected macro files.`);

    // Parse macros from base XML
    const expandNodes = xmlDoc.documentElement.getElementsByTagName("expand");
    if (expandNodes.length > 0) {
        for (const expandNode of Array.from(expandNodes)) {
            const expandName = expandNode.getAttribute("macro");
            if (expandName && expandName in xmlEntries) {
                const entries = xmlEntries[expandName];
                for (const entry of entries) {
                    expandNode.parentNode?.appendChild(entry.cloneNode(true));
                }
                expandNode.parentNode?.removeChild(expandNode);
            } else {
                console.error(`Failed to detect '${expandName}' macros source.`);
            }
        }
    }

    // Returns full XML document with populated macros
    return xmlDoc;
}

// Parse XML file and collect attributes
export async function parseXML(xmlFileName: string): Promise<PluginType> {
    const xmlBase = await fetchText(xmlFileName);
    const xmlDoc = await parseMacros(xmlBase);

    // Parse name and logo
    const result: PluginType = { name: getFileName(xmlFileName) };
    result.html = xmlDoc.documentElement.getAttribute("name");
    result.logo = xmlDoc.documentElement.getAttribute("logo");

    // Parse description
    const descriptionNode = xmlDoc.documentElement.getElementsByTagName("description");
    if (descriptionNode.length === 1) {
        result.description = descriptionNode[0].textContent?.trim() || null;
    }

    // Parse specifications
    const specsNode = xmlDoc.documentElement.getElementsByTagName("specs");
    if (specsNode.length === 1) {
        result.specs = parseDict(specsNode[0]);
    }

    // Parse inputs from groups and settings sections
    ["settings", "tracks"].forEach((key) => {
        const xmlNode = xmlDoc.documentElement.getElementsByTagName(key);
        if (xmlNode.length === 1) {
            (result as any)[key] = parseList(xmlNode[0]);
        }
    });

    return result;
}
