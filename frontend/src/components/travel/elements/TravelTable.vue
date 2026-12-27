<template>
  <div
    v-for="row of table"
    class="mb-2"
    :key="row.type === 'gap' ? row.data.departure.toString() : row.type === 'day' ? row.data.date.toString() : row.data._id.toString()">
    <!-- day -->
    <div v-if="row.type === 'day'" class="row align-items-center mt-3">
      <div class="col-auto">
        <h5 class="m-0 tnum">
          <small
            v-if="(row.data as TravelDay).purpose === 'private'"
            :title="t('labels.private')"
            style="margin-left: -1.25rem; margin-right: 0.156rem;">
            <i class="bi bi-file-person"></i>
          </small>
          {{ formatter.dateWithYearIfNotCurrent((row.data as TravelDay).date) }}
        </h5>
      </div>
      <div class="col">
        <div class="row align-items-center">
          <!-- lump sums -->
          <div
            v-for="(part, index) in row.data.lumpSums.catering"
            :key="index"
            class="col-auto text-secondary"
            :title="allowanceTitle(part, part.fraction ? t('labels.catering') : t('lumpSums.' + part.rate))">
            <i class="bi bi-sun"></i>
            <span v-if="row.data.lumpSums.catering.length > 1 || part.fraction">{{ part.country.flag ?? part.country._id }} </span>
            <span v-if="part.fraction">{{ part.fraction.numerator }}/{{ part.fraction.denominator }} </span>
            {{ formatter.money(part.refund, travel.project.baseCurrency) }}
          </div>
          <div class="col-auto text-secondary" :title="allowanceTitle(row.data.lumpSums.overnight, t('lumpSums.overnight'))">
            <i class="bi bi-moon"></i>
            {{ formatter.money(row.data.lumpSums.overnight.refund, travel.project.baseCurrency) }}
          </div>
        </div>
      </div>
    </div>
    <!-- Stage -->
    <!-- biome-ignore lint/a11y/useSemanticElements: The interactive row contains block layout; Enter and Space provide button keyboard behavior. -->
    <div
      role="button"
      tabindex="0"
      @keydown.enter.self="emit('showModal', 'edit', 'stage', row.data as Stage)"
      @keydown.space.self.prevent="emit('showModal', 'edit', 'stage', row.data as Stage)"
      v-else-if="row.type === 'stage'"
      :id="`travel-stage-${row.stageIndex}`"
      :class="[
        'row align-items-center clickable ps-lg-4 mb-1 rounded-2',
        isHighlightedStage(row.stageIndex) ? 'bg-danger-subtle border border-danger px-2 py-1' : ''
      ]"
      @click="emit('showModal', 'edit', 'stage', row.data as Stage)">
      <div class="col-auto fs-3 d-none d-md-block"><i :class="getStageIcon(row.data as Stage)"></i></div>
      <div class="col-auto text-truncate">
        <PlaceElement :place="(row.data as Stage).startLocation" />
        <i :class="getStageIcon(row.data as Stage) + ' d-md-none me-1'"></i>
        <i class="bi bi-arrow-right mx-2"></i>
        <div v-if="getCostGrossAmount((row.data as Stage).cost)" class="ms-3 text-secondary d-inline d-md-none">
          <i class="bi bi-coin"></i>
          {{ formatter.money((row.data as Stage).cost, travel.project.baseCurrency) }}
        </div>
        <PlaceElement :place="(row.data as Stage).endLocation" />
      </div>
      <div v-if="getCostGrossAmount((row.data as Stage).cost)" class="col-auto text-secondary d-none d-md-block">
        <i class="bi bi-coin"></i>
        {{ formatter.money((row.data as Stage).cost, travel.project.baseCurrency) }}
      </div>
    </div>
    <!-- expense -->
    <!-- biome-ignore lint/a11y/useSemanticElements: The interactive row contains block layout; Enter and Space provide button keyboard behavior. -->
    <div
      role="button"
      tabindex="0"
      @keydown.enter.self="emit('showModal', 'edit', 'expense', row.data as TravelExpense)"
      @keydown.space.self.prevent="emit('showModal', 'edit', 'expense', row.data as TravelExpense)"
      v-else-if="row.type === 'expense'"
      class="row align-items-center clickable ps-lg-4 mb-1"
      @click="emit('showModal', 'edit', 'expense', row.data as TravelExpense)">
      <div class="col-auto fs-3 d-none d-md-block"><i class="bi bi-coin"></i></div>
      <div class="col-auto">
        <i class="bi bi-coin d-md-none me-1"></i>
        {{ (row.data as TravelExpense).description }}
        <div class="text-secondary d-inline d-md-none ms-1">
          {{ formatter.money((row.data as TravelExpense).cost, travel.project.baseCurrency) }}
        </div>
      </div>
      <div class="col-auto text-secondary d-none d-md-block">
        {{ formatter.money((row.data as TravelExpense).cost, travel.project.baseCurrency) }}
      </div>
    </div>
    <!-- gap -->
    <div v-else-if="row.type === 'gap'" class="row ps-5">
      <div class="col-auto">
        <button
          type="button"
          class="btn btn-sm btn-light"
          @click="emit('showModal', 'add', 'stage', row.data as Gap)"
          style="border-radius: 50%;">
          <i class="bi bi-plus-lg"></i>
        </button>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { Stage, Travel, TravelAllowance, TravelDay, TravelExpense, TravelRecord, TravelRecordType } from 'abrechnung-common/types.js'
import { getCostGrossAmount } from 'abrechnung-common/utils/scripts.js'
import { PropType, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatter } from '../../../formatter.js'
import PlaceElement from '../../elements/PlaceElement.vue'

const { t } = useI18n()

type Gap = { departure: Stage['arrival']; startLocation: Stage['endLocation'] }

type Table = (
  | { type: 'stage'; data: Stage; stageIndex: number }
  | { type: 'expense'; data: TravelExpense }
  | { type: 'day'; data: TravelDay }
  | { type: 'gap'; data: Gap }
)[]

const props = defineProps({
  travel: { type: Object as PropType<Travel<string>>, required: true },
  highlightedStageIndexes: { type: Array as PropType<number[]>, default: () => [] }
})
const emit = defineEmits<{
  (e: 'showModal', m: 'add', t: 'stage', d: Gap): void
  (e: 'showModal', m: 'edit', t: 'stage', d: Stage): void
  (e: 'showModal', m: 'edit', t: 'expense', d: TravelExpense): void
}>()

function allowanceTitle(part: TravelAllowance, label: string) {
  return `${props.travel.claimSpouseRefund ? '2x ' : ''}${label} ${part.country.flag ?? part.country._id}${part.special ? ` (${part.special})` : ''}`
}

const table = ref<Table>([])

function renderTable() {
  table.value = []
  let stageIndex = 0
  // Füge zuerst alle Ausgaben ein, die vor dem ersten Reisetag liegen:
  for (const expense of props.travel.expenses) {
    if (props.travel.days.length === 0 || new Date(expense.cost.date || 0).valueOf() < new Date(props.travel.days[0].date).valueOf()) {
      table.value.push({ type: 'expense', data: expense })
    }
  }
  // Durchlaufe die Tage und ordne Stages und Ausgaben zu:
  for (let i = 0; i < props.travel.days.length; i++) {
    const stagesStart = stageIndex
    while (
      stageIndex < props.travel.stages.length &&
      i < props.travel.days.length - 1 &&
      new Date(props.travel.days[i + 1].date).valueOf() - new Date(props.travel.stages[stageIndex].departure).valueOf() > 0
    ) {
      stageIndex++
    }
    let stagesEnd = stageIndex
    if (i === props.travel.days.length - 1) {
      stagesEnd = props.travel.stages.length
    }
    table.value.push({ type: 'day', data: { ...props.travel.days[i] } as TravelDay })
    for (const expense of props.travel.expenses) {
      if (new Date(expense.cost.date || 0).valueOf() === new Date(props.travel.days[i].date).valueOf()) {
        table.value.push({ type: 'expense', data: expense })
      }
    }
    for (const [offset, stage] of props.travel.stages.slice(stagesStart, stagesEnd).entries()) {
      table.value.push({ type: 'stage', data: stage, stageIndex: stagesStart + offset })
    }
  }
  // Füge eine "Gap" ein, falls vorhanden:
  if (props.travel.stages.length > 0) {
    const last = props.travel.stages[props.travel.stages.length - 1]
    table.value.push({ type: 'gap', data: { departure: last.arrival, startLocation: last.endLocation } })
  }
  // Füge alle Ausgaben ein, die nach dem letzten Tag liegen:
  if (props.travel.days.length > 0) {
    for (const expense of props.travel.expenses) {
      if (new Date(expense.cost.date || 0).valueOf() > new Date(props.travel.days[props.travel.days.length - 1].date).valueOf()) {
        table.value.push({ type: 'expense', data: expense })
      }
    }
  }
}

function getStageIcon(stage: Stage) {
  let icon: string | null = null
  if (stage.transport.type === 'ownCar') {
    icon = 'bi bi-car-front'
  } else if (stage.transport.type === 'airplane') {
    icon = 'bi bi-airplane'
  } else if (stage.transport.type === 'shipOrFerry') {
    icon = 'bi bi-water'
  } else if (stage.transport.type === 'otherTransport') {
    icon = 'bi bi-train-front'
  }
  return icon
}

function isHighlightedStage(stageIndex: number) {
  return props.highlightedStageIndexes.includes(stageIndex)
}

function getNext(record: TravelRecord, type: TravelRecordType) {
  const index = table.value.findIndex((e) => e.type === type && e.data._id === record._id)
  if (index === -1) {
    return undefined
  }
  for (let i = index + 1; i < table.value.length; i++) {
    if (table.value[i].type === 'stage' || table.value[i].type === 'expense') {
      return table.value[i] as { type: 'stage'; data: Stage } | { type: 'expense'; data: TravelExpense }
    }
  }
}

function getPrev(record: TravelRecord, type: TravelRecordType) {
  const index = table.value.findIndex((e) => e.type === type && e.data._id === record._id)
  if (index === -1 || index === 0) {
    return undefined
  }
  for (let i = index - 1; i >= 0; i--) {
    if (table.value[i].type === 'stage' || table.value[i].type === 'expense') {
      return table.value[i] as { type: 'stage'; data: Stage } | { type: 'expense'; data: TravelExpense }
    }
  }
}

function scrollToStage(stageIndex: number) {
  document.getElementById(`travel-stage-${stageIndex}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

defineExpose({ getNext, getPrev, scrollToStage })

watch(() => props.travel, renderTable)
watch(() => props.travel.expenses, renderTable)
watch(() => props.travel.stages, renderTable)
watch(() => props.travel.days, renderTable)
renderTable()
</script>
