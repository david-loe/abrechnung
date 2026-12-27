import {
  AddUp,
  Comment,
  distanceRefundTypes,
  Travel,
  TravelRecord,
  TravelSettings,
  TravelState,
  transportTypes,
  travelStates
} from 'abrechnung-common/types.js'
import { addUp, getCostGrossAmount } from 'abrechnung-common/utils/scripts.js'
import mongoose, { HydratedDocument, Model, model, mongo, Query, Schema, Types } from 'mongoose'
import { delegationContext } from '../delegationScope.js'
import { createOperationServices, createTravelCalculator } from '../factory.js'
import ApprovedTravel from './approvedTravel.js'
import DocumentFile from './documentFile.js'
import {
  addHistoryEntry,
  addReferenceOnNewDocs,
  addToProjectBalance,
  clearFinanceNotificationOnStateChange,
  costObject,
  getCostPositionValidationIssues,
  invalidateMissingCostExchangeRates,
  offsetAdvance,
  place,
  populateAll,
  populateSelected,
  positionedCostObject,
  requestBaseSchema,
  setLog,
  travelBaseSchema,
  validateReportOrganisation
} from './helper.js'
import { getTravelSettings } from './organisation.js'
import ReportUsage from './reportUsage.js'
import User from './user.js'

interface Methods {
  saveToHistory(): Promise<void>
  calculateExchangeRates(): Promise<void>
  addComment(): void
}

const allowance = {
  country: { type: String, ref: 'Country', required: true },
  special: { type: String },
  refund: costObject({ exchangeRate: false, receipts: false, required: true, min: 0 })
}

const travelSchema = () =>
  new Schema<Travel<Types.ObjectId, mongo.Binary>, Model<Travel<Types.ObjectId, mongo.Binary>>, Methods>(
    Object.assign(requestBaseSchema(travelStates, TravelState.APPLIED_FOR, 'Travel'), travelBaseSchema(), {
      isCrossBorder: { type: Boolean },
      a1Certificate: { type: { exactAddress: { type: String, required: true }, destinationName: { type: String, required: true } } },
      professionalShare: { type: Number, min: 0, max: 1 },
      lastPlaceOfWork: place(false, false),
      progress: { type: Number, min: 0, max: 100, default: 0 },
      stages: [
        {
          departure: { type: Date, required: true },
          arrival: { type: Date, required: true },
          startLocation: place(),
          endLocation: place(),
          midnightCountries: [{ date: { type: Date, required: true }, country: { type: String, ref: 'Country' } }],
          transport: {
            distance: { type: Number, min: 0 },
            distanceRefundType: { type: String, enum: distanceRefundTypes, default: distanceRefundTypes[0] },
            type: { type: String, enum: transportTypes, required: true }
          },
          cost: positionedCostObject({ required: false, min: 0, receiptsRequired: false }),
          purpose: { type: String, enum: ['professional', 'mixed', 'private'], required: true, default: 'professional' },
          note: { type: String }
        }
      ],
      expenses: [
        {
          description: { type: String, required: true },
          cost: positionedCostObject({ required: true, receiptsRequired: false }),
          purpose: { type: String, enum: ['professional', 'mixed'], required: true, default: 'professional' },
          note: { type: String }
        }
      ],
      days: [
        {
          date: { type: Date, required: true },
          cateringRefund: {
            breakfast: { type: Boolean, default: true },
            lunch: { type: Boolean, default: true },
            dinner: { type: Boolean, default: true }
          },
          overnightRefund: { type: Boolean, default: true },
          purpose: { type: String, enum: ['professional', 'private'], default: 'professional' },
          lumpSums: {
            overnight: allowance,
            catering: [
              {
                _id: false,
                ...allowance,
                rate: { type: String, required: true },
                fraction: {
                  type: {
                    numerator: { type: Number, min: 1, required: true, validate: Number.isInteger },
                    denominator: { type: Number, min: 1, required: true, validate: Number.isInteger }
                  },
                  _id: false
                }
              }
            ]
          }
        }
      ]
    }),
    { timestamps: true }
  )

const schema = travelSchema()

const populates = {
  lastPlaceOfWork: [{ path: 'lastPlaceOfWork.country', select: { name: 1, flag: 1, currency: 1 } }],
  destinationPlace: [{ path: 'destinationPlace.country', select: { name: 1, flag: 1, currency: 1, needsA1Certificate: 1 } }],
  days: [
    { path: 'days.lumpSums.overnight.country', select: { name: 1, flag: 1, currency: 1 } },
    { path: 'days.lumpSums.catering.country', select: { name: 1, flag: 1, currency: 1 } }
  ],
  stages: [
    { path: 'stages.cost.currency' },
    { path: 'stages.cost.receipts', select: { name: 1, type: 1 } },
    { path: 'stages.startLocation.country', select: { name: 1, flag: 1, currency: 1 } },
    { path: 'stages.endLocation.country', select: { name: 1, flag: 1, currency: 1 } },
    { path: 'stages.midnightCountries.country', select: { name: 1, flag: 1, currency: 1 } },
    { path: 'stages.cost.positions.project', select: { identifier: 1, organisation: 1 } },
    { path: 'stages.cost.positions.category' }
  ],
  expenses: [
    { path: 'expenses.cost.currency' },
    { path: 'expenses.cost.receipts', select: { name: 1, type: 1 } },
    { path: 'expenses.cost.positions.project', select: { identifier: 1, organisation: 1 } },
    { path: 'expenses.cost.positions.category' }
  ],
  addUp: [{ path: 'addUp.project', select: { identifier: 1, organisation: 1 } }],
  advances: [{ path: 'advances', select: { name: 1, balance: 1, budget: 1, state: 1, project: 1 } }],
  bookings: [{ path: 'bookings.ledgerAccount' }, { path: 'bookings.project', select: { identifier: 1, organisation: 1 } }],
  project: [{ path: 'project' }],
  owner: [{ path: 'owner', select: { name: 1, email: 1, additionalDetails: 1 } }],
  editor: [{ path: 'editor', select: { name: 1, email: 1 } }],
  log: travelStates.map((state) => ({ path: `log.${state}.by`, select: { name: 1, email: 1 } })),
  comments: [{ path: 'comments.author', select: { name: 1, email: 1 } }]
}

schema.pre(
  /^find((?!Update).)*$/,
  async function (this: Query<Travel<Types.ObjectId, mongo.Binary>, Travel<Types.ObjectId, mongo.Binary>>) {
    await populateSelected(this, populates)
  }
)

schema.pre('deleteOne', { document: true, query: false }, async function () {
  const receiptIds: (string | Types.ObjectId)[] = []
  function collectReceipts(records: TravelRecord[]) {
    for (const record of records) {
      if (record.cost) {
        for (const receipt of record.cost.receipts) {
          receiptIds.push(receipt._id)
        }
      }
    }
  }
  collectReceipts(this.stages)
  collectReceipts(this.expenses)
  await Promise.all([
    model('Travel').deleteMany({ _id: { $in: this.history } }),
    model('DocumentFile').deleteMany({ _id: { $in: receiptIds }, owner: this.owner._id })
  ])
})

schema.methods.saveToHistory = async function () {
  await addHistoryEntry(this, 'Travel')

  if (this.state === TravelState.APPROVED && (await getTravelSettings(this.organisation)).vehicleRegistrationWhenUsingOwnCar !== 'none') {
    // move vehicle registration of owner as receipt to 'ownCar' stages
    const receipts = []
    for (const stage of this.stages) {
      if (stage.transport.type === 'ownCar') {
        if (receipts.length === 0) {
          const owner = await User.findOne({ _id: this.owner._id }).lean()
          if (owner?.vehicleRegistration) {
            for (const vr of owner.vehicleRegistration) {
              const doc = await DocumentFile.findOne({ _id: vr._id }).lean()
              if (!doc) continue
              doc._id = new mongoose.Types.ObjectId()
              receipts.push(await DocumentFile.create(doc))
            }
          }
        }
        stage.cost.receipts = receipts
      }
    }
  }
  this.$locals.SKIP_POST_SAFE_HOOK = true
  await this.save()
  this.$locals.SKIP_POST_SAFE_HOOK = false
}

schema.methods.calculateExchangeRates = async function () {
  const { currencyConverter } = createOperationServices()
  const promiseList = []
  for (const stage of this.stages) {
    if (stage.cost.positions.length > 0 && stage.cost.date) {
      promiseList.push(currencyConverter.addCostExchangeRate(stage.cost, stage.cost.date, this.project.baseCurrency))
    }
  }
  for (const expense of this.expenses) {
    promiseList.push(currencyConverter.addCostExchangeRate(expense.cost, expense.cost.date as Date, this.project.baseCurrency))
  }
  await Promise.all(promiseList)
}

schema.methods.addComment = function () {
  if (this.comment) {
    this.comments.push({ text: this.comment, author: delegationContext.getStore()?.actor ?? this.editor, toState: this.state } as Comment<
      Types.ObjectId,
      TravelState
    >)
    this.comment = undefined
  }
}

schema.pre('validate', async function () {
  // History copies the calculated amounts from the original report.
  if (this.historic) return
  const validateAllPositions = this.isNew || this.isModified('project')
  const validateExpensePositions = validateAllPositions || this.isModified('expenses')
  const validateStagePositions = validateAllPositions || this.isModified('stages')
  this.addComment()

  await populateAll(this, populates)
  if (!validateReportOrganisation(this)) return

  // Bulk imports already loaded the settings once for the whole batch.
  const preloaded = this.$locals.settingsByOrganisation as ReadonlyMap<string, TravelSettings> | undefined
  const settings = preloaded?.get(this.organisation.toString()) ?? (await getTravelSettings(this.organisation))
  if (this.isNew || this.isModified('startDate') || this.isModified('endDate')) {
    if (new Date(this.endDate).valueOf() - new Date(this.startDate).valueOf() > settings.maxTravelDayCount * 86_400_000) {
      this.invalidate('endDate', 'maxTravelDayCount')
    }
  }
  if (this.claimSpouseRefund && !settings.allowSpouseRefund && (this.isNew || this.isModified('claimSpouseRefund'))) {
    this.invalidate('claimSpouseRefund', 'allowSpouseRefund')
  }
  const travelCalculator = createTravelCalculator(settings)
  const { conflicts } = await travelCalculator.calc(this)
  const [expenseIssues, stageIssues] = await Promise.all([
    validateExpensePositions
      ? getCostPositionValidationIssues(
          this.expenses.map(({ cost }) => cost),
          this.project.baseCurrency,
          'Travel',
          true,
          false
        )
      : [],
    validateStagePositions
      ? getCostPositionValidationIssues(
          this.stages.map(({ cost }) => cost),
          this.project.baseCurrency,
          'Travel',
          false,
          true
        )
      : []
  ])
  for (const issue of expenseIssues) {
    this.invalidate(`expenses.${issue.path.replace(/^(\d+)\./, '$1.cost.')}`, issue.message)
  }
  for (const issue of stageIssues) {
    this.invalidate(`stages.${issue.path.replace(/^(\d+)\./, '$1.cost.')}`, issue.message)
  }
  for (const [index, stage] of this.stages.entries()) {
    const ownCarPositions = stage.cost.positions.filter(({ kind }) => kind === 'ownCar')
    if (stage.transport.type === 'ownCar' && stage.transport.distance == null) {
      this.invalidate(`stages.${index}.transport.distance`, 'required')
    }
    if (stage.transport.type === 'ownCar' && (stage.cost.positions.length !== 1 || ownCarPositions.length !== 1)) {
      this.invalidate(`stages.${index}.cost.positions`, 'invalidOwnCarPosition')
    }
    if (stage.transport.type !== 'ownCar' && ownCarPositions.length > 0) {
      this.invalidate(`stages.${index}.cost.positions`, 'invalidOwnCarPosition')
    }
    if (getCostGrossAmount(stage.cost) !== 0 && stage.transport.type !== 'ownCar' && !stage.cost.date) {
      this.invalidate(`stages.${index}.cost.date`, 'required')
    }
  }
  for (const conflict of conflicts) {
    if (conflict.path && (conflict.code === 'missingDistanceRate' || this.state >= TravelState.IN_PROJECT_REVIEW)) {
      this.invalidate(conflict.path, conflict.code)
    }
  }

  await this.calculateExchangeRates()
  if (this.state >= TravelState.REVIEW_COMPLETED) {
    invalidateMissingCostExchangeRates(
      this,
      this.expenses.map(({ cost }) => cost),
      'expenses'
    )
    invalidateMissingCostExchangeRates(
      this,
      this.stages.map(({ cost }) => cost),
      'stages'
    )
  }
  this.addUp = addUp(this) as AddUp<Types.ObjectId, Travel>[]
  await populateAll(this, populates)
})

schema.pre('save', async function () {
  clearFinanceNotificationOnStateChange(this)
  setLog(this)
  await addReferenceOnNewDocs(this, 'Travel')
  if (!this.historic && this.state < TravelState.REVIEW_COMPLETED) {
    this.bookings = []
  }
})

schema.post('save', async function () {
  if (this.historic || this.$locals.SKIP_POST_SAFE_HOOK) {
    return
  }
  if (this.state === TravelState.REVIEW_COMPLETED) {
    await addToProjectBalance(this)
    await offsetAdvance(this, 'Travel')
    await ReportUsage.addOrUpdate(this)
  } else if (this.state === TravelState.APPROVED) {
    await ApprovedTravel.addOrUpdate(this)
  }
})

schema.index({ historic: 1, state: 1, project: 1 })
schema.index({ owner: 1, startDate: -1 }, { partialFilterExpression: { historic: false } })
schema.index({ updatedAt: -1 }, { partialFilterExpression: { historic: false } })
schema.index(
  { name: 'text', 'comments.text': 'text', reason: 'text', 'destinationPlace.place': 'text', 'expenses.description': 'text' },
  { weights: { name: 10, reason: 6, 'destinationPlace.place': 4, 'expenses.description': 4, 'comments.text': 3 } }
)

export default model('Travel', schema)

export interface TravelDoc extends Methods, HydratedDocument<Travel<Types.ObjectId, mongo.Binary>> {}
