<template>
  <div :class="APP_DATA && APP_DATA.organisations.length > 1 ? 'input-group' : ''">
    <OrganisationSelector
      :model-value="fixedOrganisation ?? organisation"
      :class="'col-' + props.orgSelectSplit"
      :update-user-org="props.updateUserOrg"
      :disabled="props.disabled || !!fixedOrganisation"
      @update:model-value="changeOrganisation" />

    <v-select
      :input-id="props.inputId"
      :options="projects"
      :modelValue="props.modelValue === undefined ? null : props.modelValue"
      :placeholder="t('labels.project')"
      @update:modelValue="selectProject"
      :filter="filter"
      :getOptionKey="(option: ProjectSimple) => option._id"
      :getOptionLabel="(option: ProjectSimple) => option.identifier"
      :disabled="props.disabled"
      :class="APP_DATA && APP_DATA.organisations.length > 1 ? 'col-' + (12 - props.orgSelectSplit) : ''">
      <template #option="{ identifier, name }: Project">
        <span>{{ identifier + (name ? ' ' + name : '') }}</span>
      </template>
      <template #selected-option="{ identifier, name }: Project">
        <span>{{ identifier + (name ? ' ' + name : '') }}</span>
      </template>
      <template v-if="props.required" #search="{ attributes, events }">
        <input class="vs__search" :required="!props.modelValue" v-bind="attributes" v-on="events">
      </template>
    </v-select>
  </div>
</template>

<script lang="ts" setup>
import { Project, ProjectSimple } from 'abrechnung-common/types.js'
import { computed, PropType, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import APP_LOADER from '@/dataLoader.js'
import OrganisationSelector from './OrganisationSelector.vue'

const { t } = useI18n()

const APP_DATA = APP_LOADER.data

const props = defineProps({
  modelValue: { type: Object as PropType<ProjectSimple<string> | null> },
  inputId: { type: String },
  fixedOrganisation: { type: String },
  required: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  updateUserOrg: { type: Boolean, default: false },
  orgSelectSplit: { type: Number as PropType<3 | 4 | 5 | 6>, default: 3 }
})
const emit = defineEmits<{ 'update:modelValue': [ProjectSimple<string> | null] }>()

function filter(options: (ProjectSimple<string> | Project<string>)[], search: string): ProjectSimple<string>[] {
  return options.filter((option) => {
    const identifier = option.identifier.toLowerCase().indexOf(search.toLowerCase()) > -1
    if (identifier) {
      return true
    }
    const fullProjectObject = option as Project
    return fullProjectObject.name && fullProjectObject.name.toLowerCase().indexOf(search.toLowerCase()) > -1
  })
}

await APP_LOADER.loadData()
const organisation = ref(
  props.modelValue?.organisation ?? (props.updateUserOrg ? APP_DATA.value?.user.settings.organisation?._id : undefined)
)
const projects = computed(() => {
  const orgId = props.fixedOrganisation ?? organisation.value
  const assigned = APP_DATA.value?.user.projects.assigned ?? []
  const assignedIds = new Set(assigned.map(({ _id }) => _id))
  const other = APP_DATA.value?.projects?.filter(({ _id }) => !assignedIds.has(_id)) ?? []
  return [...assigned, ...other].filter((project) => !orgId || project.organisation === orgId)
})

function selectProject(project: ProjectSimple<string> | null) {
  if (project) organisation.value = project.organisation
  emit('update:modelValue', project)
}

function changeOrganisation(selected: { _id: string }) {
  organisation.value = selected._id
  if (props.modelValue && props.modelValue.organisation !== selected._id) emit('update:modelValue', null)
}
</script>
