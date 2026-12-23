<script setup lang="ts">
import { ref } from "vue";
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
        } catch (err) {
            console.debug("[charts] Failed to handle dataset columns.", err);
        }
    } else {
        console.debug("[charts] Data column selector disabled, since `datasetId` is unavailable.");
    }
}

// Call loadColumns on component mount
loadColumns();
</script>

<template>
    <div v-if="datasetId">
        <div v-if="!optional && !currentValue" class="text-red-600 mb-1">Please select a column.</div>
        <n-select
            v-model:value="currentValue"
            :clearable="optional"
            :options="currentOptions"
            placeholder="Select a column" />
    </div>
    <n-input v-else v-model:value="currentValue" />
</template>
