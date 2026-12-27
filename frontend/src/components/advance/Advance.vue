<template>
  <div class="d-flex align-items-start gap-2">
    <StatePipeline class="mb-4 flex-grow-1" :state="advance.state" :StateEnum="AdvanceState" />
    <div class="dropdown">
      <button
        type="button"
        class="btn btn-link link-body-emphasis p-0"
        data-bs-toggle="dropdown"
        data-bs-auto-close="outside"
        :aria-label="t('labels.actions')">
        <i class="bi bi-three-dots-vertical fs-3"></i>
      </button>
      <ul class="dropdown-menu dropdown-menu-end">
        <CopyReportLinkMenuItem :reference="advance.reference" report-model-name="Advance" />
      </ul>
    </div>
  </div>
  <table class="table mb-2">
    <tbody>
      <tr>
        <th scope="row">{{ t('labels.advanceRecipient') }}</th>
        <td>{{ `${formatter.name(advance.owner.name)}` }}</td>
      </tr>
      <tr>
        <th scope="row">{{ t('labels.reason') }}</th>
        <td>{{ advance.reason }}</td>
      </tr>
      <tr>
        <th scope="row">{{ t('labels.budget') }}</th>
        <td>
          <span class="tnum"><ConvertedMoney :base-currency="advance.project.baseCurrency" :money="advance.budget" /></span>
        </td>
      </tr>
      <tr v-if="isForeignCurrency">
        <th scope="row">{{ t('labels.exchangeRateDate') }}</th>
        <td>
          <span class="text-muted">{{ advance.exchangeRateDate ? formatter.date(advance.exchangeRateDate) : '—' }}</span>
          <template v-if="exchangeRate !== undefined">
            <span>&nbsp;-&nbsp;{{ formatter.float(exchangeRate) }}</span>
          </template>
        </td>
      </tr>
      <tr v-if="advance.offsetAgainst.length > 0">
        <th scope="row">{{ t('labels.offsetAgainst') }}</th>
        <td>
          <div class="mb-1" v-for="(report, index) in advance.offsetAgainst" :key="index">
            <small>
              <span class="me-2 tnum"><ConvertedMoney :base-currency="advance.project.baseCurrency" :money="report" /></span>
              <i
                v-if="APP_DATA && report.type !== 'offsetEntry'"
                :class="`bi bi-${APP_DATA.displaySettings.reportTypeIcons[getReportTypeFromModelName(report.type)]} me-1`"></i>
              <span>{{ report.subject }}</span>
            </small>
          </div>
        </td>
      </tr>
      <tr v-if="advance.state >= AdvanceState.APPROVED">
        <th scope="row">{{ t('labels.balance') }}</th>
        <td>
          <span class="tnum"><ConvertedMoney :base-currency="advance.project.baseCurrency" :money="advance.balance" /></span>
        </td>
      </tr>
      <tr v-if="advance.receivedOn">
        <th scope="row">{{ t('labels.receivedOn') }}</th>
        <td>{{ formatter.date(advance.receivedOn) }}</td>
      </tr>
      <tr>
        <th scope="row">{{ t('labels.project') }}</th>
        <td>{{ `${advance.project.identifier} ${advance.project.name}` }}</td>
      </tr>
      <tr v-if="advance.comments.length > 0">
        <th scope="row">{{ t('labels.comments') }}</th>
        <td>
          <div class="mb-1" v-for="comment in advance.comments" :key="comment._id">
            <small>
              <b>{{ `${formatter.name(comment.author.name, 'short')}: ` }}</b>
              <span>{{ comment.text }}</span>
            </small>
          </div>
        </td>
      </tr>
    </tbody>
  </table>
  <div class="mb-1 d-flex align-items-center">
    <slot name="buttons"></slot>
    <button
      type="button"
      v-if="advance.state >= State.BOOKABLE"
      class="btn btn-primary ms-auto"
      @click="
        showFile({
          endpoint: `${props.endpointPrefix}advance/report`,
          params: { _id: advance._id },
          filename: `${advance.name}.pdf`,
          isDownloading: isDownloadingFn()
        })
      "
      :title="t('labels.report')"
      :disabled="Boolean(isDownloading)">
      <span v-if="isDownloading" class="spinner-border spinner-border-sm"></span>
      <i v-else class="bi bi-file-earmark-pdf"></i>
      <span class="ms-1">{{ t('labels.showX', { X: t('labels.report') }) }}</span>
    </button>
  </div>
</template>
<script setup lang="ts">
import { AdvanceSimple, AdvanceState, getReportTypeFromModelName, idDocumentToId, State } from 'abrechnung-common/types.js'
import { computed, PropType, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ConvertedMoney from '@/components/elements/ConvertedMoney.vue'
import CopyReportLinkMenuItem from '@/components/elements/CopyReportLinkMenuItem.vue'
import StatePipeline from '@/components/elements/StatePipeline.vue'
import APP_LOADER from '@/dataLoader.js'
import { formatter } from '@/formatter.js'
import { showFile } from '@/helper.js'

const { t } = useI18n()

const props = defineProps({
  advance: { type: Object as PropType<AdvanceSimple<string>>, required: true },
  endpointPrefix: { type: String, default: '' }
})

const isDownloading = ref('')
const isDownloadingFn = () => isDownloading
const isForeignCurrency = computed(() => idDocumentToId(props.advance.budget.currency) !== props.advance.project.baseCurrency)
const exchangeRate = computed(() => props.advance.budget.exchangeRate?.rate)

await APP_LOADER.loadData()
const APP_DATA = APP_LOADER.data
</script>
