import { Get, QueryParam, QueryParams, Request, Route, Security, Tags } from '@tsoa/runtime'
import {
  AdvanceState,
  AnyState,
  ExpenseReportState,
  HealthCareCostState,
  IdDocument,
  idDocumentToId,
  Meta,
  ReportModelName,
  State,
  TravelState,
  User,
  UserSimple
} from 'abrechnung-common/types.js'
import mongoose, { model, QueryFilter, Types } from 'mongoose'
import { reviewerProjects } from '../projectHierarchy.js'
import { PaginationQuery } from './controller.js'
import { NotFoundError } from './error.js'
import { AuthenticatedExpressRequest } from './types.js'

interface SearchQuery extends PaginationQuery {
  term: string
}

@Tags('Search')
@Route('search')
@Security('cookieAuth', ['user'])
@Security('httpBearer', ['user'])
export class SearchController {
  @Get()
  public async get(@QueryParams() query: SearchQuery, @Request() request: AuthenticatedExpressRequest) {
    const meta: Meta = { limit: query.limit || 10, page: query.page || 1, count: 1, countPages: 1 }
    const result = await simpleSearch(query.term, request.user, meta.limit, meta.page)
    meta.count = result.total
    if (meta.limit > 0) {
      meta.countPages = Math.ceil(meta.count / meta.limit)
    }
    return { data: result.rows, meta }
  }

  @Get('ref')
  public async getByRef(@QueryParam() ref: number, @QueryParam() type: ReportModelName, @Request() request: AuthenticatedExpressRequest) {
    const projects = type === 'Advance' ? [] : await reviewerProjects(request.user._id)
    const filter = getPermissionFilter(request.user, projects)[type]
    const report = await model<{ state: AnyState; name: string; owner: UserSimple; project: IdDocument<Types.ObjectId> }>(type)
      .findOne({ ...filter, reference: ref })
      .select({ _id: 1, state: 1, name: 1, owner: 1, project: 1 })
      .lean()
    if (!report) {
      throw new NotFoundError(`No ${type} with ref: '${ref}' found or not allowed`)
    }
    const { project, ...data } = report
    const projectReview = report.state === State.IN_PROJECT_REVIEW && projects.some((id) => id.equals(idDocumentToId(project)))
    return { data: projectReview ? { ...data, projectReview } : data }
  }
}

function getPermissionFilter(user: User, reviewProjects: Types.ObjectId[]) {
  const permissionFilter = (states?: Set<number>, projects?: IdDocument[], reviewable = true) => {
    const ors: QueryFilter<{ state: number; project: Types.ObjectId }>[] = []
    if (reviewable && reviewProjects.length) ors.push({ state: State.IN_PROJECT_REVIEW, project: { $in: reviewProjects } })
    if (states && states.size > 0) {
      ors.push({ state: { $in: Array.from(states) } })
    }
    if (projects && projects.length > 0) {
      const projectIds = projects.map((p) => idDocumentToId(p))
      ors.push({ project: { $in: projectIds } })
    }
    return { historic: false, $or: [{ owner: user._id }, ...ors] }
  }

  if (user.access.admin) {
    const currentReports = { historic: false }
    return { Travel: currentReports, ExpenseReport: currentReports, HealthCareCost: currentReports, Advance: currentReports }
  }

  const travelStates = new Set<number>()
  if (user.access['approve/travel']) {
    travelStates.add(TravelState.APPLIED_FOR)
    travelStates.add(TravelState.APPROVED)
  }
  if (user.access['examine/travel']) {
    travelStates.add(TravelState.APPROVED)
    travelStates.add(TravelState.IN_REVIEW)
    travelStates.add(TravelState.REVIEW_COMPLETED)
  }
  if (user.access['book/travel']) {
    travelStates.add(State.BOOKABLE)
    travelStates.add(State.BOOKED)
  }

  const expenseReportStates = new Set<number>()
  if (user.access['examine/expenseReport']) {
    expenseReportStates.add(ExpenseReportState.IN_WORK)
    expenseReportStates.add(ExpenseReportState.IN_REVIEW)
    expenseReportStates.add(ExpenseReportState.REVIEW_COMPLETED)
  }
  if (user.access['book/expenseReport']) {
    expenseReportStates.add(State.BOOKABLE)
    expenseReportStates.add(State.BOOKED)
  }

  const healthCareCostStates = new Set<number>()
  if (user.access['examine/healthCareCost']) {
    healthCareCostStates.add(HealthCareCostState.IN_WORK)
    healthCareCostStates.add(HealthCareCostState.IN_REVIEW)
    healthCareCostStates.add(HealthCareCostState.REVIEW_COMPLETED)
  }
  if (user.access['book/healthCareCost']) {
    healthCareCostStates.add(State.BOOKABLE)
    healthCareCostStates.add(State.BOOKED)
  }

  const advanceStates = new Set<number>()
  if (user.access['approve/advance']) {
    advanceStates.add(AdvanceState.APPLIED_FOR)
    advanceStates.add(AdvanceState.APPROVED)
  }
  if (user.access['book/advance']) {
    advanceStates.add(State.BOOKABLE)
    advanceStates.add(State.BOOKED)
  }

  return {
    Travel: permissionFilter(travelStates, user.projects.supervised),
    ExpenseReport: permissionFilter(expenseReportStates, user.projects.supervised),
    HealthCareCost: permissionFilter(healthCareCostStates, user.projects.supervised),
    Advance: permissionFilter(advanceStates, user.projects.supervised, false)
  }
}

async function simpleSearch(termRaw: string, user: User<Types.ObjectId>, limit: number, page: number) {
  const term = termRaw.trim()
  if (!term) {
    return { rows: [], total: 0 }
  }
  const projects = await reviewerProjects(user._id)
  const filter = getPermissionFilter(user, projects)
  const match = (reportModelName: ReportModelName) => ({ $match: { $text: { $search: term }, ...filter[reportModelName] } })
  const pipeline = [
    match('Travel'),
    { $addFields: { _reportModelName: 'Travel' } },
    { $unionWith: { coll: 'expensereports', pipeline: [match('ExpenseReport'), { $addFields: { _reportModelName: 'ExpenseReport' } }] } },
    {
      $unionWith: { coll: 'healthcarecosts', pipeline: [match('HealthCareCost'), { $addFields: { _reportModelName: 'HealthCareCost' } }] }
    },
    { $unionWith: { coll: 'advances', pipeline: [match('Advance'), { $addFields: { _reportModelName: 'Advance' } }] } },
    {
      $project: {
        name: 1,
        _id: 1,
        state: 1,
        score: { $meta: 'textScore' },
        _reportModelName: 1,
        owner: 1,
        projectReview: { $and: [{ $eq: ['$state', State.IN_PROJECT_REVIEW] }, { $in: ['$project', projects] }] }
      }
    },
    { $sort: { score: -1 } },
    { $facet: { rows: [{ $skip: (page - 1) * limit }, { $limit: limit }], count: [{ $count: 'total' }] } },
    { $project: { rows: 1, total: { $ifNull: [{ $arrayElemAt: ['$count.total', 0] }, 0] } } }
  ]
  const result = (await mongoose.connection.collection('travels').aggregate(pipeline).toArray())[0] as {
    rows: {
      name: string
      _id: Types.ObjectId
      owner: Types.ObjectId
      state: AnyState
      projectReview: boolean
      score: number
      _reportModelName: ReportModelName
    }[]
    total: number
  }
  return result
}
