import { Body, Delete, Get, Post, QueryParam, Route, Security, Tags } from '@tsoa/runtime'
import { IdDocument, idDocumentToId, ReportModelName, ReportSimple } from 'abrechnung-common/types.js'
import mongoose, { Types } from 'mongoose'
import Project from '../models/project.js'
import { Controller, setResponse } from './controller.js'
import { NotFoundError, ValidationClientError } from './error.js'

@Tags('Admin')
@Route('admin/tools')
@Security('cookieAuth', ['admin'])
@Security('httpBearer', ['admin'])
export class AdminToolController extends Controller {
  @Get('report/ref')
  public async getByRef(@QueryParam() ref: number, @QueryParam() type: ReportModelName) {
    const report = await mongoose
      .model<ReportSimple<Types.ObjectId>>(type)
      .findOne({ reference: ref, historic: false })
      .select({ _id: 1, project: 1, organisation: 1, name: 1, owner: 1 })
      .lean()
    if (!report) {
      throw new NotFoundError(`No ${type} with ref: '${ref}' found`)
    }
    return { data: report }
  }

  @Post('report')
  public async updateReport(
    @Body() requestBody: {
      ref: number
      type: ReportModelName
      data: Partial<{ owner: IdDocument<string>; project: IdDocument<string>; name: string }>
    }
  ) {
    const model = mongoose.model<ReportSimple<Types.ObjectId>>(requestBody.type)
    const filter = { reference: requestBody.ref, historic: false }
    if ('project' in requestBody.data) {
      const current = await model.findOne(filter).select('organisation').lean()
      if (!current) throw new NotFoundError(`No ${requestBody.type} with ref: '${requestBody.ref}' found`)
      const projectId = idDocumentToId(requestBody.data.project)
      if (!projectId || !(await Project.exists({ _id: projectId, organisation: current.organisation }))) {
        throw new ValidationClientError('incompatibleOrganisation', [{ path: 'project', message: 'incompatibleOrganisation' }])
      }
    }
    const report = await model.findOneAndUpdate(filter, requestBody.data, { returnDocument: 'after' }).lean()
    if (!report) {
      throw new NotFoundError(`No ${requestBody.type} with ref: '${requestBody.ref}' found`)
    }
    return setResponse(report)
  }

  @Delete('report')
  public async deleteReport(@QueryParam() ref: number, @QueryParam() type: ReportModelName) {
    const model = mongoose.model<ReportSimple<Types.ObjectId>>(type)
    const result = await model.deleteOne({ reference: ref, historic: false })
    if (result.deletedCount === 0) {
      throw new NotFoundError(`No ${type} with ref: '${ref}' found`)
    }
    return result
  }
}
