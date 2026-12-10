import { Get, Produces, QueryParam, QueryParams, Request, Route, Security, Tags } from '@tsoa/runtime'
import { ApprovedTravel as IApprovedTravel } from 'abrechnung-common/types.js'
import { datetimeToDateString } from 'abrechnung-common/utils/scripts.js'
import { createOperationServices } from '../factory.js'
import i18n from '../i18n.js'
import ApprovedTravel from '../models/approvedTravel.js'
import { Controller, GetterQuery } from './controller.js'
import { NotFoundError } from './error.js'
import { AuthenticatedExpressRequest } from './types.js'

@Tags('Travel', 'Approved Travel')
@Route('approvedTravel')
@Security('cookieAuth', ['approve/travel'])
@Security('httpBearer', ['approve/travel'])
export class ApprovedTravelController extends Controller {
  @Get()
  public async get(@QueryParams() query: GetterQuery<IApprovedTravel>) {
    return await this.getter(ApprovedTravel, { query })
  }

  @Get('report')
  @Produces('application/pdf')
  public async getReport(
    @QueryParam() from: Date,
    @QueryParam() to: Date,
    @QueryParam() organisationId: string | undefined | null,
    @Request() request: AuthenticatedExpressRequest
  ) {
    const travels = await ApprovedTravel.find({
      startDate: { $lte: to },
      endDate: { $gte: from },
      ...(organisationId ? { organisationId } : {})
    }).lean()
    if (travels.length === 0) {
      throw new NotFoundError(`No travels found`)
    }
    const report = await createOperationServices().approvedTravelsPrinter.print(travels, request.user.settings.language, from, to)
    const filename = `${i18n.t('labels.travels')} ${datetimeToDateString(from)} - ${datetimeToDateString(to)}.pdf`
    return this.fileResponse(report, filename, 'application/pdf', 'attachment')
  }
}
