import { createHmac } from 'node:crypto'
import {
  Body,
  Controller,
  Delete,
  Get,
  Middlewares,
  Post,
  QueryParam,
  Request,
  Response,
  Route,
  Security,
  SuccessResponse,
  Tags
} from '@tsoa/runtime'
import { AuthContext, accesses, idDocumentToId, tokenAdminUser } from 'abrechnung-common/types.js'
import { escapeRegExp } from 'abrechnung-common/utils/scripts.js'
import { Request as ExRequest, Response as ExResponse, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import passport from 'passport'
import { getLdapauthStrategy } from '../authStrategies/ldapauth.js'
import magiclogin from '../authStrategies/magiclogin.js'
import { getMicrosoftStrategy } from '../authStrategies/microsoft.js'
import { getOidcStrategy } from '../authStrategies/oidc.js'
import { createCsrfToken, requireTrustedOrigin } from '../csrf.js'
import { BACKEND_CACHE } from '../db.js'
import ENV from '../env.js'
import User from '../models/user.js'
import { NotAllowedError, NotImplementedError } from './error.js'
import { AuthenticatedExpressRequest } from './types.js'

const disabledMessage = 'This Authentication Method has been disabled by display settings.'

const NotImplementedMiddleware = (_req: ExRequest, _res: ExResponse, _next: NextFunction) => {
  throw new NotImplementedError(disabledMessage)
}

const ldapauthHandler = async (req: ExRequest, res: ExResponse, next: NextFunction) => {
  if (BACKEND_CACHE.displaySettings.auth.ldapauth) {
    passport.authenticate(await getLdapauthStrategy(), { session: true })(req, res, next)
  } else {
    NotImplementedMiddleware(req, res, next)
  }
}

const microsoftHandler = async (req: ExRequest, res: ExResponse, next: NextFunction) => {
  if (BACKEND_CACHE.displaySettings.auth.microsoft) {
    if (req.query.redirect && typeof req.query.redirect === 'string') {
      req.session.redirect = req.query.redirect
    }
    passport.authenticate(await getMicrosoftStrategy())(req, res, next)
  } else {
    NotImplementedMiddleware(req, res, next)
  }
}

const microsoftCallbackHandler = async (req: ExRequest, res: ExResponse, next: NextFunction) => {
  if (BACKEND_CACHE.displaySettings.auth.microsoft) {
    const successRedirect = req.session.redirect ? ENV.VITE_FRONTEND_URL + req.session.redirect : ENV.VITE_FRONTEND_URL
    passport.authenticate(await getMicrosoftStrategy(), { successRedirect })(req, res, next)
  } else {
    NotImplementedMiddleware(req, res, next)
  }
}

const magicloginHandler = async (req: ExRequest, res: ExResponse, next: NextFunction) => {
  if (BACKEND_CACHE.displaySettings.auth.magiclogin) {
    const user = await User.findOne({ 'fk.magiclogin': { $regex: new RegExp(`^${escapeRegExp(req.body.destination)}$`, 'i') } })
    if (!user || !(await user.isActive())) {
      throw new NotAllowedError(`No magiclogin user found for e-mail: ${req.body.destination}`)
    }
    magiclogin.send(req, res)
  } else {
    NotImplementedMiddleware(req, res, next)
  }
}

const oidcHandler = async (req: ExRequest, res: ExResponse, next: NextFunction) => {
  if (BACKEND_CACHE.displaySettings.auth.oidc) {
    if (req.query.redirect && typeof req.query.redirect === 'string') {
      req.session.redirect = req.query.redirect
    }
    passport.authenticate(await getOidcStrategy())(req, res, next)
  } else {
    NotImplementedMiddleware(req, res, next)
  }
}

const oidcCallbackHandler = async (req: ExRequest, res: ExResponse, next: NextFunction) => {
  if (BACKEND_CACHE.displaySettings.auth.oidc) {
    const successRedirect = req.session.redirect ? ENV.VITE_FRONTEND_URL + req.session.redirect : ENV.VITE_FRONTEND_URL
    passport.authenticate(await getOidcStrategy(), { successRedirect })(req, res, next)
  } else {
    NotImplementedMiddleware(req, res, next)
  }
}

const magicloginCallbackHandler = async (req: ExRequest, res: ExResponse, next: NextFunction) => {
  let redirect = ''
  let tokenAdmin = false
  if (req.query.token) {
    const token = jwt.decode(req.query.token as string) as jwt.JwtPayload
    const redirectPath = token.redirect
    tokenAdmin = token.destination === tokenAdminUser.fk.magiclogin
    if (redirectPath && typeof redirectPath === 'string' && redirectPath.startsWith('/')) {
      redirect = redirectPath
    }
  }
  if (BACKEND_CACHE.displaySettings.auth.magiclogin || tokenAdmin) {
    passport.authenticate(magiclogin, {
      failureRedirect: `${ENV.VITE_FRONTEND_URL}/login${redirect ? `?redirect=${encodeURIComponent(redirect)}` : ''}`
    })(req, res, next)
  } else {
    NotImplementedMiddleware(req, res, next)
  }
}

const logoutMiddleware = async (req: AuthenticatedExpressRequest, _res: ExResponse, next: NextFunction) => {
  try {
    await new Promise<void>((resolve, reject) => req.logout((error) => (error ? reject(error) : resolve())))
    await new Promise<void>((resolve, reject) => req.session.destroy((error) => (error ? reject(error) : resolve())))
    next()
  } catch (error) {
    next(error)
  }
}

@Tags('Auth')
@Route('auth')
export class AuthController extends Controller {
  /**
   * Provides the authentication cookie.
   * @summary Login using LDAP
   */
  @Post('ldapauth')
  @Middlewares(requireTrustedOrigin, ldapauthHandler)
  @Response(501, disabledMessage)
  public ldapauth(@Body() _requestBody: { username: string; password: string }) {}

  /**
   * @summary Redirecting to Microsoft login
   */
  @Get('microsoft')
  @Middlewares(microsoftHandler)
  @SuccessResponse(302, 'Redirecting to Microsoft')
  @Response(501, disabledMessage)
  public microsoft(@QueryParam('redirect') _redirect?: string) {}

  /**
   * Provides the authentication cookie.
   * @summary Microsoft login endpoint
   */
  @Get('microsoft/callback')
  @Middlewares(microsoftCallbackHandler)
  @SuccessResponse(302, 'Redirecting to Frontend')
  @Response(501, disabledMessage)
  public microsoftCallback() {}

  /**
   * Send a magiclogin email to the destination email address.
   * @summary Send login email
   */
  @Post('magiclogin')
  @Middlewares(requireTrustedOrigin, magicloginHandler)
  @SuccessResponse(200)
  @Response(501, disabledMessage)
  public magiclogin(@Body() _requestBody: { destination: string; redirect?: string }) {}

  /**
   * Provides the authentication cookie.
   * @summary Email login endpoint
   */
  @Get('magiclogin/callback')
  @Middlewares(magicloginCallbackHandler)
  @SuccessResponse(302, 'Redirecting to Frontend')
  @Response(501, disabledMessage)
  public magicloginCallback(@QueryParam('token') _token: string, @Request() req: ExRequest) {
    this.redirectToFrontend(req.authInfo?.redirect)
  }

  /**
   * @summary Redirecting to OIDC login
   */
  @Get('oidc')
  @Middlewares(oidcHandler)
  @SuccessResponse(302, 'Redirecting to OIDC Provider')
  @Response(501, disabledMessage)
  public oidc(@QueryParam('redirect') _redirect?: string) {}

  /**
   * @summary OIDC login callback endpoint
   */
  @Get('oidc/callback')
  @Middlewares(oidcCallbackHandler)
  @SuccessResponse(302, 'Redirecting to Frontend')
  @Response(501, disabledMessage)
  public oidcCallback() {}

  private redirectToFrontend(path?: string) {
    let redirect = ''
    if (path?.startsWith('/')) {
      redirect = path
    }
    this.setHeader('Location', ENV.VITE_FRONTEND_URL + redirect)
    this.setStatus(302)
  }

  /**
   * Logout and delete session
   * @summary Logout
   */
  @Delete('logout')
  @Security('cookieAuth')
  @Middlewares(logoutMiddleware)
  public logout() {}

  /**
   * Returns the session-bound token required in X-CSRF-Token on cookie-authenticated writes.
   * These writes also require a trusted Origin. Login POSTs require only a trusted Origin.
   * @summary Return the CSRF token for the current cookie session
   */
  @Get('csrf')
  @Security('cookieAuth')
  @Response(401, 'Unauthorized')
  public csrf(@Request() req: AuthenticatedExpressRequest) {
    this.setHeader('Cache-Control', 'no-store')
    return { csrfToken: createCsrfToken(req) }
  }

  /** @summary Return the current authentication and offline-cache context */
  @Get('authenticated')
  @Security('cookieAuth')
  @Security('httpBearer')
  @SuccessResponse(200, 'Authenticated')
  @Response(401, 'Unauthorized')
  public authenticated(@Request() req: AuthenticatedExpressRequest): AuthContext {
    const userId = String(req.user._id)
    const sessionExpiresAt = req.session.cookie.expires ?? new Date(Date.now() + ENV.COOKIE_MAX_AGE_DAYS * 86_400_000)
    const accessExpiresAt = req.user.loseAccessAt ? new Date(req.user.loseAccessAt) : sessionExpiresAt
    const expiresAt = new Date(Math.min(accessExpiresAt.getTime(), sessionExpiresAt.getTime()))
    // Hydrating legacy access objects can generate a new subdocument ID on every request.
    const permissions: AuthContext['permissions'] = {}
    for (const access of accesses) {
      permissions[access] = req.user.access[access] === true
    }
    const projectIds = [
      ...req.user.projects.assigned.map((project) => String(idDocumentToId(project))),
      ...req.user.projects.supervised.map((project) => String(idDocumentToId(project)))
    ].sort()
    const scopeInput = JSON.stringify({ sessionId: req.sessionID, userId, permissions, projectIds })
    const cacheScope = createHmac('sha256', ENV.COOKIE_SECRET).update(scopeInput).digest('base64url')
    return { userId, cacheScope, expiresAt: expiresAt.toISOString(), permissions }
  }
}
