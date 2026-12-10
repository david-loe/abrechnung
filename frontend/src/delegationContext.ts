// Keep the identity fixed for the lifetime of the page, including in-flight form submissions.
const storageKey = 'abrechnung.delegation'
export const activeDelegation = sessionStorage.getItem(storageKey)

export function changeDelegation(id: string | null, path = '/user') {
  if (id) sessionStorage.setItem(storageKey, id)
  else sessionStorage.removeItem(storageKey)
  window.location.replace(path)
}

export function forgetDelegation() {
  sessionStorage.removeItem(storageKey)
}

export function delegationUnavailable() {
  sessionStorage.setItem('abrechnung.delegationUnavailable', '1')
  changeDelegation(null)
}

export function consumeDelegationNotice() {
  const hasNotice = sessionStorage.getItem('abrechnung.delegationUnavailable') !== null
  sessionStorage.removeItem('abrechnung.delegationUnavailable')
  return hasNotice
}
