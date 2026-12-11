import { Get, Path, Post, QueryParam, Route, Security, Tags } from '@tsoa/runtime'
import { WorkerJobState } from 'abrechnung-common/types.js'
import { getWorkerJob, getWorkerJobs, retryWorkerJob } from '../integrations/jobs.js'
import { Controller, setResponse } from './controller.js'

@Tags('Worker Jobs')
@Route('admin/jobs')
@Security('cookieAuth', ['admin'])
@Security('httpBearer', ['admin'])
export class WorkerJobsController extends Controller {
  @Get()
  public async get(
    @QueryParam() state?: WorkerJobState,
    @QueryParam() name?: string,
    @QueryParam() id?: string,
    /** @isInt @minimum 1 @default 1 */ @QueryParam() page = 1,
    /** @isInt @minimum 1 @maximum 100 @default 25 */ @QueryParam() limit = 25
  ) {
    return await getWorkerJobs({ state, name, id, page, limit })
  }

  @Get('{jobId}')
  public async getOne(@Path() jobId: string) {
    return await getWorkerJob(jobId)
  }

  @Post('{jobId}/retry')
  public async retry(@Path() jobId: string) {
    return setResponse(await retryWorkerJob(jobId), 'alerts.successRetryingJob')
  }
}
