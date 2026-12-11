<template>
  <div class="mb-3">
    <label for="project-review-comment" class="form-label">{{ t('labels.returnReason') }}</label>
    <textarea id="project-review-comment" v-model="comment" class="form-control mb-2" rows="2"></textarea>
    <div class="d-flex flex-wrap gap-2">
      <button class="btn btn-success" type="button" :disabled="saving" @click="decide('approve')">
        {{ t('labels.approveProjectReview') }}
      </button>
      <TooltipElement v-if="!comment.trim()" :text="t('info.returnReasonRequired')" :animation="false">
        <button
          class="btn btn-secondary disabled pe-auto"
          type="button"
          aria-disabled="true"
          :aria-description="t('info.returnReasonRequired')">
          {{ t('labels.backToApplicant') }}
        </button>
      </TooltipElement>
      <button v-else class="btn btn-secondary" type="button" :disabled="saving" @click="decide('return')">
        {{ t('labels.backToApplicant') }}
      </button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import type { ReportTypeWithoutAdvance } from 'abrechnung-common/types.js'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import API from '@/api.js'
import TooltipElement from '@/components/elements/TooltipElement.vue'

const props = defineProps<{ reportId: string; reportType: ReportTypeWithoutAdvance }>()
const { t } = useI18n()
const router = useRouter()
const comment = ref('')
const saving = ref(false)

async function decide(action: 'approve' | 'return') {
  if (saving.value) return
  saving.value = true
  try {
    const body = action === 'return' ? { _id: props.reportId, comment: comment.value.trim() } : { _id: props.reportId }
    const result = await API.setter(`projectReview/${props.reportType}/${action}`, body)
    if (result.ok) await router.push('/projectReview')
  } finally {
    saving.value = false
  }
}
</script>
