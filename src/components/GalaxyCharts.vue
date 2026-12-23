<script setup lang="ts">
import { NAlert } from "naive-ui";
import { computed, nextTick, ref } from "vue";
import { ChevronDoubleLeftIcon } from "@heroicons/vue/24/outline";
import { datasetsGetUrl } from "@/api/datasets";
import { visualizationsSave, type VisualizationConfig } from "@/api/visualizations";
import SideButton from "@/components/SideButton.vue";
import SidePanel from "@/components/SidePanel.vue";
import { useConfigStore } from "@/store/configStore";
import {
    EmitSaveType,
    EmitUpdateType,
    SaveResultType,
    InputElementType,
    InputValuesType,
    PluginIncomingType,
    TabType,
    TranscriptMessageType,
} from "@/types";
import { parsePlugin } from "@/utilities/parsePlugin";
import { parseIncoming } from "@/utilities/parseIncoming";
import { toBoolean } from "@/utilities/toBoolean";
import { toOrigin } from "@/utilities/toOrigin";

import "@/style.css";

const props = defineProps<{
    collapse?: boolean;
    container?: string;
    credentials?: RequestCredentials;
    incoming?: PluginIncomingType;
    tab?: TabType;
}>();

// Parse incoming visualization details
const { root, visualizationConfig, visualizationEmbedded, visualizationId, visualizationPlugin, visualizationTitle } =
    parseIncoming(props.incoming, props.container);
// References with reactive types
const currentCollapse = ref<boolean>(props.collapse);
const currentTab = ref<TabType | undefined>(props.tab);
const errorMessage = ref<string>("");

// Collect plugin details and parse incoming settings
const parsed = loadPlugin();
const pluginDescription = ref<string>(parsed?.plugin.description || "");
const pluginHtml = ref<string>(parsed?.plugin.html || "");
const pluginLogo = ref<string>(parsed?.plugin.logo || "");
const pluginName = ref<string>(parsed?.plugin.name || "");
const settingInputs = ref<Array<InputElementType>>(parsed?.plugin.settings || []);
const settingValues = ref<InputValuesType>(parsed?.settings || {});
const specValues = ref<InputValuesType>(parsed?.specs || {});
const trackInputs = ref<Array<InputElementType>>(parsed?.plugin.tracks || []);
const trackValues = ref<Array<InputValuesType>>(parsed?.tracks || []);
const transcriptValues = ref<Array<TranscriptMessageType>>(parsed?.transcripts || []);

// Create local copies of props with reactivity
const currentVisualizationId = ref<string | null>(visualizationId);
const currentVisualizationTitle = ref<string>(visualizationTitle);

// Target origin for host messages
const hostOrigin = toOrigin(root) ?? "*";

// Store values in config store
const configStore = useConfigStore();
configStore.setCredentials(props.credentials || "include");
configStore.setRoot(root || "/");

// Get visualization dataset id
const datasetId = computed(() => visualizationConfig.dataset_id || "");

// The loaded state, which unsaved changes are compared against
let savedState: string | undefined = parsed && currentState();

// Get visualization dataset url
const datasetUrl = computed(() => {
    if (datasetId.value) {
        console.debug(`[charts] Built dataset url from dataset id: ${datasetId.value}.`);
        return datasetsGetUrl(root, datasetId.value);
    }
    return "";
});

// Identify available tabs
const hasChat = computed(() => toBoolean(specValues.value.ui?.chat));
const hasDataset = computed(() => !!datasetId.value);
const hasSettings = computed(() => settingInputs.value.length > 0);
const hasTracks = computed(() => trackInputs.value.length > 0);

// Determine wether the panel should be shown
const hasPanel = computed(() => hasChat.value || hasSettings.value || hasTracks.value);

// Overlay errors on the visualization, short of the side panel or its expand button
const errorOverlay = computed(() => {
    let right = "right-0";
    if (hasPanel.value) {
        right = currentCollapse.value ? "right-12" : "right-[20rem]";
    }
    return parsed && datasetId.value ? `absolute top-0 left-0 z-10 ${right}` : "";
});

// Determine logo URL
const logoUrl = computed(() => pluginLogo.value && `${root}${pluginLogo.value}`);

// Parse the plugin and its stored values, or report why they cannot be
function loadPlugin(): ReturnType<typeof parsePlugin> | undefined {
    let result;
    try {
        result = parsePlugin(visualizationPlugin, visualizationConfig);
    } catch (e) {
        errorMessage.value = `Failed to load plugin: ${e}`;
    }
    return result;
}

// Toggle side panel visibility
function onToggle() {
    updateCollapse(!currentCollapse.value);
}

function currentState(): string {
    return JSON.stringify([serialize(), currentVisualizationTitle.value]);
}

// Send a message to the parent container
function postMessage() {
    const visualizationSaved = savedState !== undefined && currentState() === savedState;
    try {
        window.parent.postMessage(
            {
                container: props.container,
                from: "galaxy-visualization",
                visualization_config: JSON.parse(JSON.stringify(serialize())),
                visualization_id: currentVisualizationId.value,
                visualization_saved: visualizationSaved,
                visualization_title: currentVisualizationTitle.value,
            },
            hostOrigin,
        );
    } catch (e) {
        errorMessage.value = `Failed to postMessage: ${e}`;
    }
}

// Serialize state
function serialize(): VisualizationConfig {
    return {
        dataset_id: datasetId.value,
        settings: settingValues.value,
        tracks: trackValues.value,
        transcripts: transcriptValues.value,
    };
}

// Event handler for updating the collapse state
async function updateCollapse(collapse: boolean) {
    currentCollapse.value = collapse;
    await nextTick();
    if (window) {
        window.dispatchEvent(new Event("resize"));
    } else {
        console.warn("[charts] window unavailable.");
    }
}

// Event handler for updating settings
function updateSettings(newSettings: InputValuesType): void {
    settingValues.value = { ...newSettings };
    postMessage();
}

// Event handler for updating the current tab
function updateTab(tab: TabType): void {
    currentTab.value = tab;
}

// Event handler for updating tracks
function updateTracks(newTracks: Array<InputValuesType>): void {
    trackValues.value = [...newTracks];
    postMessage();
}

// Event handler for updating transcripts
function updateTranscripts(newTranscripts: TranscriptMessageType[]): void {
    transcriptValues.value = [...newTranscripts];
    postMessage();
}

// Event handler for updating title
function updateVisualizationTitle(newVisualizationTitle: string): void {
    currentVisualizationTitle.value = newVisualizationTitle;
    postMessage();
}

// The single persistence path
async function save({ settings, tracks, transcripts }: EmitSaveType = {}): Promise<SaveResultType> {
    update({ settings, tracks, transcripts });
    const created = !currentVisualizationId.value;
    errorMessage.value = "";
    try {
        const newVisualizationId = await visualizationsSave(
            pluginName.value,
            currentVisualizationId.value,
            currentVisualizationTitle.value,
            serialize(),
        );
        if (created && !newVisualizationId) {
            return fail("Verify that you are logged in and Galaxy is accessible.");
        }
        if (newVisualizationId) {
            currentVisualizationId.value = newVisualizationId;
        }
        savedState = currentState();
        postMessage();
        return { status: created ? "created" : "updated" };
    } catch (e) {
        return fail(`Failed to save: ${e instanceof Error ? e.message : e}`);
    }
}

// Reports the error for callers that ignore the result
function fail(message: string): SaveResultType {
    errorMessage.value = message;
    return { status: "error", message };
}

// Event handler for updating settings and tracks
function update({ collapse, settings, silent = false, tab, tracks, transcripts }: EmitUpdateType) {
    const clean = silent && currentState() === savedState;
    if (collapse !== undefined) {
        updateCollapse(collapse);
    }
    if (settings) {
        settingValues.value = { ...settingValues.value, ...settings };
    }
    if (tab) {
        updateTab(tab);
    }
    if (tracks) {
        const nTracks = Math.max(trackValues.value.length, tracks.length);
        trackValues.value = Array.from({ length: nTracks }, (_, i) => {
            const originalTrack = trackValues.value[i] ?? {};
            const incomingTrack = tracks[i] ?? {};
            return { ...originalTrack, ...incomingTrack };
        });
    }
    if (transcripts) {
        transcriptValues.value = [...transcripts];
    }
    if (settings || tracks || transcripts) {
        if (clean) {
            savedState = currentState();
        }
        postMessage();
    }
}
</script>

<template>
    <div class="relative flex flex-col h-screen">
        <div v-if="errorMessage" class="m-2" :class="errorOverlay">
            <n-alert type="error" closable @close="errorMessage = ''">
                {{ errorMessage }}
            </n-alert>
        </div>
        <div
            v-if="parsed"
            class="grid flex-1 min-h-0"
            :class="{ 'grid-cols-[1fr_20rem]': !currentCollapse && hasPanel && hasDataset }">
            <div v-if="datasetId" class="relative isolate max-w-full h-full overflow-hidden">
                <slot
                    :dataset-id="datasetId"
                    :dataset-url="datasetUrl"
                    :root="root"
                    :settings="settingValues"
                    :specs="specValues"
                    :tracks="trackValues"
                    :transcripts="transcriptValues"
                    :save="save"
                    :update="update" />
            </div>
            <SideButton
                v-if="currentCollapse && hasPanel && hasDataset"
                button-class="m-2 absolute right-0 z-[9999]"
                :circle="true"
                :icon="ChevronDoubleLeftIcon"
                title="Expand"
                @click="onToggle" />
            <SidePanel
                v-if="(!currentCollapse && hasPanel) || !hasDataset"
                :current-tab="currentTab"
                :dataset-id="datasetId"
                :logo-url="logoUrl"
                :plugin-description="pluginDescription"
                :plugin-html="pluginHtml"
                :plugin-name="pluginName"
                :save="visualizationEmbedded ? undefined : save"
                :setting-inputs="settingInputs"
                :setting-values="settingValues"
                :spec-values="specValues"
                :track-inputs="trackInputs"
                :track-values="trackValues"
                :transcript-values="transcriptValues"
                :visualization-id="currentVisualizationId"
                :visualization-title="currentVisualizationTitle"
                @update:settings="updateSettings"
                @update:tab="updateTab"
                @update:tracks="updateTracks"
                @update:transcripts="updateTranscripts"
                @update:visualization-title="updateVisualizationTitle"
                @toggle="onToggle" />
        </div>
    </div>
</template>
