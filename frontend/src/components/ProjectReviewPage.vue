<template>
  <main class="container py-3">
    <h2 class="mb-3">{{ t('labels.projectReviewInbox') }}</h2>
    <div v-if="failedTypes.length" role="alert" class="alert alert-warning">
      {{ t('labels.projectReviewLoadFailed', { types: failedTypes.map((type) => t(`labels.${type}`)).join(', ') }) }}
      <button type="button" class="btn btn-link" :disabled="loading" @click="loadReports(failedTypes)">{{ t('labels.retry') }}</button>
    </div>
    <TableElement
      v-if="!failedTypes.length || entries.length"
      db-key="projectReview"
      :items="entries"
      :headers="headers"
      sort-by="submittedOn"
      :empty-message="t('labels.noProjectReviews')">
      <template #header-type><span class="visually-hidden">{{ t('labels.type') }}</span></template>
      <template #item-type="{ type, icons }">
        <span role="img" :aria-label="type" :title="type" class="text-nowrap">
          <i v-for="icon in icons" :key="icon" :class="`bi bi-${icon}`" aria-hidden="true"></i>
        </span>
      </template>
      <template #item-name="{ name, path }">
        <RouterLink
          :to="path"
          :title="name"
          class="fw-semibold link-body-emphasis link-underline-opacity-0 link-underline-opacity-75-hover"
          >{{
            name
          }}</RouterLink
        >
      </template>
      <template #item-submittedOn="{ submittedOn }">
        <time v-if="submittedOn" :datetime="submittedOn" :title="appData.formatter.dateTime(submittedOn)" class="tnum">
          {{ appData.formatter.date(submittedOn) }}
        </time>
      </template>
      <template #item-amount="{ amount, currency }">
        <span class="tnum fw-semibold text-nowrap">{{ appData.formatter.currency(amount, currency) }}</span>
      </template>
    </TableElement>
  </main>
</template>

<script setup lang="ts">
import { type ProjectReviewSummary, type ReportTypeWithoutAdvance, reportTypesWithoutAdvance } from 'abrechnung-common/types.js'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import API from '@/api.js'
import TableElement from '@/components/elements/TableElement.vue'
import APP_LOADER from '@/dataLoader.js'

const { t } = useI18n()
const appData = await APP_LOADER.loadData()
const headers = [
  { text: 'labels.type', value: 'type', width: 40 },
  { text: 'labels.label', value: 'name', sortable: true },
  { text: 'labels.project', value: 'project', sortable: true },
  { text: 'labels.owner', value: 'owner', sortable: true },
  { text: 'labels.total', value: 'amount', sortable: true },
  { text: 'labels.submittedOn', value: 'submittedOn', sortable: true }
]
const groups = ref<Partial<Record<ReportTypeWithoutAdvance, ProjectReviewSummary<string>[]>>>({})
const failedTypes = computed(() => reportTypesWithoutAdvance.filter((type) => !groups.value[type]))
const loading = ref(false)

async function loadReports(types: readonly ReportTypeWithoutAdvance[]) {
  loading.value = true
  try {
    await Promise.all(
      types.map(async (type) => {
        const result = await API.getter<ProjectReviewSummary<string>[]>(`projectReview/${type}`, {}, {}, { showAlert: false })
        if (result.ok) groups.value[type] = result.ok.data
      })
    )
  } finally {
    loading.value = false
  }
}

await loadReports(reportTypesWithoutAdvance)
const entries = computed(() =>
  reportTypesWithoutAdvance.flatMap((type) =>
    (groups.value[type] ?? []).map((report) => ({
      name: report.name,
      path: `/projectReview/${type}/${report._id}`,
      type: t(`labels.${type}`),
      icons: appData.displaySettings.reportTypeIcons[type],
      submittedOn: report.submittedOn,
      amount: report.amount,
      currency: report.currency,
      project: report.project.identifier,
      owner: appData.formatter.name(report.owner.name)
    }))
  )
)
</script>
