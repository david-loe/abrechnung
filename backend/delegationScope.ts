import { AsyncLocalStorage } from 'node:async_hooks'
import type { UserSimple } from 'abrechnung-common/types.js'
import type { Types } from 'mongoose'

// The effective report owner stays available to workflow checks through request.user.
export const delegationContext = new AsyncLocalStorage<{ actor: UserSimple<Types.ObjectId>; delegationId: Types.ObjectId }>()
