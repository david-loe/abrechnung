import type { DelegationSummary } from 'abrechnung-common/types.js'
import { computed, ref } from 'vue'
import API from './api.js'
import { activeDelegation, delegationUnavailable } from './delegationContext.js'
import { registerSessionPurgeHandler, sessionState } from './session.js'

const delegations = ref<DelegationSummary[]>([])
export const incoming = computed(() => delegations.value.filter((entry) => entry.delegate._id === sessionState.authContext.value?.userId))
export const outgoing = computed(() => delegations.value.filter((entry) => entry.grantor._id === sessionState.authContext.value?.userId))
export const accepted = computed(() => incoming.value.filter((entry) => entry.accepted))
export const pending = computed(() => incoming.value.filter((entry) => !entry.accepted).length)

let generation = 0
export async function refreshDelegations() {
  if (!sessionState.isOnline.value || !sessionState.authContext.value) return
  const started = ++generation
  const response = await API.getter<DelegationSummary[]>('user/delegations', {}, {}, { showAlert: false })
  if (started !== generation || !response.ok) return
  delegations.value = response.ok.data
  if (activeDelegation && !accepted.value.some((entry) => entry._id === activeDelegation)) delegationUnavailable()
}

registerSessionPurgeHandler(() => {
  generation++
  delegations.value = []
})
