<template>
  <div v-if="APP_DATA && organisation && schema">
    <div v-if="APP_DATA.organisations.length > 1" class="mb-3">
      <label class="form-label" for="travelSettingsOrganisation">{{ t('labels.organisation') }}</label>
      <OrganisationSelector
        id="travelSettingsOrganisation"
        :model-value="organisation._id"
        :disabled="saving"
        @update:model-value="(selected) => (organisationId = selected._id)" />
    </div>
    <p v-if="baseCountries.length === 1">
      {{ t('labels.baseCountry') }} · {{ getById(organisation.travelSettings.baseCountry, APP_DATA.countries)?.name[locale as Locale] }}
    </p>
    <Vueform
      :key="organisation._id"
      ref="form"
      :schema="schema"
      :endpoint="false"
      :default="defaults"
      @submit="(form$: { data: Omit<TravelSettings, 'baseCountry'> }) => postTravelSettings(form$.data)"
      @keydown.ctrl.s.prevent="(event: KeyboardEvent) => !event.repeat && formRef?.submit()" />
  </div>
</template>

<script lang="ts" setup>
import type { VueformSchema } from '@vueform/vueform'
import { validDistancePeriods } from 'abrechnung-common/travel/lumpSums.js'
import { baseCountries, type Locale, type TravelSettings } from 'abrechnung-common/types.js'
import { datetimeToDateString, getById } from 'abrechnung-common/utils/scripts.js'
import { computed, onMounted, ref, shallowRef, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import API from '@/api.js'
import OrganisationSelector from '@/components/elements/OrganisationSelector.vue'
import APP_LOADER from '@/dataLoader.js'
import { cloneFormValue } from '@/useUnsavedChangesGuard.js'

const APP_DATA = APP_LOADER.data
const { t, locale } = useI18n()
const formRef = useTemplateRef('form')
const schema = shallowRef<Record<string, VueformSchema>>()
const saving = ref(false)
const organisationId = ref('')
const organisation = computed(() => APP_DATA.value && getById(organisationId.value, APP_DATA.value.organisations))
const defaults = computed(() => {
  if (!organisation.value) return
  const settings = cloneFormValue(organisation.value.travelSettings)
  for (const rate of settings.distanceRefunds) {
    rate.validFrom = datetimeToDateString(rate.validFrom)
    if (rate.validUntil) rate.validUntil = datetimeToDateString(rate.validUntil)
  }
  return settings
})

async function postTravelSettings(data: Omit<TravelSettings, 'baseCountry'>) {
  const org = organisation.value
  if (!org || saving.value) return
  saving.value = true
  try {
    const travelSettings = {
      baseCountry: org.travelSettings.baseCountry,
      ...data,
      distanceRefunds: (data.distanceRefunds ?? []).map((rate) => ({ ...rate, validUntil: rate.validUntil || null }))
    }
    if (!validDistancePeriods(travelSettings.distanceRefunds)) {
      API.addAlert({ title: t('alerts.invalidDistancePeriods'), type: 'danger' })
      return
    }
    const result = await API.setter<TravelSettings>('admin/travelSettings', { organisation: org._id, travelSettings })
    if (result.ok) org.travelSettings = result.ok
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  const app = await APP_LOADER.loadData()
  const preferred = app.user.settings.organisation
  if (!app.organisations.length) return
  organisationId.value = (preferred && getById(preferred._id, app.organisations))?._id ?? app.organisations[0]._id
  const result = await API.getter<Record<string, VueformSchema>>('admin/travelSettings/form')
  if (result.ok) {
    schema.value = {
      ...result.ok.data,
      buttons: {
        type: 'group',
        schema: { submit: { type: 'button', submits: true, buttonLabel: t('labels.save'), full: true, columns: { container: 6 } } }
      }
    }
  }
})
</script>
