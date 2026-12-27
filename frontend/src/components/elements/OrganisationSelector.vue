<template>
  <select
    v-if="APP_DATA"
    :class="'form-select' + (APP_DATA.organisations.length > 1 ? '' : ' d-none')"
    :value="typeof modelValue === 'string' ? modelValue : (modelValue?._id ?? '')"
    :disabled="disabled"
    :required="required"
    @change="changeOrganisation">
    <option v-if="!modelValue" disabled value="">{{ t('labels.organisation') }}</option>
    <option v-for="organisation in APP_DATA.organisations" :value="organisation._id" :key="organisation._id">
      {{ organisation.name }}
    </option>
  </select>
</template>

<script lang="ts" setup>
import { OrganisationSimple } from 'abrechnung-common/types.js'
import { getById } from 'abrechnung-common/utils/scripts.js'
import { useI18n } from 'vue-i18n'
import APP_LOADER from '@/dataLoader.js'
import { activeDelegation } from '@/delegationContext.js'
import API from '../../api.js'

const { t } = useI18n()
const props = defineProps<{
  modelValue?: OrganisationSimple<string> | string | null
  required?: boolean
  disabled?: boolean
  updateUserOrg?: boolean
}>()

const emit = defineEmits<{ 'update:modelValue': [OrganisationSimple<string>] }>()

await APP_LOADER.loadData()
const APP_DATA = APP_LOADER.data

async function changeOrganisation(event: Event) {
  if (!APP_DATA.value) return
  const organisation = getById((event.target as HTMLSelectElement).value, APP_DATA.value.organisations)
  if (!organisation) return
  const selected = { _id: organisation._id, name: organisation.name }
  emit('update:modelValue', selected)
  if (props.updateUserOrg && !activeDelegation) {
    APP_DATA.value.user.settings.organisation = selected
    await API.setter('user/settings', { organisation: selected._id }, {}, false)
  }
}
</script>
