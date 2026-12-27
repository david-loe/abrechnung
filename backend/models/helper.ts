import { getCostExchangeRateValidationResults } from 'abrechnung-common/report/validator.js'
import {
  AddUp,
  AdvanceBase,
  AnyState,
  Cost,
  defaultSettlementSettings,
  FlatAddUp,
  hexColorRegex,
  IdDocument,
  idDocumentToId,
  Log,
  MoneyNotNull,
  Project,
  ReportModelName,
  ReportModelNameWithoutAdvance,
  State,
  textColors,
  UserSimple
} from 'abrechnung-common/types.js'
import { getBaseCurrencyAmount, multiplyAmountAndRound, roundAmount } from 'abrechnung-common/utils/scripts.js'
import mongoose, { Document, HydratedDocument, PopulateOptions, Query, Schema, Types } from 'mongoose'
import { delegationContext } from '../delegationScope.js'
import { AdvanceDoc } from './advance.js'
import { ProjectDoc } from './project.js'
import { nextReference } from './referenceCounter.js'

export function invalidateMissingCostExchangeRates(
  doc: Pick<Document, 'invalidate'> & { project: Project },
  costs: Cost[],
  collection: 'expenses' | 'stages'
) {
  for (const [index, cost] of costs.entries()) {
    for (const issue of getCostExchangeRateValidationResults(cost, `${collection}.${index}.cost`, doc.project.baseCurrency)) {
      doc.invalidate(issue.path, issue.code)
    }
  }
}

const bookingSides = ['debit', 'credit'] as const

export function costObject(options: {
  exchangeRate: boolean
  receipts: boolean
  required: boolean
  receiptsRequired?: boolean
  min?: number
  defaultCurrency?: string | null
  defaultAmount?: number | null
}) {
  // receiptsRequired defaults to required
  const opts = { defaultCurrency: null, defaultAmount: null, receiptsRequired: options.required, ...options }
  // biome-ignore lint/suspicious/noExplicitAny: typing to complex
  const type: any = {
    amount: {
      type: Number,
      min: opts.min,
      required: opts.required,
      default: opts.required && opts.defaultAmount === null ? 0 : opts.defaultAmount,
      set: (value: number | null | undefined) => (typeof value === 'number' && Number.isNaN(value) ? null : value)
    }
  }
  if (opts.exchangeRate) {
    type.exchangeRate = { type: { date: { type: Date }, rate: { type: Number, min: 0 }, amount: { type: Number, min: opts.min } } }
    type.currency = { type: String, ref: 'Currency', required: opts.required, default: opts.defaultCurrency }
  }
  if (opts.receipts) {
    type.receipts = { type: [{ type: Schema.Types.ObjectId, ref: 'DocumentFile', required: opts.receiptsRequired }] }
    type.date = {
      type: Date,
      validate: { validator: (v: Date | string | number) => Date.now() >= new Date(v).valueOf(), message: 'futureNotAllowed' },
      required: opts.required
    }
  }
  return { type, required: opts.required, default: () => ({}) }
}

export function positionedCostObject(options: { required: boolean; receiptsRequired?: boolean; min?: number }) {
  const opts = { receiptsRequired: options.required, ...options }
  return {
    type: {
      positions: {
        type: [
          {
            kind: { type: String, enum: ['manual', 'ownCar'], required: true, default: 'manual' },
            description: { type: String, trim: true },
            grossAmount: { type: Number, min: opts.min, required: true },
            vatRate: { type: Number, min: 0, max: 100, required: true, default: 0 },
            vatAmountOverride: { type: Number },
            project: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
            category: { type: Schema.Types.ObjectId, ref: 'Category', required: true }
          }
        ],
        required: options.required,
        default: () => []
      },
      exchangeRate: { type: { date: { type: Date }, rate: { type: Number, min: 0 } } },
      currency: {
        type: String,
        ref: 'Currency',
        required: options.required,
        default: options.required ? defaultSettlementSettings.baseCurrency : null
      },
      receipts: { type: [{ type: Schema.Types.ObjectId, ref: 'DocumentFile', required: opts.receiptsRequired }] },
      date: {
        type: Date,
        validate: { validator: (v: Date | string | number) => Date.now() >= new Date(v).valueOf(), message: 'futureNotAllowed' },
        required: options.required
      }
    },
    required: options.required,
    default: () => ({ positions: [] })
  }
}

export async function getCostPositionValidationIssues(
  costs: Cost<Types.ObjectId>[],
  baseCurrency: Project['baseCurrency'],
  categoryFor: 'Travel' | 'ExpenseReport',
  requirePositions: boolean,
  requireSinglePositionDescription: boolean
) {
  const issues: { path: string; message: string }[] = []
  const positions = costs.flatMap((cost, costIndex) =>
    cost.positions.map((position, positionIndex) => ({ costIndex, positionIndex, position }))
  )
  if (positions.length === 0) {
    if (requirePositions) {
      costs.forEach((_, costIndex) => {
        issues.push({ path: `${costIndex}.positions`, message: 'required' })
      })
    }
    return issues
  }
  const projectIds = Array.from(
    new Set(positions.map(({ position }) => idDocumentToId(position.project)?.toString()).filter((id): id is string => Boolean(id)))
  )
  const categoryIds = Array.from(
    new Set(positions.map(({ position }) => idDocumentToId(position.category)?.toString()).filter((id): id is string => Boolean(id)))
  )
  const [projects, categories] = await Promise.all([
    mongoose
      .model<Project<Types.ObjectId>>('Project')
      .find({ _id: { $in: projectIds } }, { organisation: 1, baseCurrency: 1 })
      .lean(),
    mongoose
      .model<{ _id: Types.ObjectId; for: 'Travel' | 'ExpenseReport' | 'both' }>('Category')
      .find({ _id: { $in: categoryIds } }, { for: 1 })
      .lean()
  ])
  const projectsById = new Map(projects.map((project) => [project._id.toString(), project]))
  const categoriesById = new Map(categories.map((category) => [category._id.toString(), category]))
  const organisationIds = Array.from(new Set(projects.map(({ organisation }) => organisation.toString())))
  const organisations = await mongoose
    .model<{ _id: Types.ObjectId; accountingSettings: { vatAccountingEnabled: boolean; vatRates: { rate: number }[] } }>('Organisation')
    .find({ _id: { $in: organisationIds } })
    .select({ 'accountingSettings.vatAccountingEnabled': 1, 'accountingSettings.vatRates.rate': 1 })
    .lean()
  const organisationsById = new Map(organisations.map((organisation) => [organisation._id.toString(), organisation]))

  for (const [costIndex, cost] of costs.entries()) {
    if (requirePositions && cost.positions.length < 1) {
      issues.push({ path: `${costIndex}.positions`, message: 'required' })
    }
    for (const [positionIndex, position] of cost.positions.entries()) {
      const prefix = `${costIndex}.positions.${positionIndex}`
      if (position.kind === 'manual' && (requireSinglePositionDescription || cost.positions.length > 1) && !position.description?.trim()) {
        issues.push({ path: `${prefix}.description`, message: 'required' })
      }
      const projectValue = idDocumentToId(position.project)
      if (!projectValue) {
        issues.push({ path: `${prefix}.project`, message: 'invalidProject' })
        continue
      }
      const projectId = projectValue.toString()
      const project = projectsById.get(projectId)
      if (!project) {
        issues.push({ path: `${prefix}.project`, message: 'invalidProject' })
      } else {
        if (project.baseCurrency !== baseCurrency) {
          issues.push({ path: `${prefix}.project`, message: 'incompatibleBaseCurrency' })
        }
        const accountingSettings = organisationsById.get(project.organisation.toString())?.accountingSettings
        const allowedRates = accountingSettings?.vatRates.map(({ rate }) => rate) ?? [0]
        if (!allowedRates.includes(position.vatRate)) {
          issues.push({ path: `${prefix}.vatRate`, message: 'invalidVatRate' })
        }
        if (typeof position.vatAmountOverride === 'number') {
          const hasValidPrecision = roundAmount(position.vatAmountOverride) === position.vatAmountOverride
          const isWithinGrossAmount =
            position.grossAmount >= 0
              ? position.vatAmountOverride >= 0 && position.vatAmountOverride <= position.grossAmount
              : position.vatAmountOverride <= 0 && position.vatAmountOverride >= position.grossAmount
          if (
            !accountingSettings?.vatAccountingEnabled ||
            position.kind === 'ownCar' ||
            position.vatRate === 0 ||
            !hasValidPrecision ||
            !isWithinGrossAmount
          ) {
            issues.push({ path: `${prefix}.vatAmountOverride`, message: 'invalidVatAmountOverride' })
          }
        }
      }

      const categoryValue = idDocumentToId(position.category)
      if (!categoryValue) {
        issues.push({ path: `${prefix}.category`, message: 'invalidCategory' })
        continue
      }
      const categoryId = categoryValue.toString()
      const category = categoriesById.get(categoryId)
      if (!category || (category.for !== 'both' && category.for !== categoryFor)) {
        issues.push({ path: `${prefix}.category`, message: 'invalidCategory' })
      }
    }
  }
  return issues
}

export function logObject<T extends AnyState>(states: readonly T[]) {
  const logEntry = { type: { on: { type: Date, required: true }, by: { type: Schema.Types.ObjectId, ref: 'User', required: true } } }
  const log: { type: { [key in T]?: typeof logEntry }; required: true; default: () => Record<string, never> } = {
    type: {},
    required: true,
    default: () => ({})
  }
  for (const state of states) {
    log.type[state] = logEntry
  }
  return log
}

// A handoff retry belongs to one stay in financial review. The handoff itself uses updateMany.
export function clearFinanceNotificationOnStateChange(doc: Document) {
  if (!doc.isNew && doc.isModified('state')) {
    doc.set('financeReviewNotificationPending', undefined)
    doc.markModified('financeReviewNotificationPending')
  }
}

export function setLog(doc: HydratedDocument<{ state: AnyState; log: Log<Types.ObjectId>; editor: UserSimple<Types.ObjectId> }>) {
  if (doc.isModified('state') && doc.state !== State.IN_PROJECT_REVIEW && !doc.log[doc.state]) {
    doc.log[doc.state] = { on: new Date(), by: delegationContext.getStore()?.actor ?? doc.editor }
  }
}

export function colorSchema<L extends string | undefined>(label: L, required = true) {
  return {
    type: {
      color: { type: String, required: true, validate: hexColorRegex, description: 'Hex: #rrggbb / #rgb' },
      text: { type: String, enum: textColors, required: true }
    },
    required,
    label
  }
}

export function validateReportOrganisation(
  report: Pick<Document, 'isNew' | 'invalidate'> & { project: Project<Types.ObjectId>; organisation: Types.ObjectId; historic: boolean }
) {
  if (!report.project?.organisation) {
    report.invalidate('project', 'invalidProject')
    return false
  }
  if (report.isNew && !report.historic) report.organisation = report.project.organisation
  if (!report.organisation?.equals(report.project.organisation)) {
    report.invalidate('project', 'incompatibleOrganisation')
    return false
  }
  return true
}

export function requestBaseSchema<S extends AnyState = AnyState>(
  stages: readonly S[],
  defaultState: S,
  modelName: string,
  advancesAndAddUp = true,
  addUpLumpSums = true
) {
  const schema = {
    name: { type: String },
    reference: { type: Number, index: true, unique: true, sparse: true, min: 0 },
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    organisation: { type: Schema.Types.ObjectId, ref: 'Organisation', required: true, immutable: true, index: true },
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    state: { type: Number, required: true, enum: stages, default: defaultState },
    log: logObject(stages),
    editor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    comment: { type: String },
    comments: {
      type: [
        {
          text: { type: String },
          author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          toState: { type: Number, required: true, enum: stages }
        }
      ]
    },
    bookingRemark: { type: String },
    bookings: {
      type: [
        {
          side: { type: String, enum: bookingSides, required: true },
          ledgerAccount: { type: Schema.Types.ObjectId, ref: 'LedgerAccount', required: true },
          amount: { type: Number, min: 0, required: true },
          date: { type: Date, required: true },
          project: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
          remark: { type: String, trim: true }
        }
      ]
    },
    history: { type: [{ type: Schema.Types.ObjectId, ref: modelName }] },
    historic: { type: Boolean, required: true, default: false }
  }

  const addUp = {
    project: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    currency: { type: String, ref: 'Currency', required: true },
    balance: costObject({ exchangeRate: false, receipts: false, required: true, min: 0 }),
    total: costObject({ exchangeRate: false, receipts: false, required: true, min: 0 }),
    expenses: costObject({ exchangeRate: false, receipts: false, required: true }),
    advance: costObject({ exchangeRate: false, receipts: false, required: true, min: 0 }),
    advanceOverflow: { type: Boolean, required: true, default: false },
    negativeTotal: { type: Boolean, required: true, default: false },
    ...(addUpLumpSums ? { lumpSums: costObject({ exchangeRate: false, receipts: false, required: false, defaultAmount: 0 }) } : {})
  }

  const schemaWithAdvances = Object.assign(
    schema,
    advancesAndAddUp
      ? {
          notifiedProjectReviewer: { type: Schema.Types.ObjectId, select: false },
          financeReviewNotificationPending: { type: Boolean, select: false, index: { sparse: true } },
          advances: {
            type: [{ type: Schema.Types.ObjectId, ref: 'Advance' }],
            set: (arr: IdDocument[]) => {
              const unique = Array.from(new Set(arr.map((doc) => idDocumentToId(doc).toString())))
              return unique.map((str) => new Types.ObjectId(str))
            }
          },
          addUp: { type: [addUp] }
        }
      : {}
  )

  return schemaWithAdvances
}
export function place(required = true, withPlace = true, withSpecial = true) {
  return {
    type: {
      country: { type: String, ref: 'Country', required: required },
      ...(withPlace ? { place: { type: String, required: required } } : {}),
      ...(withSpecial ? { special: { type: String } } : {})
    },
    required
  }
}
export function travelBaseSchema() {
  return {
    reason: { type: String, required: true },
    destinationPlace: place(true, true, false),
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    claimSpouseRefund: { type: Boolean },
    fellowTravelersNames: { type: String }
  }
}

export function populateSelected<DocType extends {}>(
  query: Query<DocType, DocType>,
  projectionPopulateMap: Partial<Record<keyof DocType, PopulateOptions[]>>
) {
  const projection = query.projection() || {}
  const runAll = !query.selected()
  const isExclusiv = query.selectedExclusively()
  const isInclusiv = query.selectedInclusively()
  const populates = []
  for (const key of Object.keys(projectionPopulateMap)) {
    const value = projectionPopulateMap[key as keyof DocType]
    if (!value) continue
    if (runAll || (isExclusiv && projection[key] !== 0) || (isInclusiv && projection[key] === 1)) {
      for (const populate of value) {
        populates.push(query.populate(populate))
      }
    }
  }
  return Promise.allSettled(populates)
}

export function populateAll<DocType extends {}>(
  // biome-ignore lint/complexity/noBannedTypes: mongoose uses {} as type
  doc: Document<unknown, {}, DocType>,
  projectionPopulateMap: Partial<Record<keyof DocType, PopulateOptions[]>>
) {
  const populates: Promise<unknown>[] = []
  for (const key of Object.keys(projectionPopulateMap)) {
    const value = projectionPopulateMap[key as keyof DocType]
    if (!value) continue
    for (const populate of value) {
      populates.push(doc.populate(populate))
    }
  }
  return Promise.allSettled(populates)
}

export async function offsetAdvance(
  report: {
    project: Project
    addUp: FlatAddUp<Types.ObjectId>[]
    advances: AdvanceBase<Types.ObjectId>[]
    exchangeRateDate?: Date | string | null
    exchangeRate?: number | null
    _id: Types.ObjectId
    name: string
  },
  modelName: ReportModelNameWithoutAdvance
) {
  const session = await mongoose.startSession()
  // session.startTransaction() // needs Replica Set
  try {
    for (const addUp of report.addUp) {
      const currency = idDocumentToId(addUp.currency).toString()
      let total: MoneyNotNull = {
        amount: addUp.total.amount || 0,
        currency: addUp.currency,
        ...(currency !== report.project.baseCurrency && typeof report.exchangeRate === 'number' && report.exchangeRateDate
          ? {
              exchangeRate: {
                date: report.exchangeRateDate,
                rate: report.exchangeRate,
                amount: multiplyAmountAndRound(addUp.total.amount || 0, report.exchangeRate)
              }
            }
          : {})
      }
      const matchingAdvances = report.advances
        .filter((advance) => advance.project._id.equals(idDocumentToId(addUp.project)))
        .sort((left, right) => {
          const leftAmount =
            currency === idDocumentToId(left.balance.currency)
              ? left.balance.amount
              : getBaseCurrencyAmount(left.balance, report.project.baseCurrency)
          const rightAmount =
            currency === idDocumentToId(right.balance.currency)
              ? right.balance.amount
              : getBaseCurrencyAmount(right.balance, report.project.baseCurrency)
          return leftAmount - rightAmount
        })
      for (const advance of matchingAdvances) {
        if (advance.project._id.equals(idDocumentToId(addUp.project))) {
          total = await (advance as AdvanceDoc).offset(total, modelName, report._id, report.name, session)
        }
      }
    }

    // await session.commitTransaction() // needs Replica Set
  } catch (error) {
    // await session.abortTransaction() // needs Replica Set
    // biome-ignore lint/complexity/noUselessCatch: finally needs catch
    throw error
  } finally {
    await session.endSession()
  }
}

export async function addToProjectBalance(report: { addUp: AddUp[]; project: Project; exchangeRate?: number | null }) {
  const session = await mongoose.startSession()
  // session.startTransaction() // needs Replica Set
  try {
    for (const addUp of report.addUp) {
      const amount =
        idDocumentToId(addUp.currency) !== report.project.baseCurrency && typeof report.exchangeRate === 'number'
          ? multiplyAmountAndRound(addUp.total.amount, report.exchangeRate)
          : addUp.total.amount
      await (addUp.project as ProjectDoc).addToBalance(amount, session)
    }
    // await session.commitTransaction() // needs Replica Set
  } catch (error) {
    // await session.abortTransaction() // needs Replica Set
    // biome-ignore lint/complexity/noUselessCatch: finally needs catch
    throw error
  } finally {
    await session.endSession()
  }
}

type ReferenceDoc = { reference: number; historic?: boolean }
export async function addReferenceOnNewDocs(doc: HydratedDocument<ReferenceDoc>, modelName: ReportModelName) {
  if (doc.isNew && !doc.historic) {
    doc.reference = await nextReference(modelName)
  }
}

type HistoryDoc = { reference?: number; historic?: boolean; updatedAt: Date | string; history: Types.ObjectId[] }
export async function addHistoryEntry(doc: HydratedDocument<HistoryDoc>, modelName: string, session: mongoose.ClientSession | null = null) {
  const m = mongoose.model<HistoryDoc>(modelName)
  const dbDoc = await m.findOne({ _id: doc._id, historic: false }, { history: 0 }).session(session).lean()
  if (!dbDoc) {
    throw new Error(`${modelName} (${doc._id}) not found while saving to history`)
  }
  dbDoc._id = new mongoose.Types.ObjectId()
  dbDoc.updatedAt = new Date()
  dbDoc.historic = true
  dbDoc.reference = undefined
  const old = new m(dbDoc)
  old.$locals.SKIP_POST_SAFE_HOOK = true
  await old.save({ timestamps: false, session })
  doc.history.push(old._id)
  doc.markModified('history')
}
