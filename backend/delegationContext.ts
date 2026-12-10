import { accesses } from 'abrechnung-common/types.js'
import type { NextFunction, Request, Response } from 'express'
import { Types } from 'mongoose'
import { AuthorizationError, ConflictError, NotAllowedError } from './controller/error.js'
import { validateCookieRequest } from './csrf.js'
import { delegationContext } from './delegationScope.js'
import Delegation from './models/delegation.js'
import User, { hasActiveAccess } from './models/user.js'
import { recordUserActivity } from './userActivity.js'

const reportPath = /^\/(?:travel|advance|expenseReport|healthCareCost)(?:\/|$)/
const readPaths = new Set(['/user', '/project', '/search', '/search/ref', '/user/actionCounts'])

export async function resolveDelegation(req: Request, res: Response, next: NextFunction) {
  res.set('Cache-Control', 'private, no-store')
  if (!req.isAuthenticated() || req.get('Authorization') || !(await req.user.isActive())) throw new AuthorizationError()
  validateCookieRequest(req)
  if (
    !(
      reportPath.test(req.path) ||
      req.path === '/documentFile' ||
      req.path === '/user/token' ||
      (req.method === 'GET' && readPaths.has(req.path))
    )
  ) {
    throw new NotAllowedError()
  }
  const id = req.params.delegationId
  const entry =
    typeof id === 'string' &&
    Types.ObjectId.isValid(id) &&
    (await Delegation.findOne({ _id: id, delegate: req.user._id, accepted: true }).lean())
  const owner = entry && (await User.findById(entry.grantor).select('name email access loseAccessAt projects settings vehicleRegistration'))
  if (!owner || !hasActiveAccess(owner)) {
    const error = new ConflictError()
    error.name = 'delegation.unavailable'
    throw error
  }
  for (const access of accesses) {
    if (access !== 'user' && !access.includes(':')) owner.access[access] = false
  }
  owner.settings.bankAccount = undefined
  owner.projects.supervised = []
  if (
    req.path === '/documentFile' &&
    req.method === 'DELETE' &&
    owner.vehicleRegistration?.some((file) => file._id.equals(String(req.query._id)))
  ) {
    throw new NotAllowedError()
  }
  const actor = req.user
  await recordUserActivity(actor)
  req.user = owner
  delegationContext.run({ actor: { _id: actor._id, email: actor.email, name: actor.name }, delegationId: entry._id }, next)
}
