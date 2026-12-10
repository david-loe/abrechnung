import { Access } from 'abrechnung-common/types.js'
import { Request } from 'express'
import passport, { AuthenticateCallback } from 'passport'
import httpBearerStrategy from '../authStrategies/http-bearer.js'
import usageTokenStrategy from '../authStrategies/usage-token.js'
import { validateCookieRequest } from '../csrf.js'
import { delegationContext } from '../delegationScope.js'
import { hasActiveAccess } from '../models/user.js'
import { recordUserActivity } from '../userActivity.js'
import { AuthorizationError } from './error.js'

export async function expressAuthentication(req: Request, securityName: string, scopes?: string[]): Promise<Express.User> {
  if (securityName === 'cookieAuth') {
    if (req.isAuthenticated()) {
      validateCookieRequest(req)
      if (await isUserAllowedToAccess(req.user, scopes as Access[] | undefined)) {
        if (!delegationContext.getStore()) await recordUserActivity(req.user)
        return req.user
      }
    }
  } else if (securityName === 'httpBearer') {
    return bearerAuthentication(req, httpBearerStrategy, scopes)
  } else if (securityName === 'usageToken') {
    return bearerAuthentication(req, usageTokenStrategy, scopes)
  }
  throw new AuthorizationError()
}

function bearerAuthentication(req: Request, strategy: passport.Strategy, scopes?: string[]) {
  return new Promise<Express.User>((resolve, reject) => {
    const authenticateCallback: AuthenticateCallback = async (err, user, _info, _status) => {
      if (err || !user || !(await isUserAllowedToAccess(user as Express.User, scopes as Access[] | undefined))) {
        reject(new AuthorizationError())
      } else {
        if (strategy === httpBearerStrategy) await recordUserActivity(user as Express.User)
        resolve(user)
      }
    }
    passport.authenticate(Object.create(strategy), { session: false }, authenticateCallback)(req)
  })
}

export async function isUserAllowedToAccess(user: Express.User, scopes?: Access[], condition: 'all' | 'one' = 'all') {
  const active = delegationContext.getStore() ? hasActiveAccess(user) : await user.isActive()
  if (!active) {
    return false
  }
  if (!scopes) {
    return true
  }
  if (condition === 'all') {
    for (const access of scopes) {
      if (!user.access[access]) {
        return false
      }
    }
    return true
  } else if (condition === 'one') {
    for (const access of scopes) {
      if (user.access[access]) {
        return true
      }
    }
    return false
  }
}
