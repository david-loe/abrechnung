<template>
  <v-select
    :options="advances"
    :modelValue="modelValue"
    :placeholder="placeholder"
    @update:modelValue="updateSelection"
    :filter="filter"
    :getOptionKey="(option: AdvanceSimple) => option._id"
    :getOptionLabel="(option: AdvanceSimple) => option.name"
    :disabled="disabled"
    :multiple="multiple"
    style="min-width: 160px;">
    <template #option="{ name, budget, balance, project }">
      <div class="row align-items-center">
        <div class="col text-truncate">{{ `${name} [${project.identifier}]` }}</div>
        <div class="col-auto px-1"><span>{{ formatter.money(balance, project.baseCurrency, { useExchangeRate: false }) }}</span></div>
        <div v-if="balance.amount !== budget.amount" class="col-auto px-1 opacity-75">
          <span>{{ formatter.money(budget, project.baseCurrency) }}</span>
        </div>
      </div>
    </template>
    <template #selected-option="{ name, balance, project }">
      <div class="row align-items-center">
        <div class="col-auto text-truncate" style="max-width: 220px;">{{ `${name} [${project.identifier}]` }}</div>
        <div class="col-auto opacity-75"><span>{{ formatter.money(balance, project.baseCurrency, { useExchangeRate: false }) }}</span></div>
      </div>
    </template>
    <template v-if="required" #search="{ attributes, events }">
      <input class="vs__search" :required="!modelValue" v-bind="attributes" v-on="events">
    </template>
    <template #no-options="{ search }">
      <span v-if="search">{{ t('alerts.noData.searchX', { X: search }) }}</span>
      <span v-else-if="currency">
        {{ t('alerts.noData.advanceForUserXInCurrencyY', { X: formatter.name((owner as UserSimple | undefined)?.name), Y: currencyName }) }}
      </span>
      <span v-else>{{ t('alerts.noData.advanceForUserX', { X: formatter.name((owner as UserSimple | undefined)?.name) }) }}</span>
    </template>
  </v-select>
</template>

<script setup lang="ts">
import {
  AdvanceBase,
  AdvanceSimple,
  Currency,
  IdDocument,
  idDocumentToId,
  Locale,
  ProjectSimple,
  UserSimple
} from 'abrechnung-common/types.js'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { filterAdvancesByCurrency, getAdvances } from '@/components/advance/scripts.js'
import { formatter } from '@/formatter.js'

type BaseProps = {
  required?: boolean
  disabled?: boolean
  placeholder?: string
  owner?: IdDocument<string>
  project?: ProjectSimple<string>
  endpointPrefix?: string
  setDefault?: boolean
  currency?: Currency
}

type SingleProps = BaseProps & { multiple?: false; modelValue: AdvanceBase | null }
type MultiProps = BaseProps & { multiple: true; modelValue: AdvanceBase[] }
type Props = SingleProps | MultiProps

const props = withDefaults(defineProps<Props>(), {
  required: false,
  disabled: false,
  placeholder: '',
  endpointPrefix: '',
  setDefault: true,
  multiple: false
})

const emit = defineEmits<{ (e: 'update:modelValue', v: AdvanceBase | null): void; (e: 'update:modelValue', v: AdvanceBase[]): void }>()

let setByUser = props.modelValue && (!props.multiple || (Array.isArray(props.modelValue) && props.modelValue.length > 0))
let defaultFor = { userId: null as null | string, projectId: null as null | string }
const { locale, t } = useI18n()

const advances = ref([] as AdvanceSimple[])
const currencyName = computed(() => props.currency?.name[locale.value as Locale]?.trim() || props.currency?._id)

// Filter method
function filter(options: AdvanceSimple[], search: string): AdvanceSimple[] {
  const term = search.toLowerCase()
  return options.filter(
    (option) =>
      option.name.toLowerCase().includes(term) ||
      formatter.money(option.budget, option.project.baseCurrency).includes(term) ||
      option.project.identifier.toString().includes(term)
  )
}

function updateSelection(value: AdvanceBase | AdvanceBase[] | null) {
  setByUser = true
  if (Array.isArray(value)) emit('update:modelValue', value)
  else emit('update:modelValue', value)
}

function setDefaultAdvances(availableAdvances: AdvanceSimple[]) {
  if (
    props.setDefault &&
    !setByUser &&
    props.owner &&
    props.project &&
    availableAdvances.length > 0 &&
    (defaultFor.userId !== idDocumentToId(props.owner) || defaultFor.projectId !== idDocumentToId(props.project))
  ) {
    const advancesForProject = availableAdvances.filter((a) => a.project._id === idDocumentToId(props.project))
    if (advancesForProject.length > 0) {
      if (props.multiple) {
        emit('update:modelValue', advancesForProject)
      } else {
        emit('update:modelValue', advancesForProject[0])
      }
      defaultFor = { userId: idDocumentToId(props.owner), projectId: idDocumentToId(props.project) }
    }
  }
}

onMounted(async () => {
  advances.value = filterAdvancesByCurrency(await getAdvances(idDocumentToId(props.owner), props.endpointPrefix), props.currency)
  setDefaultAdvances(advances.value)
})

watch(
  () => props.owner,
  async (value, oldValue) => {
    if (value && oldValue && !setByUser && idDocumentToId(value) !== idDocumentToId(oldValue)) {
      if (props.multiple) {
        emit('update:modelValue', [])
      } else {
        emit('update:modelValue', null)
      }
    }
    advances.value = filterAdvancesByCurrency(await getAdvances(idDocumentToId(props.owner), props.endpointPrefix), props.currency)
    setDefaultAdvances(advances.value)
  }
)
watch(
  () => props.project,
  async (value, oldValue) => {
    if (value && oldValue && !setByUser && idDocumentToId(value) !== idDocumentToId(oldValue)) {
      if (props.multiple) {
        emit('update:modelValue', [])
      } else {
        emit('update:modelValue', null)
      }
    }
    setDefaultAdvances(advances.value)
  }
)
watch(
  () => props.currency,
  async () => {
    const selectedAdvances = Array.isArray(props.modelValue) ? props.modelValue : props.modelValue ? [props.modelValue] : []
    const matchingSelection = filterAdvancesByCurrency(selectedAdvances, props.currency)
    if (matchingSelection.length !== selectedAdvances.length) {
      if (props.multiple) {
        emit('update:modelValue', matchingSelection)
      } else {
        emit('update:modelValue', matchingSelection[0] ?? null)
      }
      if (matchingSelection.length === 0) {
        setByUser = false
        defaultFor = { userId: null, projectId: null }
      }
    }

    advances.value = filterAdvancesByCurrency(await getAdvances(idDocumentToId(props.owner), props.endpointPrefix), props.currency)
    setDefaultAdvances(advances.value)
  }
)
</script>
