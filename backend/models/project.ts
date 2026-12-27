import { _id, baseCountries, baseCurrencies, Project, ProjectSimple, ProjectUsers } from 'abrechnung-common/types.js'
import { sumAmounts } from 'abrechnung-common/utils/scripts.js'
import mongoose, { HydratedDocument, InferSchemaType, Model, model, Schema, Types } from 'mongoose'
import { costObject } from './helper.js'
import Organisation from './organisation.js'

interface Methods {
  addToBalance(reportTotal: number, session?: mongoose.ClientSession | null): Promise<void>
}

export const projectSchema = () =>
  new Schema<Project<Types.ObjectId>, Model<Project<Types.ObjectId>>, Methods>({
    identifier: { type: String, trim: true, required: true, unique: true, index: true },
    organisation: { type: Schema.Types.ObjectId, ref: 'Organisation', required: true, index: true },
    baseCountry: { type: String, enum: baseCountries, required: true, immutable: true, hide: true },
    baseCurrency: { type: String, enum: baseCurrencies, required: true, immutable: true, hide: true },
    name: { type: String, trim: true },
    parentProject: { type: Schema.Types.ObjectId, ref: 'Project', index: true },
    projectReviewer: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    budget: Object.assign({ description: 'in EUR' }, costObject({ exchangeRate: false, receipts: false, required: false, min: 0 })),
    balance: Object.assign({ description: 'in EUR' }, costObject({ exchangeRate: false, receipts: false, required: true, min: 0 }))
  })

const schema = projectSchema()

schema.pre('validate', async function () {
  // Project budgets, balances and existing reports must keep their original units.
  if (this.isNew || this.isModified('organisation')) {
    const organisation = await Organisation.findById(this.organisation, { baseCountry: 1, baseCurrency: 1 }).lean()
    if (!organisation) {
      this.invalidate('organisation', 'invalidOrganisation')
      return
    }
    if (this.isNew) {
      this.baseCountry = organisation.baseCountry
      this.baseCurrency = organisation.baseCurrency
    } else if (this.baseCountry !== organisation.baseCountry || this.baseCurrency !== organisation.baseCurrency) {
      this.invalidate('organisation', 'incompatibleSettlementSettings')
    }
  }
  if (this.isModified('projectReviewer') && this.projectReviewer && !(await model('User').exists({ _id: this.projectReviewer }))) {
    this.invalidate('projectReviewer', 'invalidProjectReviewer')
  }
  if (!this.isModified('parentProject') && !this.isModified('organisation')) return
  const projects = model<Project<Types.ObjectId>>('Project')
  const seen = new Set([this._id.toString()])
  let parent = this.parentProject
  while (parent) {
    if (seen.has(parent.toString())) {
      this.invalidate('parentProject', 'projectHierarchyCycle')
      return
    }
    seen.add(parent.toString())
    const ancestor = await projects.findOne({ _id: parent, organisation: this.organisation }).select('parentProject').lean()
    if (!ancestor) {
      this.invalidate('parentProject', 'invalidParentProject')
      return
    }
    parent = ancestor.parentProject
  }
  if (
    !this.isNew &&
    this.isModified('organisation') &&
    (await projects.exists({ parentProject: this._id, organisation: { $ne: this.organisation } }))
  ) {
    this.invalidate('organisation', 'invalidParentProject')
  }
})

// biome-ignore lint/complexity/noBannedTypes: mongoose uses {} as type
type ProjectModel = Model<Project<Types.ObjectId>, {}, Methods>
// When calling this method from populated paths, only the populated field are in the document
interface ProjectSimpleDoc extends Methods, HydratedDocument<ProjectSimple> {}

schema.methods.addToBalance = async function (this: ProjectSimpleDoc, reportTotal: number, session: mongoose.ClientSession | null = null) {
  if (reportTotal <= 0) {
    return
  }
  const doc = await model<Project<Types.ObjectId>, ProjectModel>('Project').findOne({ _id: this._id }).session(session)
  if (!doc) {
    return
  }
  doc.balance.amount = sumAmounts(doc.balance.amount, reportTotal)
  await doc.save({ session })
}

export type ProjectSchema = InferSchemaType<typeof schema>
export type IProject = ProjectSchema & { _id: _id }

export default model('Project', schema)

export interface ProjectDoc extends Methods, HydratedDocument<Project<Types.ObjectId>> {}

export const projectUsersSchema = new Schema<ProjectUsers<Types.ObjectId>>({
  assignees: { type: [{ type: Schema.Types.ObjectId, ref: 'User' }], required: true, label: 'labels.addAssignees' },
  supervisors: { type: [{ type: Schema.Types.ObjectId, ref: 'User' }], required: true, label: 'labels.addSupervisors' }
})
