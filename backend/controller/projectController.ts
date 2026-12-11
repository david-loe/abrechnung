import { Body, Delete, Get, Post, QueryParam, QueryParams, Request, Route, Security, Tags } from '@tsoa/runtime'
import { Project as IProject, locales, ProjectSimple, ProjectSimpleWithName, ProjectWithUsers } from 'abrechnung-common/types.js'
import { Types } from 'mongoose'
import { BACKEND_CACHE } from '../db.js'
import Advance from '../models/advance.js'
import ExpenseReport from '../models/expenseReport.js'
import HealthCareCost from '../models/healthCareCost.js'
import Project, { projectSchema, projectUsersSchema } from '../models/project.js'
import Travel from '../models/travel.js'
import User from '../models/user.js'
import { mongooseSchemaToVueformSchema } from '../models/vueformGenerator.js'
import { resolveProjectReviewer, withProjectHierarchy } from '../projectHierarchy.js'
import { reconcileProjectReviews } from '../projectReview.js'
import { isUserAllowedToAccess } from './authentication.js'
import { Controller, GetterQuery, SetterBody } from './controller.js'
import { AuthorizationError } from './error.js'
import { AuthenticatedExpressRequest } from './types.js'

type ProjectBody = Omit<SetterBody<IProject<Types.ObjectId>>, 'parentProject' | 'projectReviewer'> & {
  parentProject?: Types.ObjectId | null
  projectReviewer?: Types.ObjectId | null
}

type ProjectAssignments = Pick<SetterBody<ProjectWithUsers<Types.ObjectId>>, 'assignees' | 'supervisors'>

export async function assignProjectUsers(projectId: Types.ObjectId, { assignees, supervisors }: ProjectAssignments) {
  for (const userId of assignees ?? []) {
    await (await User.findById(userId))?.addProjects({ assigned: [projectId] })
  }
  for (const userId of supervisors ?? []) {
    await (await User.findById(userId))?.addProjects({ supervised: [projectId] })
  }
}

@Tags('Project')
@Route('project')
@Security('cookieAuth', ['user'])
@Security('httpBearer', ['user'])
export class ProjectController extends Controller {
  @Get()
  public async get(@QueryParams() query: GetterQuery<ProjectSimple>, @Request() request: AuthenticatedExpressRequest) {
    const { settings } = BACKEND_CACHE.getSnapshot()
    const userHasExtendedAccess = await isUserAllowedToAccess(
      request.user,
      [
        'admin',
        'approve/advance',
        'approve/travel',
        'examine/travel',
        'examine/expenseReport',
        'examine/healthCareCost',
        'book/advance',
        'book/expenseReport',
        'book/travel',
        'book/healthCareCost',
        'create/usersAndProjects'
      ],
      'one'
    )
    if (!settings.userCanSeeAllProjects && !userHasExtendedAccess) {
      throw new AuthorizationError()
    }
    return await this.getter<ProjectSimpleWithName, IProject<Types.ObjectId>>(Project, {
      query,
      projection: {
        identifier: 1,
        organisation: 1,
        ...(!userHasExtendedAccess && settings.onlyShowProjectNamesOnAssigned ? {} : { name: 1 })
      },
      sort: { identifier: 1 }
    })
  }
}

@Tags('Project')
@Route('admin/project')
@Security('cookieAuth', ['admin'])
@Security('httpBearer', ['admin'])
export class ProjectAdminController extends Controller {
  @Get()
  public async getComplete(@QueryParams() query: GetterQuery<IProject>) {
    return await this.getter(Project, { query, sort: { identifier: 1 } })
  }
  @Post()
  public async post(@Body() requestBody: ProjectBody & ProjectAssignments) {
    return withProjectHierarchy('exclusive', async () => {
      const routingProject = 'parentProject' in requestBody || 'projectReviewer' in requestBody ? requestBody._id : undefined
      const previous = routingProject ? await resolveProjectReviewer(routingProject) : null
      const saved = await this.setter(Project, { requestBody, allowNew: true })
      if (routingProject) await reconcileProjectReviews(saved.result._id, previous?.reviewer)
      await assignProjectUsers(saved.result._id, requestBody)
      return saved
    })
  }
  @Post('bulk')
  public async postMany(@Body() requestBody: ProjectBody[]) {
    return withProjectHierarchy('exclusive', () => this.insertMany(Project, { requestBody }))
  }
  @Delete()
  public async delete(@QueryParam() _id: string) {
    return withProjectHierarchy('exclusive', () =>
      this.deleter(Project, {
        _id: _id,
        referenceChecks: [
          { model: Project, paths: ['parentProject'] },
          { model: User, paths: ['projects.assigned', 'projects.supervised'] },
          { model: Advance, paths: ['project'], conditions: { historic: false } },
          { model: ExpenseReport, paths: ['project', 'addUp.project', 'expenses.cost.positions.project'], conditions: { historic: false } },
          {
            model: Travel,
            paths: ['project', 'addUp.project', 'expenses.cost.positions.project', 'stages.cost.positions.project'],
            conditions: { historic: false }
          },
          { model: HealthCareCost, paths: ['project', 'addUp.project', 'expenses.cost.positions.project'], conditions: { historic: false } }
        ],
        minDocumentCount: 1
      })
    )
  }
  @Get('reviewSource')
  public async getReviewSource(@QueryParam() _id: string) {
    return { data: await resolveProjectReviewer(_id) }
  }
  @Get('form')
  public async getForm() {
    return { data: mongooseSchemaToVueformSchema(Object.assign(projectSchema().obj, projectUsersSchema.obj), locales) }
  }
}
