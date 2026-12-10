<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { NColorPicker, NInput, NInputNumber, NSelect, NSlider, NSwitch } from "naive-ui";
import InputConditional from "@/components/inputs/InputConditional.vue";
import InputData from "@/components/inputs/InputData.vue";
import InputDataColumn from "@/components/inputs/InputDataColumn.vue";
import InputDataJson from "@/components/inputs/InputDataJson.vue";
import InputDataTable from "@/components/inputs/InputDataTable.vue";
import { optionsFor, scalarOptions } from "@/schema/inputOptions";
import { declaredNumber } from "@/schema/inputTypes";
import { toBoolean } from "@/utilities/toBoolean";
import type { InputElementType, InputValuesType } from "@/types";

const NUMBER_STEP_SIZE = 0.01;

const props = defineProps<{
    datasetId: string;
    inputs: InputElementType[];
    values?: InputValuesType;
}>();

// Define emit
const emit = defineEmits<{
    (event: "update:values", values: InputValuesType): void;
}>();

// Create a local copy of the values prop
const currentValues = ref<InputValuesType>(initialValues());

// Initialize all values to ensure reactivity
function initialValues(): InputValuesType {
    const values = { ...props.values };
    props.inputs.forEach((input) => {
        if (values[input.name] === undefined) {
            values[input.name] = null;
        }
    });
    return values;
}

// Inputs with a control to render
const visibleInputs = computed(() => props.inputs.filter((input) => input.type !== "hidden"));

// Trigger an update of values
function onUpdate(): void {
    emit("update:values", currentValues.value);
}

// Watch for changes in incoming values and reinitialize
watch(
    () => props.values,
    () => {
        currentValues.value = initialValues();
    },
);
</script>

<template>
    <div class="select-none">
        <div
            v-for="(input, inputIndex) in visibleInputs"
            :key="inputIndex"
            :class="inputIndex < visibleInputs.length - 1 ? 'pb-2' : ''">
            <div class="font-bold mb-1">{{ input.label || input.name }}</div>
            <div v-if="input.help" class="text-xs mb-1">{{ input.help }}</div>
            <div>
                <n-switch
                    v-if="input.type === 'boolean'"
                    v-model:value="currentValues[input.name]"
                    @update:value="onUpdate" />
                <n-color-picker
                    v-else-if="input.type === 'color'"
                    v-model:value="currentValues[input.name]"
                    :modes="['hex']"
                    :show-alpha="false"
                    @update:value="onUpdate" />
                <InputConditional
                    v-else-if="input.type === 'conditional'"
                    v-model:value="currentValues[input.name]"
                    :dataset-id="datasetId"
                    :input="input"
                    @update:value="onUpdate" />
                <InputData
                    v-else-if="input.type === 'data'"
                    v-model:value="currentValues[input.name]"
                    :dataset-id="datasetId"
                    :input="input"
                    :optional="toBoolean(input.optional)"
                    @update:value="onUpdate" />
                <InputDataColumn
                    v-else-if="['data_column', 'data_field'].includes(input.type)"
                    v-model:value="currentValues[input.name]"
                    :dataset-id="datasetId"
                    :input="input"
                    :optional="toBoolean(input.optional)"
                    @update:value="onUpdate" />
                <InputDataJson
                    v-else-if="input.type === 'data_json'"
                    v-model:value="currentValues[input.name]"
                    :input="input"
                    :optional="toBoolean(input.optional)"
                    @update:value="onUpdate" />
                <InputDataTable
                    v-else-if="input.type === 'data_table'"
                    v-model:value="currentValues[input.name]"
                    :input="input"
                    :optional="toBoolean(input.optional)"
                    @update:value="onUpdate" />
                <div v-else-if="['float', 'integer'].includes(input.type)">
                    <n-slider
                        v-if="declaredNumber(input.min) !== undefined && declaredNumber(input.max) !== undefined"
                        class="mb-2"
                        v-model:value="currentValues[input.name]"
                        :min="declaredNumber(input.min)"
                        :max="declaredNumber(input.max)"
                        :step="input.type === 'float' ? NUMBER_STEP_SIZE : 1"
                        @update:value="onUpdate" />
                    <n-input-number
                        v-model:value="currentValues[input.name]"
                        size="small"
                        :min="declaredNumber(input.min)"
                        :max="declaredNumber(input.max)"
                        :step="input.type === 'float' ? NUMBER_STEP_SIZE : 1"
                        @update:value="onUpdate" />
                </div>
                <n-select
                    v-else-if="input.type === 'select'"
                    v-model:value="currentValues[input.name]"
                    :filterable="toBoolean(input.filterable)"
                    :options="scalarOptions(optionsFor(input))"
                    @update:value="onUpdate" />
                <n-input
                    v-else-if="input.type === 'textarea'"
                    v-model:value="currentValues[input.name]"
                    :rows="input.rows ? Number(input.rows) : undefined"
                    type="textarea"
                    @update:value="onUpdate" />
                <n-input
                    v-else
                    v-model:value="currentValues[input.name]"
                    @change="() => toBoolean(input.deferred) && onUpdate()"
                    @update:value="() => !toBoolean(input.deferred) && onUpdate()" />
            </div>
        </div>
    </div>
</template>
