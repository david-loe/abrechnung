import type { Name } from 'abrechnung-common/types.js'
import ENV from '../../env.js'
import { createFormatter } from '../../factory.js'
import i18n from '../../i18n.js'
import type { UserDoc } from '../../models/user.js'
import { enqueueMail } from './email.js'
import { enqueuePushNotification } from './push.js'

export async function notifyDelegationRecipient(grantor: Name, delegate: UserDoc) {
  const lng = delegate.settings.language
  const subject = i18n.t('delegation.invitation.subject', { lng })
  const body = i18n.t('delegation.invitation.body', {
    lng,
    grantor: createFormatter(lng).name(grantor),
    interpolation: { escapeValue: false }
  })
  const link = `${ENV.VITE_FRONTEND_URL}/user/settings#received-delegations`
  const recipient = { email: delegate.email, name: delegate.name, fk: { magiclogin: delegate.fk.magiclogin }, settings: { language: lng } }
  await Promise.all([
    enqueuePushNotification(subject, body, [delegate], link),
    enqueueMail([recipient], subject, body, { text: i18n.t('delegation.invitation.button', { lng }), link })
  ])
}
