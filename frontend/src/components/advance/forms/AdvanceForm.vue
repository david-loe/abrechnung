<template>
  <form @submit.prevent="disabled ? null : emit(mode as 'add', output())">
    <div v-if="askOwner" class="mb-3">
      <label for="travelFormOwner" class="form-label">
        {{ t('labels.advanceRecipient') }}
        <span class="text-danger">*</span>
      </label>
      <UserSelector v-model="formAdvance.owner" required />
    </div>

    <div class="mb-2">
      <label for="advanceFormName" class="form-label">{{ t('labels.label') }}</label>
      <input type="text" class="form-control" id="advanceFormName" v-model="formAdvance.name" :disabled="disabled">
    </div>

    <div class="mb-2">
      <label for="advanceFormReason" class="form-label">
        {{ t('labels.reason') }}
        <span class="text-danger">*</span>
      </label>
      <input type="text" class="form-control" id="advanceFormReason" v-model="formAdvance.reason" :disabled="disabled" required>
    </div>

    <div class="mb-3">
      <label for="advanceFormBudget" class="form-label me-2">
        {{ t('labels.amount') }}
        <span class="text-danger">*</span>
      </label>
      <div class="input-group" id="advanceFormBudget">
        <input type="number" class="form-control" step="0.01" v-model="formAdvance.budget.amount" min="0" :disabled="disabled" required>
        <CurrencySelector v-model="formAdvance.budget.currency" :disabled="disabled" :required="true" />
      </div>
    </div>

    <div v-if="isForeignCurrency" class="mb-3">
      <label for="advanceExchangeRateDate" class="form-label">
        {{ t('labels.exchangeRateDate') }}
        <span v-if="requireExchangeRateDate" class="text-danger">*</span>
      </label>
      <DateInput
        id="advanceExchangeRateDate"
        :model-value="formAdvance.exchangeRateDate || undefined"
        :disabled="disabled"
        :required="requireExchangeRateDate"
        :max="new Date()"
        @update:model-value="(date) => (formAdvance.exchangeRateDate = date)" />
    </div>

    <div class="mb-3">
      <label for="advanceFormProject" class="form-label me-2">
        {{ t('labels.project') }}
        <span class="text-danger">*</span>
      </label>
      <InfoPoint :text="t('info.project')" />
      <ProjectSelector
        id="advanceFormProject"
        v-model="formAdvance.project"
        :fixed-organisation="advance.organisation"
        :update-user-org="!askOwner"
        :disabled="disabled"
        required />
    </div>

    <div class="mb-3" v-if="!disabled">
      <label :for="commentId" class="form-label me-2">{{ t('labels.comment') }}</label>
      <CTextArea :id="commentId" v-model="formAdvance.comment" />
    </div>

    <div v-if="askBookingRemark" class="mb-3">
      <label for="comment" class="form-label">{{ t('labels.bookingRemark') }}</label>
      <CTextArea id="comment" v-model="formAdvance.bookingRemark" :disabled="disabled" />
    </div>

    <div class="mb-1 d-flex align-items-center">
      <button type="submit" class="btn btn-primary me-2" v-if="!disabled" :disabled="loading">
        {{ mode === 'add' ? t('labels.addX', { X: t('labels.advance') }) : t('labels.save') }}
      </button>
      <button
        type="button"
        class="btn btn-danger me-2"
        :disabled="loading"
        v-if="mode === 'edit' && !disabled"
        @click="disabled || !formAdvance._id ? null : emit('deleted', formAdvance._id)">
        {{ t('labels.delete') }}
      </button>
      <span v-if="loading" class="spinner-border spinner-border-sm ms-1 me-3"></span>
      <button type="button" class="btn btn-light" @click="emit('cancel')">{{ t('labels.cancel') }}</button>
    </div>
  </form>
</template>

<script lang="ts" setup>
import { AdvanceSimple, baseCurrencyByCode, defaultSettlementSettings, idDocumentToId } from 'abrechnung-common/types.js'
import { computed, PropType, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import CurrencySelector from '@/components/elements/CurrencySelector.vue'
import DateInput from '@/components/elements/DateInput.vue'
import InfoPoint from '@/components/elements/InfoPoint.vue'
import ProjectSelector from '@/components/elements/ProjectSelector.vue'
import CTextArea from '@/components/elements/TextArea.vue'
import UserSelector from '@/components/elements/UserSelector.vue'
import { useReportDraftGuard } from '@/useUnsavedChangesGuard.js'

const commentId = useId()
const { t } = useI18n()

const props = defineProps({
  advance: { type: Object as PropType<Partial<AdvanceSimple<string>>>, required: true },
  mode: { type: String as PropType<'add' | 'edit'>, required: true },
  disabled: { type: Boolean, default: false },
  askOwner: { type: Boolean, default: false },
  askBookingRemark: { type: Boolean, default: false },
  requireExchangeRateDate: { type: Boolean, default: false },
  loading: { type: Boolean, default: false }
})

const emit = defineEmits<{ cancel: []; edit: [Partial<AdvanceSimple>]; add: [Partial<AdvanceSimple>]; deleted: [string] }>()

const formAdvance = ref(input())
useReportDraftGuard(formAdvance)

function defaultAdvance() {
  return {
    name: undefined,
    reason: undefined,
    budget: { amount: null, currency: baseCurrencyByCode[props.advance.project?.baseCurrency ?? defaultSettlementSettings.baseCurrency] },
    exchangeRateDate: undefined as Date | string | null | undefined,
    owner: undefined,
    project: undefined,
    comment: undefined,
    bookingRemark: undefined
  }
}

function input() {
  const advance = { ...defaultAdvance(), ...props.advance }
  if (
    idDocumentToId(advance.budget.currency) !== (advance.project?.baseCurrency ?? defaultSettlementSettings.baseCurrency) &&
    !advance.exchangeRateDate
  ) {
    advance.exchangeRateDate = new Date()
  }
  return advance
}

function output() {
  return formAdvance.value as Partial<AdvanceSimple<string>>
}

watch(
  () => props.advance,
  () => {
    formAdvance.value = input() as ReturnType<typeof defaultAdvance>
  }
)

const isForeignCurrency = computed(
  () =>
    idDocumentToId(formAdvance.value.budget.currency) !==
    (formAdvance.value.project?.baseCurrency ?? defaultSettlementSettings.baseCurrency)
)

watch(isForeignCurrency, (foreign) => {
  if (!foreign) {
    formAdvance.value.exchangeRateDate = undefined
  } else if (!formAdvance.value.exchangeRateDate) {
    formAdvance.value.exchangeRateDate = new Date()
  }
})
</script>
