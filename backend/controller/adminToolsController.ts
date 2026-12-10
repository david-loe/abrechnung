import { Body, Delete, Get, Post, QueryParam, Route, Security, Tags } from '@tsoa/runtime'
import { IdDocument, ProjectSimple, ReportModelName, UserSimple } from 'abrechnung-common/types.js'
import mongoose from 'mongoose'
import { Controller, setResponse } from './controller.js'
import { NotFoundError } from './error.js'

@Tags('Admin')
@Route('admin/tools')
@Security('cookieAuth', ['admin'])
@Security('httpBearer', ['admin'])
export class AdminToolController extends Controller {
  @Get('report/ref')
  public async getByRef(@QueryParam() ref: number, @QueryParam() type: ReportModelName) {
    const report = await mongoose
      .model<{ name: string; owner: UserSimple; project: ProjectSimple; reference: number }>(type)
      .findOne({ reference: ref, historic: false })
      .select({ _id: 1, project: 1, name: 1, owner: 1 })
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
    const model = mongoose.model<{ name: string; owner: UserSimple; project: ProjectSimple; reference: number }>(requestBody.type)
    const report = await model
      .findOneAndUpdate({ reference: requestBody.ref, historic: false }, requestBody.data, { returnDocument: 'after' })
      .lean()
    if (!report) {
      throw new NotFoundError(`No ${requestBody.type} with ref: '${requestBody.ref}' found`)
    }
    return setResponse(report)
  }

  @Delete('report')
  public async deleteReport(@QueryParam() ref: number, @QueryParam() type: ReportModelName) {
    const model = mongoose.model<{ name: string; owner: UserSimple; project: ProjectSimple; reference: number }>(type)
    const result = await model.deleteOne({ reference: ref, historic: false })
    if (result.deletedCount === 0) {
      throw new NotFoundError(`No ${type} with ref: '${ref}' found`)
    }
    return result
  }
}
