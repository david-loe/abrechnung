import { Body, Get, Path, Post, QueryParam, Request, Route, Security, SuccessResponse, Tags } from '@tsoa/runtime'
import {
  baseCurrency,
  getReportModelNameFromType,
  idDocumentToId,
  ProjectReviewSummary,
  ReportTypeWithoutAdvance,
  reportModelNamesWithoutAdvance,
  State
} from 'abrechnung-common/types.js'
import { getTotalTotal } from 'abrechnung-common/utils/scripts.js'
import type { Types } from 'mongoose'
import DocumentFile from '../models/documentFile.js'
import { decideProjectReview, pendingReviewFilter, reviewModel } from '../projectReview.js'
import { Controller } from './controller.js'
import { downloadMediaTypes } from './documentFileController.js'
import { NotAllowedError, ValidationClientError } from './error.js'
import { AuthenticatedExpressRequest } from './types.js'

@Tags('Project Review')
@Route('projectReview')
@Security('cookieAuth', ['user'])
@Security('httpBearer', ['user'])
export class ProjectReviewController extends Controller {
  @Get('documentFile')
  @SuccessResponse(200, 'Document file', downloadMediaTypes)
  public async getReceipt(@QueryParam() _id: string, @Request() request: AuthenticatedExpressRequest) {
    const filter = await pendingReviewFilter(request.user._id)
    const metadata = await DocumentFile.findById(_id).select('owner').lean()
    if (!metadata || !filter.project.$in.length) throw new NotAllowedError()
    for (const name of reportModelNamesWithoutAdvance) {
      const paths = [{ 'expenses.cost.receipts': _id }, ...(name === 'Travel' ? [{ 'stages.cost.receipts': _id }] : [])]
      if (
        await reviewModel(name)
          .exists({ ...filter, $or: paths })
          .where('owner')
          .equals(metadata.owner)
      ) {
        const file = await DocumentFile.findById(_id).lean().orFail()
        return this.fileResponse(file.data.value(), file.name, file.type, 'inline')
      }
    }
    throw new NotAllowedError()
  }

  @Get('{type}')
  public async get(@Path() type: ReportTypeWithoutAdvance, @Request() request: AuthenticatedExpressRequest, @QueryParam() _id?: string) {
    const filter = await pendingReviewFilter(request.user._id)
    const model = reviewModel(getReportModelNameFromType(type))
    if (_id) {
      const report = await model
        .findOne({ ...filter, _id })
        .select({ history: 0, historic: 0 })
        .lean()
      if (!report) throw new NotAllowedError()
      return { data: report }
    }
    const submissionDate = `log.${State.IN_REVIEW}.on`
    const reports = await model
      .find(filter)
      .select({ name: 1, reference: 1, owner: 1, project: 1, 'addUp.total.amount': 1, 'addUp.currency': 1, [submissionDate]: 1 })
      .sort({ [submissionDate]: 1 })
      .lean()
    return {
      data: reports.map(
        ({ _id, name, reference, owner, project, addUp, log }) =>
          ({
            _id,
            name,
            reference,
            owner,
            project,
            amount: getTotalTotal(addUp),
            currency: idDocumentToId(addUp[0]?.currency) ?? baseCurrency._id,
            submittedOn: log[State.IN_REVIEW]?.on
          }) satisfies ProjectReviewSummary<Types.ObjectId>
      )
    }
  }

  @Post('{type}/approve')
  public async approve(
    @Path() type: ReportTypeWithoutAdvance,
    @Body() body: { _id: string },
    @Request() request: AuthenticatedExpressRequest
  ) {
    return decideProjectReview(getReportModelNameFromType(type), body._id, request.user._id, 'approve')
  }

  @Post('{type}/return')
  public async returnToOwner(
    @Path() type: ReportTypeWithoutAdvance,
    @Body() body: { _id: string; comment: string },
    @Request() request: AuthenticatedExpressRequest
  ) {
    const comment = body.comment.trim()
    if (!comment) throw new ValidationClientError('required', [{ path: 'comment', message: 'required' }])
    return decideProjectReview(getReportModelNameFromType(type), body._id, request.user._id, 'return', comment)
  }
}
