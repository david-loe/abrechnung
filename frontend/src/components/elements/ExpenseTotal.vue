<template>
  <small v-if="grossAmount !== undefined && currency" class="d-block text-secondary tnum" aria-live="polite">
    <span v-if="cost.positions.length > 1">{{ t('labels.total') }}: {{ formatter.currency(grossAmount, currency) }}</span>
    <template v-if="currency !== baseCurrency && invoiceDate">
      <span v-if="baseAmount !== undefined" class="d-block"
        >{{ t('labels.total') }}: {{ formatter.currency(baseAmount, baseCurrency) }}</span
      >
      <span v-else-if="report?.currency && !report.exchangeRateDate" class="d-block">{{
        t('alerts.reportExchangeRatePending', { currency: baseCurrency })
      }}</span>
      <span v-else-if="rate === null" class="d-block">{{ t('alerts.exchangeRateUnavailable') }}</span>
    </template>
  </small>
</template>

<script setup lang="ts">
import { BaseCurrency, type Cost, type ExpenseReport } from 'abrechnung-common/types.js'
import {
  datetimeToDateString,
  getCostBaseCurrencyAmount,
  getCostGrossAmount,
  multiplyAmountAndRound
} from 'abrechnung-common/utils/scripts.js'
import { computed, ref, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import API from '@/api.js'
import { formatter } from '@/formatter.js'

const props = defineProps<{
  baseCurrency: BaseCurrency
  cost: Cost<string>
  savedCost?: Cost<string>
  report?: Pick<ExpenseReport, 'currency' | 'exchangeRateDate' | 'exchangeRate'>
}>()
const { t } = useI18n()
const currency = computed(() => props.cost.currency?._id)
const invoiceDate = computed(() => datetimeToDateString(props.cost.date ?? ''))
const grossAmount = computed(() => {
  if (props.cost.positions.length && props.cost.positions.every((position) => Number.isFinite(position.grossAmount))) {
    return getCostGrossAmount(props.cost)
  }
})
const rate = ref<number | null>()
const baseAmount = computed(() => {
  if (grossAmount.value === undefined || typeof rate.value !== 'number') return
  if (props.report?.currency) return multiplyAmountAndRound(grossAmount.value, rate.value)
  return getCostBaseCurrencyAmount({ ...props.cost, exchangeRate: { date: invoiceDate.value, rate: rate.value } }, props.baseCurrency)
})

watchEffect(async (onCleanup) => {
  rate.value = undefined
  if (!currency.value || currency.value === props.baseCurrency || !invoiceDate.value) return
  if (props.report?.currency) {
    rate.value = props.report.exchangeRate
    return
  }

  const saved = props.savedCost
  if (saved?.exchangeRate && saved.currency._id === currency.value && datetimeToDateString(saved.exchangeRate.date) === invoiceDate.value) {
    rate.value = saved.exchangeRate.rate
    return
  }

  let current = true
  onCleanup(() => {
    current = false
  })
  const { ok } = await API.getter<number | null>(
    'currency/exchangeRate',
    { currency: currency.value, date: invoiceDate.value, baseCurrency: props.baseCurrency },
    {},
    { showAlert: false }
  )
  if (current) rate.value = ok?.data ?? null
})
</script>
