import { locks } from 'node:worker_threads'
import type { _id, Project as IProject } from 'abrechnung-common/types.js'
import { Types } from 'mongoose'
import { delegationContext } from './delegationScope.js'
import Project from './models/project.js'

// The API can route independent reports concurrently. A hierarchy edit must finish
// moving its pending reports before a submission or decision uses the new tree.
export function withProjectHierarchy<T>(mode: 'shared' | 'exclusive', action: () => Promise<T>) {
  return locks.request('project-review-hierarchy', { mode }, action)
}

export async function resolveProjectReviewer(projectId: _id) {
  let id: _id | null | undefined = projectId
  while (id) {
    const project: Pick<IProject<Types.ObjectId>, '_id' | 'identifier' | 'parentProject' | 'projectReviewer'> | null =
      await Project.findById(id).select('parentProject projectReviewer identifier').lean()
    if (!project) return null
    if (project.projectReviewer) return { reviewer: project.projectReviewer, project: project._id, identifier: project.identifier }
    id = project.parentProject
  }
  return null
}

// Stop each descent at an explicit assignment, which starts a different review scope.
export async function inheritingProjects(roots: Types.ObjectId[]) {
  const ids = [...roots]
  let parents = roots
  while (parents.length) {
    parents = await Project.distinct('_id', { parentProject: { $in: parents }, projectReviewer: null })
    ids.push(...parents)
  }
  return ids
}

export async function reviewerProjects(userId: Types.ObjectId) {
  if (delegationContext.getStore()) return []
  return inheritingProjects(await Project.distinct('_id', { projectReviewer: userId }))
}
