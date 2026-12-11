<template>
  <main class="container py-3">
    <h2 class="mb-3">{{ t('labels.projectReviewInbox') }}</h2>
    <TableElement
      v-if="loaded || entries.length"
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
import { type ProjectReviewSummary, reportTypesWithoutAdvance } from 'abrechnung-common/types.js'
import { computed } from 'vue'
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
const groups = await Promise.all(
  reportTypesWithoutAdvance.map(async (type) => {
    const result = await API.getter<ProjectReviewSummary<string>[]>(`projectReview/${type}`)
    return result.ok?.data.map((report) => ({ report, type }))
  })
)
const loaded = groups.every((group) => group !== undefined)
const reports = groups.flatMap((group) => group ?? [])
const entries = computed(() =>
  reports.map(({ type, report }) => ({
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
</script>
