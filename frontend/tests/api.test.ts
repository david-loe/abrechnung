import { CanceledError } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import API from '@/api.js'
import { readAuthContext, storeAuthContext } from '@/indexedDB.js'
import { initializeSession, purgeSession, sessionState } from '@/session.js'
import { serve } from './http.js'

const context = { userId: 'owner', cacheScope: 'scope', expiresAt: '2099-01-01T00:00:00Z', permissions: {} }
const onLogin = vi.fn()
beforeEach(async () => {
  onLogin.mockClear()
  API.registerLoginRedirect(onLogin)
  await purgeSession()
  await storeAuthContext(context)
  await initializeSession()
  API.alerts.splice(0)
  serve(() => ({ status: 401, data: { message: 'Unauthorized' } }))
})

describe('API authentication errors', () => {
  it('given an expected authorization failure, the current session remains available', async () => {
    await API.getter('users', {}, {}, { showAlert: false, handleAuthenticationError: false })
    expect(sessionState.authContext.value).toEqual(context)
    expect(await readAuthContext()).toEqual(context)
    expect(onLogin).not.toHaveBeenCalled()
  })
  it.each([true, false])('an expired GET purges the session and redirects with showAlert=%s', async (showAlert) => {
    await API.getter('projectReview/travel', {}, {}, { showAlert })
    expect(sessionState.authContext.value).toBeNull()
    expect(await readAuthContext()).toBeUndefined()
    expect(onLogin).toHaveBeenCalledOnce()
    expect(API.alerts).toEqual([])
  })
  it('a silent GET with a server error keeps the session and leaves the error to the caller', async () => {
    serve(() => ({ status: 503, data: { message: 'Unavailable' } }))
    expect(await API.getter('projectReview/travel', {}, {}, { showAlert: false })).toEqual({ error: { message: 'Unavailable' } })
    expect(await readAuthContext()).toEqual(context)
    expect(API.alerts).toEqual([])
    expect(onLogin).not.toHaveBeenCalled()
  })
  it('given a canceled request, no alert or authentication change occurs', async () => {
    const error = new CanceledError('canceled')
    serve(() => {
      throw error
    })
    expect(await API.getter('travel')).toEqual({ error })
    expect(sessionState.authContext.value).toEqual(context)
    expect(API.alerts).toEqual([])
  })
})
