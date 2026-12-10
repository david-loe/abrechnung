import { Body, Consumes, Controller, Get, Middlewares, Post, Produces, Query, Request, Route, SuccessResponse, Tags } from '@tsoa/runtime'
import ejs from 'ejs'
import { Request as ExRequest, Response as ExResponse, NextFunction } from 'express'
import { Types } from 'mongoose'
import { BACKEND_CACHE } from '../db.js'
import ENV from '../env.js'
import { documentFileHandler, fileHandler } from '../helper.js'
import i18n from '../i18n.js'
import Delegation from '../models/delegation.js'
import Token from '../models/token.js'
import User from '../models/user.js'
import { getFileUtilsContent, getUploadTemplate } from '../templates/cache.js'
import { AuthorizationError, NotFoundError } from './error.js'
import { File } from './types.js'

async function validateToken(req: ExRequest, _res: ExResponse, next: NextFunction) {
  const { tokenId, userId } = req.query
  if (typeof tokenId !== 'string' || typeof userId !== 'string' || !Types.ObjectId.isValid(tokenId) || !Types.ObjectId.isValid(userId)) {
    throw new AuthorizationError()
  }
  const token = await Token.findOne({ _id: tokenId, expireAt: { $gt: new Date() } }).lean()
  if (!token) throw new AuthorizationError()
  if (token.delegation) {
    const entry = await Delegation.findOne({ _id: token.delegation, grantor: userId, accepted: true }).lean()
    if (!entry || (req.query.ownerId && req.query.ownerId !== req.query.userId)) throw new AuthorizationError()
    const active = await User.countDocuments({
      _id: { $in: [entry.grantor, entry.delegate] },
      'access.user': true,
      $or: [{ loseAccessAt: null }, { loseAccessAt: { $gt: new Date() } }]
    })
    if (active !== 2) throw new AuthorizationError()
    return next()
  }
  const user = await User.findById(userId).select('token').lean()
  if (!user?.token?._id.equals(tokenId)) {
    throw new AuthorizationError('Token not valid')
  }
  next()
}

@Tags('Upload')
@Route('upload')
export class UploadController extends Controller {
  @Get('new')
  @Middlewares(validateToken)
  @Produces('text/html')
  @SuccessResponse(200)
  public async getUploadPage(
    @Request() req: ExRequest,
    @Query() userId: string,
    @Query() tokenId: string,
    @Query() ownerId?: string
  ): Promise<void> {
    const user = await User.findOne({ _id: userId }).lean()
    const token = await Token.findById(tokenId).lean()
    if (!user || !token?.expireAt) {
      throw new NotFoundError(`No user with token found for userId: ${userId}`)
    }
    const template = await getUploadTemplate()
    const url = new URL(`${ENV.VITE_BACKEND_URL}/upload/new`)
    url.searchParams.append('userId', userId)
    url.searchParams.append('tokenId', tokenId)
    if (ownerId) {
      const owner = await User.findOne({ _id: ownerId }).lean()
      if (!owner) {
        throw new NotFoundError(`No user found for ownerId: ${ownerId}`)
      }
      url.searchParams.append('ownerId', ownerId)
    }
    const secondsLeft = Math.round((new Date(token.expireAt).valueOf() - Date.now()) / 1_000)
    const text = {
      tapToUpload: i18n.t('labels.tapToUpload', { lng: user?.settings.language }),
      uploading: i18n.t('labels.uploading', { lng: user?.settings.language }),
      success: i18n.t('labels.success', { lng: user?.settings.language }),
      error: i18n.t('labels.error', { lng: user?.settings.language }),
      fileXToLargeMaxIsY: i18n.t('alerts.fileXToLargeMaxIsY', { X: 'X', Y: 'Y', lng: user?.settings.language }),
      fileTypeOfXNotSupportedY: i18n.t('alerts.fileTypeOfXNotSupportedY', { X: 'X', Y: 'Y', lng: user?.settings.language })
    }
    const renderedHTML = ejs.render(template, {
      url: url.href,
      expireAfterSeconds: BACKEND_CACHE.settings.uploadTokenExpireAfterSeconds,
      secondsLeft,
      text,
      maxFileSizeInBytes: ENV.VITE_MAX_FILE_SIZE,
      imageCompressionThresholdInPx: ENV.VITE_IMAGE_COMPRESSION_THRESHOLD_PX,
      language: user?.settings.language,
      fileUtilsContent: await getFileUtilsContent()
    })
    req.res?.header('Content-Type', 'text/html; charset=utf-8').send(renderedHTML)
  }

  @Post('new')
  @Middlewares(validateToken, fileHandler.any())
  @Consumes('multipart/form-data')
  public async postFiles(
    @Request() req: ExRequest,
    @Body() requestBody: { files: File[] },
    @Query() userId: string,
    @Query() tokenId: string,
    @Query() ownerId?: string
  ) {
    const token = await Token.findOne({ _id: tokenId })
    if (token) {
      await documentFileHandler(['files'], { owner: ownerId || userId })(req)
      token.files = token.files.concat(requestBody.files as unknown as Types.ObjectId[])
      token.markModified('files')
      await token.save()
    }
  }
}
