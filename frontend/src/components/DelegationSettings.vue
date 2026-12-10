<template>
  <section class="card mb-4">
    <div class="card-body">
      <h3 class="h5">{{ t('delegation.outgoing') }}</h3>
      <form class="mb-3" @submit.prevent="invite">
        <label class="form-label" for="delegate-email">{{ t('delegation.email') }}</label>
        <input
          id="delegate-email"
          v-model.trim="email"
          type="email"
          :disabled="busy"
          required
          class="form-control mb-2"
          @input="confirmed = false">
        <div class="form-check mb-3">
          <input id="delegate-consent" v-model="confirmed" class="form-check-input" type="checkbox" :disabled="busy" required>
          <label for="delegate-consent" class="form-check-label">{{
            t('delegation.consent', { person: email || t('delegation.person') })
          }}</label>
        </div>
        <button type="submit" class="btn btn-primary" :disabled="busy || !confirmed || !email">{{ t('delegation.invite') }}</button>
      </form>
      <div v-for="entry in outgoing" :key="entry._id" class="d-flex align-items-center gap-2 border-top py-2 flex-wrap">
        <span>{{ formatter.name(entry.delegate.name) }}</span>
        <span class="badge text-bg-secondary">{{ t(entry.accepted ? 'delegation.accepted' : 'delegation.pending') }}</span>
        <button type="button" class="btn btn-sm btn-outline-danger ms-auto" :disabled="busy" @click="remove(entry._id)">
          {{ t('delegation.revoke') }}
        </button>
      </div>
    </div>
  </section>
  <section id="received-delegations" ref="receivedDelegations" class="card mb-4">
    <div class="card-body">
      <h3 class="h5">{{ t('delegation.incoming') }}<ActionCountBadge :count="pending" /></h3>
      <p v-if="!incoming.length" class="mb-0">{{ t('delegation.none') }}</p>
      <div v-for="entry in incoming" :key="entry._id" class="d-flex align-items-center gap-2 border-top py-2 flex-wrap">
        <span>{{ formatter.name(entry.grantor.name) }}</span>
        <span class="badge text-bg-secondary">{{ t(entry.accepted ? 'delegation.accepted' : 'delegation.pending') }}</span>
        <div class="ms-auto d-flex gap-2">
          <button type="button" v-if="!entry.accepted" class="btn btn-sm btn-primary" :disabled="busy" @click="accept(entry._id)">
            {{ t('delegation.accept') }}
          </button>
          <button type="button" class="btn btn-sm btn-outline-danger" :disabled="busy" @click="remove(entry._id)">
            {{ t(entry.accepted ? 'delegation.end' : 'delegation.decline') }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import API from '@/api.js'
import { incoming, outgoing, pending, refreshDelegations } from '@/delegations.js'
import { formatter } from '@/formatter.js'
import ActionCountBadge from './elements/ActionCountBadge.vue'

const { t } = useI18n()
const email = ref('')
const confirmed = ref(false)
const busy = ref(false)
const route = useRoute()
const receivedDelegations = useTemplateRef('receivedDelegations')

onMounted(() => {
  if (route.hash === '#received-delegations') receivedDelegations.value?.scrollIntoView()
})

async function invite() {
  if (!confirmed.value || busy.value) return
  busy.value = true
  const result = await API.setter<string>('user/delegations', { email: email.value, confirmed: confirmed.value })
  if (result.ok) {
    email.value = ''
    confirmed.value = false
  }
  await refreshDelegations()
  busy.value = false
}

async function accept(_id: string) {
  busy.value = true
  await API.setter('user/delegations/accept', { _id })
  await refreshDelegations()
  busy.value = false
}

async function remove(_id: string) {
  busy.value = true
  await API.deleter('user/delegations', { _id })
  await refreshDelegations()
  busy.value = false
}
</script>
