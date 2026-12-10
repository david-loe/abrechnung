import { Body, Delete, Get, Post, Query, Request, Route, Security, Tags } from '@tsoa/runtime'
import { tokenAdminUser, type UserWithName } from 'abrechnung-common/types.js'
import { mongo, Types } from 'mongoose'
import { notifyDelegationRecipient } from '../integrations/notifications/delegation.js'
import { logger } from '../logger.js'
import Delegation from '../models/delegation.js'
import User from '../models/user.js'
import { ConflictError, NotFoundError, ValidationClientError } from './error.js'
import { AuthenticatedExpressRequest } from './types.js'

@Route('user/delegations')
@Tags('User')
@Security('cookieAuth', ['user'])
export class DelegationController {
  @Get()
  public async list(@Request() req: AuthenticatedExpressRequest) {
    const id = req.user._id
    const entries = await Delegation.find({ $or: [{ grantor: id }, { delegate: id }] })
      .populate<{ grantor: UserWithName<Types.ObjectId> | null; delegate: UserWithName<Types.ObjectId> | null }>([
        { path: 'grantor', select: 'name' },
        { path: 'delegate', select: 'name' }
      ])
      .lean()
    return {
      data: entries.flatMap(({ _id, grantor, delegate, accepted }) =>
        grantor && delegate ? [{ _id: _id.toString(), grantor, delegate, accepted }] : []
      )
    }
  }

  @Post()
  public async invite(@Body() body: { email: string; confirmed: boolean }, @Request() req: AuthenticatedExpressRequest) {
    if (!body.confirmed) throw new ValidationClientError('Confirmation required')
    const delegate = await User.findOne({ email: body.email.trim(), 'fk.magiclogin': { $ne: tokenAdminUser.fk.magiclogin } })
    if (!delegate || !(await delegate.isActive())) throw new NotFoundError('No active account with that email address')
    if (delegate._id.equals(req.user._id)) throw new ValidationClientError('Choose another account')
    try {
      const entry = await Delegation.create({ grantor: req.user._id, delegate: delegate._id })
      await notifyDelegationRecipient(req.user.name, delegate).catch((error: unknown) => {
        logger.error(`Could not queue notification for delegation ${entry.id}`, error)
      })
      return { result: entry.id as string, message: 'alerts.successSaving' }
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) throw new ConflictError('Delegation already exists')
      throw error
    }
  }

  @Post('accept')
  public async accept(@Body() body: { _id: string }, @Request() req: AuthenticatedExpressRequest) {
    if (!Types.ObjectId.isValid(body._id)) throw new NotFoundError()
    const result = await Delegation.updateOne({ _id: body._id, delegate: req.user._id }, { $set: { accepted: true } })
    if (!result.matchedCount) throw new NotFoundError()
    return { result: true, message: 'alerts.successSaving' }
  }

  @Delete()
  public async remove(@Query() _id: string, @Request() req: AuthenticatedExpressRequest) {
    if (!Types.ObjectId.isValid(_id)) throw new NotFoundError()
    const id = req.user._id
    const result = await Delegation.deleteOne({ _id, $or: [{ grantor: id }, { delegate: id }] })
    if (!result.deletedCount) throw new NotFoundError()
    return { result: true, message: 'alerts.successDeleting' }
  }
}
