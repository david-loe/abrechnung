import { locks } from 'node:worker_threads'
import {
  type ExpenseReport,
  type HealthCareCost,
  idDocumentToId,
  type ReportModelNameWithoutAdvance,
  reportModelNamesWithoutAdvance,
  State,
  type Travel
} from 'abrechnung-common/types.js'
import mongoose, { type HydratedDocument, type mongo, type QueryFilter, type Types } from 'mongoose'
import { setResponse } from './controller/controller.js'
import { NotAllowedError, NotFoundError } from './controller/error.js'
import type { AuthenticatedExpressRequest } from './controller/types.js'
import { delegationContext } from './delegationScope.js'
import { checkIfUserIsProjectSupervisor } from './helper.js'
import { emitIntegrationEvent } from './integrations/dispatcher.js'
import { addHistoryEntry } from './models/helper.js'
import { inheritingProjects, resolveProjectReviewer, reviewerProjects, withProjectHierarchy } from './projectHierarchy.js'

type ReviewReport =
  | Travel<Types.ObjectId, mongo.Binary>
  | ExpenseReport<Types.ObjectId, mongo.Binary>
  | HealthCareCost<Types.ObjectId, mongo.Binary>

export function reviewModel(name: ReportModelNameWithoutAdvance) {
  return mongoose.model<ReviewReport>(name)
}

function withReportReview<T>(reportId: string, action: () => Promise<T>) {
  return withProjectHierarchy('shared', () => locks.request(`submit-report-${reportId}`, action))
}

export function submitForReview<T extends ReviewReport>(
  body: { _id: string; comment?: string },
  request: AuthenticatedExpressRequest,
  role: 'owner' | 'examiner',
  model: { findById(id: string): PromiseLike<(HydratedDocument<T> & { saveToHistory(): Promise<void> }) | null> },
  validate: (report: T, language: string) => Promise<void>
) {
  return withReportReview(body._id, async () => {
    const report = await model.findById(body._id)
    if (!report) throw new NotFoundError()
    const user = request.user
    const allowed = role === 'examiner' ? checkIfUserIsProjectSupervisor(user, report.project._id) : report.owner._id.equals(user._id)
    if (!allowed || report.historic || report.state !== State.EDITABLE_BY_OWNER) throw new NotAllowedError()
    await validate(report, user.settings.language)
    const source = await resolveProjectReviewer(report.project._id)
    await report.saveToHistory()
    report.$where = { state: State.EDITABLE_BY_OWNER, historic: false }
    report.set({
      state: source ? State.IN_PROJECT_REVIEW : State.IN_REVIEW,
      editor: user._id,
      comment: body.comment,
      [`log.${State.IN_PROJECT_REVIEW}`]: undefined,
      [`log.${State.IN_REVIEW}`]: { by: delegationContext.getStore()?.actor._id ?? user._id, on: new Date() }
    })
    await report.save()
    const result = report.toObject<T>()
    await emitIntegrationEvent({ type: 'report.review_requested', report: result })
    return setResponse(result)
  })
}

export async function pendingReviewFilter(userId: Types.ObjectId) {
  const projects = await reviewerProjects(userId)
  const filter: QueryFilter<mongo.Document> = { historic: false, state: State.IN_PROJECT_REVIEW, project: { $in: projects } }
  return filter
}

export async function projectReviewCount(userId: Types.ObjectId) {
  const filter = await pendingReviewFilter(userId)
  if (!filter.project.$in.length) return 0
  const counts = await Promise.all(reportModelNamesWithoutAdvance.map((name) => reviewModel(name).countDocuments(filter)))
  return counts.reduce((total, count) => total + count, 0)
}

export async function decideProjectReview(
  name: ReportModelNameWithoutAdvance,
  id: string,
  user: Types.ObjectId,
  action: 'approve' | 'return',
  comment?: string
) {
  return withReportReview(id, async () => {
    const filter = await pendingReviewFilter(user)
    const report = await reviewModel(name).findOne({ ...filter, _id: id })
    if (!report) throw new NotAllowedError()
    report.$where = { state: State.IN_PROJECT_REVIEW, updatedAt: report.updatedAt, historic: false }
    await addHistoryEntry(report, name)
    report.set('editor', user)
    report.set('comment', comment)
    if (action === 'approve') {
      report.state = State.IN_REVIEW
      report.set(`log.${State.IN_PROJECT_REVIEW}`, { by: user, on: new Date() })
    } else {
      report.state = State.EDITABLE_BY_OWNER
    }
    await report.save()
    const result = report.toObject()
    if (action === 'return' && 'stages' in result) {
      await emitIntegrationEvent({ type: 'travel.back_to_approved', report: result })
    } else {
      await emitIntegrationEvent({ type: action === 'approve' ? 'report.review_requested' : 'report.back_to_in_work', report: result })
    }
    return setResponse(result)
  })
}

async function updatePendingReviews(name: ReportModelNameWithoutAdvance, projects: Types.ObjectId[], hasReviewer: boolean) {
  const model = reviewModel(name)
  const filter: QueryFilter<mongo.Document> = { historic: false, state: State.IN_PROJECT_REVIEW, project: { $in: projects } }
  for await (const pending of model.find(filter).cursor()) {
    if (!hasReviewer) {
      const updated = await model.updateOne({ _id: pending._id, ...filter }, { $set: { state: State.IN_REVIEW } })
      if (!updated.modifiedCount) continue
      pending.state = State.IN_REVIEW
    }
    await emitIntegrationEvent({ type: hasReviewer ? 'report.project_reassigned' : 'report.review_requested', report: pending.toObject() })
  }
}

export async function reconcileProjectReviews(projectId: Types.ObjectId, previousReviewer?: Types.ObjectId) {
  const source = await resolveProjectReviewer(projectId)
  if (source?.reviewer.equals(previousReviewer)) return
  const projects = await inheritingProjects([projectId])
  for (const name of reportModelNamesWithoutAdvance) await updatePendingReviews(name, projects, Boolean(source))
}

// Resume a handoff interrupted after saving the project settings.
export async function forwardUnassignedReviews() {
  for (const name of reportModelNamesWithoutAdvance) {
    const projects = await reviewModel(name).distinct('project', { historic: false, state: State.IN_PROJECT_REVIEW })
    for (const project of projects) {
      const id = idDocumentToId(project)
      if (!(await resolveProjectReviewer(id))) await updatePendingReviews(name, [id], false)
    }
  }
}
