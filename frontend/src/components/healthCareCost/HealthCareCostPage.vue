<template>
  <div>
    <ModalComponent
      ref="modalComp"
      :header="
        modalMode === 'add'
          ? t('labels.newX', { X: t('labels.' + modalObjectType) })
          : t('labels.editX', { X: t('labels.' + modalObjectType) })
      "
      @afterClose="modalMode === 'edit' ? resetModal() : null">
      <div v-if="healthCareCost._id">
        <ExpenseForm
          v-if="modalObjectType === 'expense'"
          :expense="modalObject as Partial<Expense<string>>"
          :disabled="isReadOnly"
          :loading="modalFormIsLoading"
          :mode="modalMode"
          :default-project="healthCareCost.project"
          :endpointPrefix="endpointPrefix"
          :ownerId="endpointPrefix === 'examine/' || viewOnly ? healthCareCost.owner._id : undefined"
          :show-next-button="modalMode === 'edit' && Boolean(getNext(modalObject as Expense<string>))"
          :show-prev-button="modalMode === 'edit' && Boolean(getPrev(modalObject as Expense<string>))"
          @add="postExpense"
          @edit="postExpense"
          @deleted="deleteExpense"
          @cancel="resetAndHide"
          @next="
            () => {
              const next = getNext(modalObject as Expense<string>)
              if (next) {
                showModal('edit', 'expense', next)
              } else {
                hideModal()
              }
            }
          "
          @prev="
            () => {
              const prev = getPrev(modalObject as Expense<string>)
              if (prev) {
                showModal('edit', 'expense', prev)
              } else {
                hideModal()
              }
            }
          " />
        <HealthCareCostForm
          v-else
          :mode="modalMode as 'add' | 'edit'"
          :healthCareCost="modalObject as HealthCareCostSimple<string>"
          :loading="modalFormIsLoading"
          :owner="healthCareCost.owner"
          :update-user-org="endpointPrefix !== 'examine/' && !viewOnly"
          :endpoint-prefix="endpointPrefix"
          @cancel="resetAndHide()"
          @edit="editHealthCareCostDetails" />
      </div>
    </ModalComponent>
    <div class="container py-3" v-if="healthCareCost._id">
      <div class="row">
        <div class="col">
          <nav aria-label="breadcrumb">
            <ol class="breadcrumb">
              <li class="breadcrumb-item" v-for="page of parentPages" :key="page.link">
                <router-link :to="page.link">{{ t(page.title) }}</router-link>
              </li>
              <li class="breadcrumb-item active" aria-current="page">
                <RefStringBadge :number="healthCareCost.reference" type="HealthCareCost" />
              </li>
            </ol>
          </nav>
        </div>
        <div class="col-auto">
          <HelpButton :examinerMails="examinerMails" :ref-string="refNumberToString(healthCareCost.reference, 'HealthCareCost')" />
        </div>
      </div>

      <div class="mb-2">
        <div class="row justify-content-between align-items-end">
          <div class="col-auto">
            <h2 class="m-0">{{ healthCareCost.name }}</h2>
          </div>
          <div class="col-auto">
            <div class="dropdown">
              <button
                aria-expanded="false"
                :aria-label="t('labels.menu')"
                type="button"
                class="button-reset nav-link link-body-emphasis clickable"
                data-bs-toggle="dropdown"
                data-bs-auto-close="outside">
                <i class="bi bi-three-dots-vertical fs-3"></i>
              </button>
              <ul class="dropdown-menu dropdown-menu-end">
                <CopyReportLinkMenuItem :reference="healthCareCost.reference" report-model-name="HealthCareCost" />
                <li>
                  <hr class="dropdown-divider">
                </li>
                <template v-if="endpointPrefix === 'examine/' && healthCareCost.state < State.BOOKABLE">
                  <li>
                    <div class="ps-3">
                      <div class="form-check form-switch">
                        <input
                          :aria-checked="isReadOnlySwitchOn"
                          class="form-check-input"
                          type="checkbox"
                          role="switch"
                          id="editHealthCareCost"
                          v-model="isReadOnlySwitchOn">
                        <label class="form-check-label text-nowrap" for="editHealthCareCost">
                          <span class="me-1"><i class="bi bi-lock"></i></span>
                          <span>{{ t('labels.readOnly') }}</span>
                        </label>
                      </div>
                    </div>
                  </li>
                  <li>
                    <hr class="dropdown-divider">
                  </li>
                </template>
                <li>
                  <button type="button" class="button-reset dropdown-item clickable" @click="downloadCSV">
                    <span class="me-1"><i class="bi bi-filetype-csv"></i></span>
                    <span>{{ t('csv.download') }}</span>
                  </button>
                </li>
                <li>
                  <hr class="dropdown-divider">
                </li>
                <li>
                  <button
                    class="button-reset"
                    type="button"
                    :class="'dropdown-item clickable' + (isReadOnly ? ' disabled' : '')"
                    @click="viewOnly ? null : showModal('edit', 'healthCareCost', healthCareCost)">
                    <span class="me-1"><i class="bi bi-pencil"></i></span>
                    <span>{{ t('labels.editX', { X: t('labels.XDetails', { X: t('labels.healthCareCost') }) }) }}</span>
                  </button>
                </li>
                <li>
                  <button
                    class="button-reset"
                    type="button"
                    :class="
                      'dropdown-item clickable' +
                      (viewOnly || (isReadOnly && endpointPrefix !== '' && healthCareCost.state < State.BOOKABLE) ? ' disabled' : '')
                    "
                    @click="
                      viewOnly || (isReadOnly && endpointPrefix !== '' && healthCareCost.state < State.BOOKABLE)
                        ? null
                        : deleteHealthCareCost()
                    ">
                    <span class="me-1"><i class="bi bi-trash"></i></span>
                    <span>{{ t('labels.delete') }}</span>
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <div class="text-secondary">
          {{
            (endpointPrefix === 'examine/' || viewOnly ? formatter.name(healthCareCost.owner.name) + ' - ' : '') +
            healthCareCost.project.identifier +
            (healthCareCost.project.name ? ' ' + healthCareCost.project.name : '')
          }}
        </div>
      </div>

      <StatePipeline
        class="mb-3"
        :state="healthCareCost.state"
        :StateEnum="HealthCareCostState"
        :project-reviewed="Boolean(healthCareCost.log?.[State.IN_PROJECT_REVIEW])" />

      <div class="row gy-3 justify-content-center">
        <div class="col-lg-8 col-12">
          <div class="row mb-3">
            <div class="col-auto">
              <button
                type="button"
                class="btn btn-secondary"
                @click="isReadOnly ? null : showModal('add', 'expense', undefined)"
                :disabled="isReadOnly">
                <i class="bi bi-plus-lg"></i>
                <span class="ms-1 d-none d-md-inline">{{ t('labels.addX', { X: t('labels.healthCareCost') }) }}</span>
                <span class="ms-1 d-md-none">{{ t('labels.healthCareCost') }}</span>
              </button>
            </div>
          </div>
          <div>
            <TableElement
              :rows-items="[12, 50, 100]"
              :rows-per-page="50"
              db-key="expenseTableHealthCareCost"
              fill-column="description"
              :empty-message="t('alerts.noData.healthCareCost')"
              :headers="[
                { text: 'labels.date', value: 'cost.date', sortable: true },
                { text: 'labels.description', value: 'description', sortable: true },
                { text: 'labels.amount', value: 'cost' },
                { text: '', value: 'note', width: 25 }
              ]"
              :items="healthCareCost.expenses"
              body-row-class-name="clickable"
              @click-row="(expense) => showModal('edit', 'expense', expense as Expense)"
              @update-sort="updateExpenseSorting">
              <template #item-cost.date="{ cost }: Expense">
                {{ formatter.dateWithYearIfNotCurrent(cost.date || '') }}
              </template>
              <template #item-cost="{ cost }: Expense">
                <div class="text-end tnum">{{ formatter.money(cost, healthCareCost.project.baseCurrency) }}</div>
              </template>
              <template #item-note="{ note }: Expense">
                <!-- biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: Only stops clicks from bubbling to the enclosing row; child controls handle keyboard interaction. -->
                <span v-if="note?.trim()" @click.stop>
                  <TooltipElement :text="note"><i class="bi bi-chat-left-text"></i></TooltipElement>
                </span>
              </template>
            </TableElement>
          </div>
        </div>
        <div class="col-lg-4 col-auto">
          <div
            v-if="endpointPrefix === 'examine/' && healthCareCost.state < HealthCareCostState.REVIEW_COMPLETED && hasUnusedAdvances"
            class="alert alert-info d-flex align-items-center"
            role="alert">
            <i class="bi bi-info-circle-fill me-2"></i>
            <div>
              {{ t('alerts.XHasUnusedAdvance', { X: formatter.name(healthCareCost.owner.name) }) }}
              <button
                type="button"
                class="button-reset clickable link-primary text-decoration-underline"
                @click="goToSettings(healthCareCost)">
                {{ t('labels.goToSettings') }}
              </button>
            </div>
          </div>
          <ValidationIssuesAlert
            :results="reviewResults"
            :expenses="healthCareCost.expenses"
            fallback-subject-label-key="labels.healthCareCost"
            @action="handleReviewIssueAction" />
          <div class="card">
            <div class="card-body">
              <h5 class="card-title mb-3">{{ t('labels.summary') }}</h5>
              <div>
                <AddUpTable
                  class="mb-4"
                  :add-up="healthCareCost.addUp"
                  :project="healthCareCost.project"
                  :showAdvanceOverflow="healthCareCost.state < State.BOOKABLE" />
                <div v-if="healthCareCost.comments.length > 0" class="mb-3 p-2 pb-0 bg-light-subtle">
                  <small>
                    <p v-for="comment of healthCareCost.comments" :key="comment._id">
                      <span class="fw-bold">{{ comment.author.name.givenName + ': ' }}</span>
                      <span>{{ comment.text }}</span>
                    </p>
                  </small>
                </div>
                <ProjectReviewActions
                  v-if="endpointPrefix === 'projectReview/' && healthCareCost.state === State.IN_PROJECT_REVIEW"
                  :report-id="healthCareCost._id"
                  report-type="healthCareCost" />
                <div v-else-if="healthCareCost.state < State.BOOKABLE" class="mb-3">
                  <label for="comment" class="form-label">{{ t('labels.comment') }}</label>
                  <CTextArea
                    id="comment"
                    v-model="healthCareCost.comment as string | undefined"
                    :disabled="isReadOnly && !(endpointPrefix === 'examine/' && healthCareCost.state === State.IN_REVIEW)" />
                </div>
                <div v-if="endpointPrefix === 'examine/'" class="mb-3">
                  <label for="bookingRemark" class="form-label">{{ t('labels.bookingRemark') }}</label>
                  <CTextArea
                    id="bookingRemark"
                    v-model="healthCareCost.bookingRemark"
                    :disabled="isReadOnly && !(endpointPrefix === 'examine/' && healthCareCost.state === State.IN_REVIEW)" />
                </div>
                <div v-if="healthCareCost.state === State.EDITABLE_BY_OWNER">
                  <TooltipElement v-if="!canEnterReview" :text="reviewDisabledTooltip">
                    <button type="button" class="btn btn-primary" disabled>
                      <i class="bi bi-pencil-square"></i>
                      <span class="ms-1">{{ t('labels.toExamination') }}</span>
                    </button>
                  </TooltipElement>
                  <button type="button" v-else @click="isReadOnly ? null : toExamination()" class="btn btn-primary" :disabled="isReadOnly">
                    <i class="bi bi-pencil-square"></i>
                    <span class="ms-1">{{ t('labels.toExamination') }}</span>
                  </button>
                </div>
                <template v-else-if="healthCareCost.state === State.IN_REVIEW">
                  <div v-if="endpointPrefix === 'examine/'" class="mb-3">
                    <a class="btn btn-primary" :href="mailToInsuranceLink" @click="completeReview()">
                      <i class="bi bi-pencil-square"></i>
                      <span class="ms-1">{{ t('labels.completeReview') }}</span>
                    </a>
                  </div>
                  <div>
                    <button
                      type="button"
                      class="btn btn-secondary"
                      @click="
                        viewOnly || (healthCareCost.editor._id !== healthCareCost.owner._id && endpointPrefix !== 'examine/')
                          ? null
                          : backToInWork()
                      "
                      :disabled="viewOnly || (healthCareCost.editor._id !== healthCareCost.owner._id && endpointPrefix !== 'examine/')">
                      <i class="bi bi-arrow-counterclockwise"></i>
                      <span class="ms-1">{{ t(endpointPrefix === 'examine/' ? 'labels.backToApplicant' : 'labels.editAgain') }}</span>
                    </button>
                  </div>
                </template>
                <template v-else-if="healthCareCost.state >= State.BOOKABLE">
                  <div>
                    <button
                      type="button"
                      class="btn btn-primary"
                      @click="
                        showFile({
                          endpoint: `${props.endpointPrefix}healthCareCost/report`,
                          params: { _id: healthCareCost._id },
                          filename: `${healthCareCost.name}.pdf`,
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
                  <div class="mt-2">
                    <a v-if="endpointPrefix === 'examine/'" class="btn btn-secondary" :href="mailToInsuranceLink">
                      <i class="bi bi-envelope"></i>
                      <span class="ms-1">{{ t('labels.mailToInsurance') }}</span>
                    </a>
                  </div>
                </template>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { type ValidationResult, Validator } from 'abrechnung-common/report/validator.js'
import { Expense, HealthCareCost, HealthCareCostSimple, HealthCareCostState, Organisation, State } from 'abrechnung-common/types.js'
import { getById, getTotalTotal, mailToLink, refNumberToString } from 'abrechnung-common/utils/scripts.js'
import { sortByPath } from 'abrechnung-common/utils/sort.js'
import type { PropType } from 'vue'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { UpdateSortArgument } from 'vue3-easy-data-table'
import API from '@/api.js'
import AddUpTable from '@/components/elements/AddUpTable.vue'
import CopyReportLinkMenuItem from '@/components/elements/CopyReportLinkMenuItem.vue'
import HelpButton from '@/components/elements/HelpButton.vue'
import ModalComponent from '@/components/elements/ModalComponent.vue'
import RefStringBadge from '@/components/elements/RefStringBadge.vue'
import StatePipeline from '@/components/elements/StatePipeline.vue'
import TableElement from '@/components/elements/TableElement.vue'
import CTextArea from '@/components/elements/TextArea.vue'
import TooltipElement from '@/components/elements/TooltipElement.vue'
import ValidationIssuesAlert from '@/components/elements/ValidationIssuesAlert.vue'
import type { ValidationIssueActionPayload } from '@/components/elements/validationIssueTypes'
import ExpenseForm from '@/components/healthCareCost/forms/ExpenseForm.vue'
import HealthCareCostForm from '@/components/healthCareCost/forms/HealthCareCostForm.vue'
import ProjectReviewActions from '@/components/ProjectReviewActions.vue'
import { getExaminerMails, getHasUnusedAdvances } from '@/components/scripts.js'
import APP_LOADER from '@/dataLoader.js'
import { formatter } from '@/formatter.js'
import { showFile } from '@/helper.js'
import { logger } from '@/logger.js'
import { downloadReportCSV } from '@/reportExport.js'
import { sessionState } from '@/session.js'

type ModalObject = Partial<Expense> | HealthCareCostSimple
type ModalObjectType = 'expense' | 'healthCareCost'
type ModalMode = 'add' | 'edit'

const healthCareCostValidator = new Validator({ requireReceipts: true })

const props = defineProps({
  _id: { type: String, required: true },
  parentPages: { type: Array as PropType<{ link: string; title: string }[]>, required: true },
  endpointPrefix: { type: String, default: '' },
  viewOnly: { type: Boolean, default: false }
})

const router = useRouter()
const { t } = useI18n()

const healthCareCost = ref<HealthCareCost<string>>({} as HealthCareCost<string>)
const modalObject = ref<ModalObject>({})
const modalMode = ref<ModalMode>('add')
const modalObjectType = ref<ModalObjectType>('expense')
const isReadOnlySwitchOn = ref(true)
const modalFormIsLoading = ref(false)

const hasUnusedAdvances = ref(false)

const isDownloading = ref('')
const isDownloadingFn = () => isDownloading

const isReadOnly = computed(() => {
  return (
    props.viewOnly ||
    !sessionState.isOnline.value ||
    ((healthCareCost.value.state > State.EDITABLE_BY_OWNER ||
      (healthCareCost.value.state === State.EDITABLE_BY_OWNER && props.endpointPrefix === 'examine/')) &&
      isReadOnlySwitchOn.value)
  )
})

const reviewResults = ref<ValidationResult[]>([])
const canEnterReview = computed(() => !reviewResults.value.some((issue: ValidationResult) => issue.severity === 'error'))
const reviewErrorCount = computed(() => reviewResults.value.filter((issue: ValidationResult) => issue.severity === 'error').length)
const reviewDisabledTooltip = computed(() => t('alerts.reviewBlockedByValidationErrorsX', { X: reviewErrorCount.value }))

const modalCompRef = useTemplateRef('modalComp')

function handleReviewIssueAction(payload: ValidationIssueActionPayload) {
  if (payload.type !== 'single-expense') {
    return
  }
  const expense = healthCareCost.value.expenses[payload.expenseIndex]
  if (!expense) {
    return
  }
  showModal('edit', 'expense', expense)
}

function showModal(mode: ModalMode, type: ModalObjectType, object?: ModalObject) {
  if (object) {
    modalObject.value = object
  } else if (modalObjectType.value !== type) {
    modalObject.value = {}
  }
  modalObjectType.value = type
  modalMode.value = mode
  if (modalCompRef.value?.modal) {
    modalCompRef.value.modal.show()
  }
}

function hideModal() {
  if (modalCompRef.value?.modal) {
    modalCompRef.value.hideModal()
  }
}

function downloadCSV() {
  downloadReportCSV(healthCareCost.value, formatter.locale, t)
}

function resetModal() {
  modalMode.value = 'add'
  modalObject.value = {}
}
function resetAndHide() {
  resetModal()
  hideModal()
}

async function deleteHealthCareCost() {
  const result = await API.deleter(`${props.endpointPrefix}healthCareCost`, { _id: props._id })
  if (result) {
    router.push({ path: props.parentPages[0].link })
  }
}

async function toExamination() {
  if (isReadOnly.value || !canEnterReview.value) {
    return
  }
  const result = await API.setter<HealthCareCost>(`${props.endpointPrefix}healthCareCost/underExamination`, {
    _id: healthCareCost.value._id,
    comment: healthCareCost.value.comment
  })
  if (result.ok) {
    router.push({ path: props.parentPages[0].link })
  }
}

async function backToInWork() {
  const result = await API.setter<HealthCareCost<string>>(`${props.endpointPrefix}healthCareCost/inWork`, {
    _id: healthCareCost.value._id,
    comment: healthCareCost.value.comment
  })
  if (result.ok) {
    if (props.endpointPrefix === 'examine/') {
      router.push({ path: '/examine/healthCareCost' })
    } else {
      setHealthCareCost(result.ok)
    }
  }
}

async function completeReview() {
  if (confirm(t('alerts.areYouSureCompleteReview'))) {
    const result = await API.setter<HealthCareCost<string>>('examine/healthCareCost/reviewCompleted', {
      _id: healthCareCost.value._id,
      comment: healthCareCost.value.comment,
      bookingRemark: healthCareCost.value.bookingRemark
    })
    if (result.ok) {
      setHealthCareCost(result.ok)
    }
  }
}

async function postExpense(expense: Partial<Expense>) {
  let headers: Record<string, string> = {}
  if (expense.cost?.receipts) {
    headers = { 'Content-Type': 'multipart/form-data' }
  }
  modalFormIsLoading.value = true
  const result = await API.setter<HealthCareCost<string>>(`${props.endpointPrefix}healthCareCost/expense`, expense, {
    headers,
    params: { parentId: healthCareCost.value._id }
  })
  modalFormIsLoading.value = false
  if (result.ok) {
    setHealthCareCost(result.ok)
    resetAndHide()
  }
}

async function deleteExpense(_id?: string) {
  if (_id) {
    modalFormIsLoading.value = true
    const result = await API.deleter(`${props.endpointPrefix}healthCareCost/expense`, { _id, parentId: props._id })
    modalFormIsLoading.value = false
    if (result) {
      setHealthCareCost(result as HealthCareCost<string>)
      resetAndHide()
    }
  }
}

async function editHealthCareCostDetails(updatedHealthCareCost: Partial<HealthCareCost>) {
  modalFormIsLoading.value = true
  const result = await API.setter<HealthCareCost<string>>(
    `${props.endpointPrefix}healthCareCost${props.endpointPrefix === 'examine/' ? '' : '/inWork'}`,
    updatedHealthCareCost
  )
  modalFormIsLoading.value = false
  if (result.ok) {
    setHealthCareCost(result.ok)
    resetAndHide()
  } else {
    await getHealthCareCost()
  }
}

async function getHealthCareCost() {
  const params = { _id: props._id, additionalFields: ['expenses'] }
  const result = (await API.getter<HealthCareCost<string>>(`${props.endpointPrefix}healthCareCost`, params)).ok
  if (result) {
    setHealthCareCost(result.data)
  }
}

async function setHealthCareCost(newHealthCareCost: HealthCareCost<string>) {
  healthCareCost.value = newHealthCareCost
  reviewResults.value = healthCareCostValidator
    .getValidationSummary(newHealthCareCost)
    .results.filter((issue: ValidationResult) => issue.severity === 'warning' || issue.severity === 'error')
  sortedExpenseIds = newHealthCareCost.expenses.map((e) => e._id)
  logger.info(`${t('labels.healthCareCost')}:`)
  logger.info(healthCareCost.value)
  if (props.endpointPrefix === 'examine/') {
    hasUnusedAdvances.value = await getHasUnusedAdvances(newHealthCareCost, props.endpointPrefix)
  }
}

let sortedExpenseIds: string[] = []

function updateExpenseSorting(sort: UpdateSortArgument) {
  if (sort.sortType === null) {
    sortedExpenseIds = healthCareCost.value.expenses.map((e) => e._id)
  } else {
    sortedExpenseIds = sortByPath(healthCareCost.value.expenses, sort.sortBy, { order: sort.sortType }).map((e) => e._id)
  }
}

function getNext(expense: Expense<string>): Expense<string> | undefined {
  const index = sortedExpenseIds.indexOf(expense._id)
  if (index === -1 || index + 1 === sortedExpenseIds.length) {
    return undefined
  }
  const next = getById(sortedExpenseIds[index + 1], healthCareCost.value.expenses)
  return next || undefined
}

function getPrev(expense: Expense<string>): Expense<string> | undefined {
  const index = sortedExpenseIds.indexOf(expense._id)
  if (index === -1 || index === 0) {
    return undefined
  }
  const prev = getById(sortedExpenseIds[index - 1], healthCareCost.value.expenses)
  return prev || undefined
}

function goToSettings(healthCareCost: HealthCareCost<string>) {
  showModal('edit', 'healthCareCost', healthCareCost)
}

await APP_LOADER.loadData()

try {
  await getHealthCareCost()
} catch {
  router.push({ path: props.parentPages[props.parentPages.length - 1].link })
}

let mailToInsuranceLink = ''
if (props.endpointPrefix === 'examine/') {
  const result = await API.getter<Organisation>('examine/healthCareCost/organisation', { _id: healthCareCost.value.project.organisation })
  if (result.ok) {
    const orga = result.ok.data
    const subject = t('mail.toInsurance.subject', { companyNumber: orga.companyNumber })
    const body = t('mail.toInsurance.body', {
      insuranceName: healthCareCost.value.insurance.name,
      owner: formatter.name(healthCareCost.value.owner.name),
      bankDetails: orga.bankDetails,
      organisationName: orga.name,
      amount: formatter.currency(getTotalTotal(healthCareCost.value.addUp), healthCareCost.value.project.baseCurrency),
      projectIdentifier: healthCareCost.value.project.identifier
    })
    mailToInsuranceLink = mailToLink([healthCareCost.value.insurance.email], subject, body)
  }
}

const examinerMails = await getExaminerMails('healthCareCost', props.endpointPrefix)
</script>
