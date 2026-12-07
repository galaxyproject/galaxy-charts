<script setup lang="ts">
import { ref, watch } from "vue";
import type { OptionInputType } from "@/schema/inputOptions";
import { NInput, NSelect } from "naive-ui";
import { scalarOptions } from "@/schema/inputOptions";
import { getOptions } from "@/galaxy";

// Define props with TypeScript
const props = defineProps<{
    datasetId?: string;
    input: OptionInputType;
    optional?: boolean;
}>();

// Define refs with appropriate types
const currentOptions = ref<Array<{ label: string; value: string }>>([]);
const currentValue = defineModel<string | null>("value");

// Load columns based on dataset and filters
async function loadColumns(): Promise<void> {
    if (props.datasetId) {
        try {
            currentOptions.value = scalarOptions(await getOptions(props.input, { datasetId: props.datasetId }));
            initializeValue();
        } catch (err) {
            console.debug("[charts] Failed to handle dataset columns.", err);
        }
    } else {
        console.debug("[charts] Data column selector disabled, since `datasetId` is unavailable.");
    }
}

// Initialize current value based on options
function initializeValue(): void {
    if (!props.optional && currentOptions.value.length > 0 && currentValue.value === null) {
        currentValue.value = currentOptions.value[0].value;
    }
}

// Call loadColumns on component mount
loadColumns();

// Watch for changes in currentValue and re-initialize if needed
watch(
    () => currentValue.value,
    () => initializeValue(),
);
</script>

<template>
    <n-select v-if="datasetId" v-model:value="currentValue" :clearable="optional" :options="currentOptions" />
    <n-input v-else v-model:value="currentValue" />
</template>
