<template>
  <ReadOnlyBanner />
  <OfflineBanner ref="offlineBanner" />
  <template v-if="APP_DATA">
    <ModalComponent :header="t('delegation.switch')" ref="switchModal">
      <div class="list-group">
        <button
          type="button"
          class="list-group-item list-group-item-action"
          :class="{ active: !activeDelegation }"
          :aria-pressed="!activeDelegation"
          @click="switchAccount(null)">
          {{ t('delegation.self') }}
        </button>
        <button
          v-for="entry in accepted"
          :key="entry._id"
          type="button"
          class="list-group-item list-group-item-action"
          :class="{ active: activeDelegation === entry._id }"
          :aria-pressed="activeDelegation === entry._id"
          @click="switchAccount(entry._id)">
          {{ APP_DATA.formatter.name(entry.grantor.name) }}
        </button>
      </div>
    </ModalComponent>
    <ModalComponent :header="'🔍 ' + t('labels.search') + ': ' + searchInput" ref="searchResultModal">
      <Suspense>
        <TableElement
          :items="searchResult"
          :headers="[
            { text: 'labels.type', value: '_reportModelName' },
            { text: 'labels.label', value: 'name' },
            { text: 'labels.state', value: 'state' },
            { text: 'labels.owner', value: 'owner' }
          ]"
          body-row-class-name="clickable"
          @click-row="(r) => clickSearchResult(r as SearchResult & { _reportModelName: ReportModelName })">
          <template #customize-headers></template>
          <template #item-_reportModelName="{ _reportModelName }">
            <span :title="t(`labels.${getReportTypeFromModelName(_reportModelName)}`)">
              <i
                :key="icon"
                v-for="icon in APP_DATA.displaySettings.reportTypeIcons[getReportTypeFromModelName(_reportModelName)]"
                :class="`bi bi-${icon} me-1`"></i>
            </span>
          </template>
          <template #item-state="result">
            <StateBadge :state="result.state" :StateEnum="getStateEnumFromModelName(result._reportModelName)" />
          </template>
          <template #item-owner="{ owner }">{{ getNameFromUserId(idDocumentToId(owner)) }}</template>
        </TableElement>
      </Suspense>
    </ModalComponent>
  </template>

  <div v-if="activeDelegation && APP_DATA" class="bg-warning text-dark text-center py-1" role="status">
    <i class="bi bi-person-badge me-1"></i>{{ t('delegation.acting') }} · <strong>{{ APP_DATA.formatter.name(APP_DATA.user.name) }}</strong>
  </div>
  <HeaderComponent :language="APP_LOGIN_DATA?.language" @update:language="updateLanguage">
    <template v-if="APP_DATA">
      <li class="nav-item ms-lg-auto me-lg-auto">
        <form @submit.prevent="search">
          <div class="position-relative">
            <div v-if="loadingSearch" class="z-1 position-absolute top-50 end-0 translate-middle-y">
              <span class="spinner-border spinner-border-sm me-2"></span>
            </div>
            <input type="text" class="form-control" :placeholder="'🔍 ' + t('labels.search') + '...'" v-model="searchInput">
          </div>
        </form>
      </li>
      <template v-if="navigationItems.length <= 2">
        <li v-for="item in navigationItems" :key="item.path" class="nav-item d-flex align-items-center">
          <router-link :to="item.path" class="nav-link link-body-emphasis d-flex align-items-center">
            <i v-for="icon in item.icons" :key="icon" :class="'bi bi-' + icon"></i>
            <span class="ms-1">{{ item.label }}</span>
            <ActionCountBadge :count="item.count" />
          </router-link>
        </li>
      </template>
      <template v-else>
        <li class="nav-item dropdown me-2">
          <button
            aria-expanded="false"
            :aria-label="t('labels.menu')"
            type="button"
            class="button-reset nav-link link-body-emphasis d-flex align-items-center dropdown-toggle clickable position-relative"
            data-bs-toggle="dropdown">
            <i class="fs-4 bi bi-menu-down"></i>
            <span class="ms-1">{{ t('labels.menu') }}</span>
            <ActionCountBadge :count="actionCountState.total.value" class="menu-action-count position-absolute top-0 end-0" />
          </button>
          <ul class="dropdown-menu dropdown-menu-end">
            <template v-for="(group, i) in navigationGroups" :key="i">
              <li v-for="item in group" :key="item.path">
                <router-link :to="item.path" class="d-flex align-items-center dropdown-item">
                  <i v-for="icon in item.icons" :key="icon" :class="'fs-5 bi bi-' + icon"></i>
                  <span class="ms-1">{{ item.label }}</span>
                  <ActionCountBadge :count="item.count" class="ms-auto" />
                </router-link>
              </li>
              <li v-if="i !== navigationGroups.length - 1">
                <hr class="dropdown-divider">
              </li>
            </template>
          </ul>
        </li>
      </template>

      <li class="nav-item dropdown me-2">
        <button
          aria-expanded="false"
          :aria-label="t('labels.menu')"
          type="button"
          class="button-reset nav-link link-body-emphasis d-flex align-items-center dropdown-toggle clickable"
          data-bs-toggle="dropdown">
          <i class="fs-4 bi bi-person-circle"></i>
          <span class="ms-1">{{ activeDelegation ? APP_DATA.formatter.name(APP_DATA.user.name) : APP_DATA.user.name.givenName }}</span>
          <span v-if="activeDelegation" class="ms-2 rounded-circle bg-warning p-1" aria-hidden="true"></span>
          <span
            v-if="pending"
            class="ms-1 rounded-circle bg-danger p-1"
            :aria-label="t('delegation.pendingCount', { count: pending })"></span>
        </button>
        <ul class="dropdown-menu dropdown-menu-end">
          <li>
            <router-link v-if="!activeDelegation" to="/user/settings" class="d-flex align-items-center dropdown-item">
              <i class="fs-4 bi bi-gear"></i>
              <span class="ms-1">{{ t('labels.userSettings') }}</span><ActionCountBadge :count="pending" />
            </router-link>
            <button v-else type="button" class="d-flex align-items-center dropdown-item" @click="switchAccount(null, '/user/settings')">
              <i class="fs-4 bi bi-gear"></i>
              <span class="ms-1">{{ t('delegation.ownSettings') }}</span><ActionCountBadge :count="pending" />
            </button>
          </li>
          <li v-if="accepted.length || activeDelegation">
            <button type="button" class="d-flex align-items-center dropdown-item" @click="switchModal?.modal?.show()">
              <i class="fs-4 bi bi-people"></i>
              <span class="ms-1">{{ t('delegation.switch') }}</span>
              <span v-if="activeDelegation" class="ms-2 rounded-circle bg-warning p-1" aria-hidden="true"></span>
            </button>
          </li>
          <template v-if="!activeDelegation && isMobile && !alreadyInstalled && !offlineBannerRef?.isOffline">
            <li>
              <hr class="dropdown-divider">
            </li>
            <li>
              <button type="button" @click="showInstallBanner" class="d-flex align-items-center dropdown-item">
                <i class="fs-4 bi bi-box-arrow-down"></i>
                <span class="ms-1">{{ t('labels.installApp') }}</span>
              </button>
            </li>
          </template>
          <li>
            <hr class="dropdown-divider">
          </li>
          <li>
            <button type="button" class="button-reset d-flex align-items-center dropdown-item clickable" @click="logout">
              <i class="fs-4 bi bi-box-arrow-left"></i>
              <span class="ms-1">{{ t('headlines.logout') }}</span>
            </button>
          </li>
        </ul>
      </li>
    </template>
  </HeaderComponent>

  <div v-if="loadState !== 'LOADED'" class="position-absolute top-50 start-50 translate-middle">
    <div class="spinner-grow me-3" role="status"><span class="visually-hidden">Loading...</span></div>
    <div class="spinner-grow me-3" role="status"><span class="visually-hidden">Loading...</span></div>
    <div class="spinner-grow" role="status"><span class="visually-hidden">Loading...</span></div>
  </div>
  <fieldset class="position-relative" :disabled="delegationOffline" :class="{ 'pe-none': delegationOffline }">
    <AlertComponent />
    <router-view :class="loadState === 'LOADED' ? 'd-block' : 'd-none'" v-slot="{ Component, route }">
      <template v-if="Component">
        <Suspense>
          <template #default>
            <component :is="Component" :key="route.meta.remountOnPathChange ? route.path : undefined"></component>
          </template>
          <template #fallback></template>
        </Suspense>
      </template>
    </router-view>
  </fieldset>
  <FooterComponent :version="APP_DATA?.settings.version" />
  <Suspense>
    <template #default>
      <InstallationBanner
        ref="installBanner"
        v-if="!activeDelegation && loadState === 'LOADED' && APP_DATA?.user && !offlineBannerRef?.isOffline && !alreadyInstalled" />
    </template>
    <template #fallback>Loading.. </template>
  </Suspense>
</template>

<script lang="ts" setup>
import {
  ActionAccess,
  AnyState,
  accesses,
  actionAccesses,
  getReportTypeFromModelName,
  getStateEnumFromModelName,
  IdDocument,
  idDocumentToId,
  Locale,
  Name,
  ReportModelName,
  refStringRegexLax,
  User
} from 'abrechnung-common/types.js'
import { getById } from 'abrechnung-common/utils/scripts.js'
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { actionCountState, refreshActionCounts, startActionCountUpdates } from '@/actionCounts.js'
import API from '@/api.js'
import ActionCountBadge from '@/components/elements/ActionCountBadge.vue'
import AlertComponent from '@/components/elements/AlertComponent.vue'
import FooterComponent from '@/components/elements/FooterComponent.vue'
import HeaderComponent from '@/components/elements/HeaderComponent.vue'
import InstallationBanner from '@/components/elements/InstallationBanner.vue'
import ModalComponent from '@/components/elements/ModalComponent.vue'
import OfflineBanner from '@/components/elements/OfflineBanner.vue'
import ReadOnlyBanner from '@/components/elements/ReadOnlyBanner.vue'
import StateBadge from '@/components/elements/StateBadge.vue'
import TableElement from '@/components/elements/TableElement.vue'
import APP_LOADER from '@/dataLoader.js'
import { getRouteForReport, getRouteForReportReference, isMobile, subscribeToPush } from '@/helper.js'
import { activeDelegation, changeDelegation, consumeDelegationNotice } from './delegationContext.js'
import { accepted, pending, refreshDelegations } from './delegations.js'
import { beginLogout, completeLogout, sessionState } from './session.js'
import { confirmAccountSwitch } from './useUnsavedChangesGuard.js'

const router = useRouter()
const { t } = useI18n()

const APP_DATA = APP_LOADER.data
const APP_LOGIN_DATA = APP_LOADER.loginData
const loadState = APP_LOADER.state
const delegationOffline = computed(() => Boolean(activeDelegation) && !sessionState.isOnline.value)
const alreadyInstalled = window.matchMedia('(display-mode: standalone)').matches
const actionCounts = actionCountState.counts

const switchModal = useTemplateRef('switchModal')
function switchAccount(id: string | null, path = '/user') {
  if (id === activeDelegation && path === '/user') {
    void switchModal.value?.hideModal()
    return
  }
  if (confirmAccountSwitch(t('alerts.unsavedChangesWillBeLost'))) changeDelegation(id, path)
}
const installationBannerRef = useTemplateRef('installBanner')
const offlineBannerRef = useTemplateRef('offlineBanner')

async function logout() {
  await beginLogout()
  if (sessionState.isOnline.value) {
    const success = await API.deleter('auth/logout', {}, false, { success: false, error: true })
    if (success) await completeLogout()
  }
  if (activeDelegation) changeDelegation(null, '/login')
  else await router.replace({ path: '/login' })
}
async function updateLanguage(locale: Locale) {
  if (APP_LOGIN_DATA.value) {
    APP_LOGIN_DATA.value.language = locale
  }
  if (APP_DATA.value && !activeDelegation) {
    APP_DATA.value.user.settings.language = locale
    APP_DATA.value.user.settings.hasUserSetLanguage = true
    await API.setter('user/settings', { language: locale, hasUserSetLanguage: true } as Partial<User['settings']>, {}, false)
  }
}

interface NavigationItem {
  path: string
  label: string
  icons: string[]
  count: number
}

const navigationGroups = computed(() => {
  const data = APP_DATA.value
  if (!data) return []

  const groups: Record<string, NavigationItem[]> = {}
  const counts = actionCounts.value
  for (const access of accesses) {
    if (!data.user.access[access] || access.includes(':')) continue
    const prefix = access.split('/')[0]
    groups[prefix] ??= []
    groups[prefix].push({
      path: '/' + access,
      label: t('accesses.' + access),
      icons: data.displaySettings.accessIcons[access],
      count: counts && actionAccesses.includes(access as ActionAccess) ? counts[access as ActionAccess] : 0
    })
  }
  const { user: home, ...otherGroups } = groups
  const ordered = home ? [home] : []
  if (!activeDelegation && counts?.projectReview) {
    ordered.push([
      { path: '/projectReview', label: t('labels.projectReviewInbox'), icons: ['clipboard-check'], count: counts.projectReview }
    ])
  }
  return [...ordered, ...Object.values(otherGroups)]
})
const navigationItems = computed(() => navigationGroups.value.flat())

function showInstallBanner() {
  if (installationBannerRef.value) {
    installationBannerRef.value.showBanner()
  }
}

type SearchResult = { state: AnyState; _id: string; name: string; owner: IdDocument<string> }
const searchInput = ref('')
const searchResult = ref([] as SearchResult[])
const loadingSearch = ref(false)

const searchResultModalRef = useTemplateRef('searchResultModal')

async function search() {
  const term = searchInput.value.trim()
  if (APP_DATA.value && term) {
    loadingSearch.value = true
    if (refStringRegexLax.exec(term)) {
      const route = await getRouteForReportReference(APP_DATA.value.user, term)
      if (route) {
        router.push(route)
        searchInput.value = ''
      }
    } else {
      const result = await API.getter<SearchResult[]>('search', { term, limit: 50 })
      if (result.ok) {
        searchResult.value = result.ok.data
        searchResultModalRef.value?.modal?.show()
      }
    }
    loadingSearch.value = false
  }
}

function clickSearchResult(result: SearchResult & { _reportModelName: ReportModelName }) {
  if (APP_DATA.value) {
    const route = getRouteForReport(APP_DATA.value?.user, result, result._reportModelName)
    router.push(route)
    searchResultModalRef.value?.hideModal()
    searchInput.value = ''
  }
}

function getNameFromUserId(userId: string) {
  if (APP_DATA.value) {
    let name: Name | undefined
    if (userId === APP_DATA.value.user._id) {
      name = APP_DATA.value.user.name
    } else if (APP_DATA.value.users) {
      name = getById(userId, APP_DATA.value.users)?.name
    }
    return APP_DATA.value.formatter.name(name, 'short')
  }
  return ''
}

onMounted(() => {
  startActionCountUpdates()
  window.addEventListener('focus', refreshDelegations)
  window.addEventListener('online', refreshDelegations)
  document.addEventListener('visibilitychange', refreshVisibleDelegations)
  if (consumeDelegationNotice()) API.addAlert({ title: t('delegation.unavailable'), type: 'danger' })
  if (!offlineBannerRef.value?.isOffline) {
    subscribeToPush()
  }
})

function refreshVisibleDelegations() {
  if (document.visibilityState === 'visible') void refreshDelegations()
}
onBeforeUnmount(() => {
  window.removeEventListener('focus', refreshDelegations)
  window.removeEventListener('online', refreshDelegations)
  document.removeEventListener('visibilitychange', refreshVisibleDelegations)
})
watch(
  APP_DATA,
  (data) => {
    if (data) {
      void refreshActionCounts()
      void refreshDelegations()
    }
  },
  { immediate: true }
)
</script>

<style scoped>
/* Bootstrap makes modal content clickable even when its parent ignores pointer events. */
fieldset:disabled :deep(.modal-content) {
  pointer-events: none;
}

.menu-action-count {
  /* biome-ignore lint/complexity/noImportantStyles: Override the badge’s Bootstrap margin utility when positioning the menu count. */
  margin-left: 0 !important;
  padding: 0.2em 0.45em;
  font-size: 0.625rem;
}
</style>
