import { GETResponse, SETResponse } from 'abrechnung-common/types.js'
import axios, { AxiosRequestConfig } from 'axios'
import { Reactive, reactive } from 'vue'
import { cookieWriteConfig } from './csrf.js'
import { activeDelegation, delegationUnavailable } from './delegationContext.js'
import ENV from './env.js'
import { eventBus } from './eventBus.js'
import i18n from './i18n.js'
import { logger } from './logger.js'
import { purgeSession, sessionState } from './session.js'

export interface Alert {
  type: 'danger' | 'success'
  title: string
  message?: string
  id?: number
  ttl?: number
}

export interface APICallOptions {
  config?: AxiosRequestConfig
  showAlert?: { success: boolean; error: boolean }
}

// These read-only reference lists are shared by all authenticated users.
const sharedReads = new Set([
  'currency',
  'currency/exchangeRate',
  'country',
  'settings',
  'travelSettings',
  'healthInsurance',
  'organisation',
  'category',
  'specialLumpSums',
  'displaySettings',
  'printerSettings'
])

function endpointUrl(endpoint: string, method: 'GET' | 'POST' | 'DELETE') {
  const personal = endpoint.startsWith('auth/') || (method === 'GET' && (endpoint === 'user/delegations' || sharedReads.has(endpoint)))
  const prefix = activeDelegation && !personal ? `delegated/${encodeURIComponent(activeDelegation)}/` : ''
  return `${ENV.VITE_BACKEND_URL}/${prefix}${endpoint}`
}

class API {
  alerts: Reactive<Alert[]>
  private loginRedirectHandler?: () => void

  constructor() {
    this.alerts = reactive([])
  }

  async getter<T>(
    endpoint: string,
    params: AxiosRequestConfig['params'] = {},
    config: AxiosRequestConfig = {},
    options: { showAlert?: boolean; handleAuthenticationError?: boolean } = {}
  ): Promise<{ ok?: GETResponse<T>; error?: unknown }> {
    const { showAlert = true, handleAuthenticationError = true } = options
    try {
      const res = await axios.get(endpointUrl(endpoint, 'GET'), Object.assign({ params: params, withCredentials: true }, config))
      if (config.responseType === 'blob') {
        return { ok: { data: res.data, meta: { count: 1, page: 1, limit: 1, countPages: 1 } } }
      }
      return { ok: res.data }
    } catch (error: unknown) {
      if (axios.isCancel(error)) return { error }
      if (
        config.responseType === 'blob' &&
        axios.isAxiosError(error) &&
        error.response &&
        error.response.data instanceof Blob &&
        error.response.data.type === 'application/json'
      ) {
        error.response.data = JSON.parse(await error.response.data.text())
      }
      return this.#handleError(error, showAlert, { handleAuthenticationError, redirectOnUnauthorized: true })
    }
  }
  async setter<T>(
    endpoint: string,
    data: unknown,
    config: AxiosRequestConfig = {},
    showAlert = true
  ): Promise<{ ok?: T; error?: unknown }> {
    if (!sessionState.isOnline.value) return { error: new Error('Offline mode is read-only') }
    try {
      const url = endpointUrl(endpoint, 'POST')
      const res = await axios.post(url, data, await cookieWriteConfig(url, config))
      if (showAlert) this.addAlert({ title: i18n.global.t(res.data.message), type: 'success' })
      eventBus.dispatchEvent(new CustomEvent('api-mutation-succeeded', { detail: { endpoint, method: 'POST' } }))
      return { ok: (res.data as SETResponse<T>).result }
    } catch (error: unknown) {
      return this.#handleError(error, showAlert)
    }
  }
  async deleter(
    endpoint: string,
    params: { _id?: string; parentId?: string } & Record<string, unknown>,
    ask = true,
    showAlert = { success: true, error: true }
  ): Promise<boolean | unknown> {
    if (!sessionState.isOnline.value && endpoint !== 'auth/logout') return false
    if (ask) {
      if (!confirm(i18n.global.t('alerts.areYouSureDelete'))) {
        return false
      }
    }
    try {
      const url = endpointUrl(endpoint, 'DELETE')
      const res = await axios.delete(url, await cookieWriteConfig(url, { params }))
      if (showAlert.success) this.addAlert({ message: '', title: i18n.global.t('alerts.successDeleting'), type: 'success' })
      eventBus.dispatchEvent(new CustomEvent('api-mutation-succeeded', { detail: { endpoint, method: 'DELETE' } }))
      if (res.data.result) {
        return res.data.result
      }
      return true
    } catch (error: unknown) {
      await this.#handleError(error, showAlert.error)
    }
    return false
  }

  async #handleError(error: unknown, showAlert: boolean, { handleAuthenticationError = true, redirectOnUnauthorized = false } = {}) {
    if (!axios.isAxiosError(error) || !error.response) {
      logger.error(error)
      return { error: error }
    }
    if (activeDelegation && error.response.data?.name === 'delegation.unavailable') {
      delegationUnavailable()
    } else if (activeDelegation && error.response.status === 403) {
      if (showAlert) this.addAlert({ title: i18n.global.t('alerts.notAllowed'), type: 'danger' })
    } else if (handleAuthenticationError && (error.response.status === 401 || error.response.status === 403)) {
      await purgeSession()
      if (showAlert || (redirectOnUnauthorized && error.response.status === 401)) {
        this.redirectToLogin()
      }
    } else if (showAlert) {
      logger.error(error.response.data)
      this.addAlert({
        message: error.response.data.message,
        title: error.response.data.name ? i18n.global.t(error.response.data.name) : 'ERROR',
        type: 'danger'
      })
    }
    return { error: error.response.data }
  }

  addAlert(alert: Alert) {
    const alertWithId = Object.assign(alert, { id: Math.random() })
    this.alerts.push(alertWithId)
    setTimeout(() => {
      const index = this.alerts.findIndex((al) => {
        return al.id === alertWithId.id
      })
      if (index !== -1) {
        this.alerts.splice(index, 1)
      }
    }, alertWithId.ttl || 5_000)
  }
  redirectToLogin() {
    this.loginRedirectHandler?.()
  }

  registerLoginRedirect(handler: () => void) {
    this.loginRedirectHandler = handler
  }
}

export default new API()
