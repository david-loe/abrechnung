import {
  AddUp,
  AdvanceBase,
  Comment,
  ExpenseReport,
  ExpenseReportState,
  expenseReportStates,
  idDocumentToId
} from 'abrechnung-common/types.js'
import { addUp } from 'abrechnung-common/utils/scripts.js'
import { HydratedDocument, Model, model, mongo, Query, Schema, Types } from 'mongoose'
import { delegationContext } from '../delegationScope.js'
import { createOperationServices } from '../factory.js'
import {
  addHistoryEntry,
  addReferenceOnNewDocs,
  addToProjectBalance,
  clearFinanceNotificationOnStateChange,
  getCostPositionValidationIssues,
  invalidateMissingCostExchangeRates,
  offsetAdvance,
  populateAll,
  populateSelected,
  positionedCostObject,
  requestBaseSchema,
  setLog
} from './helper.js'
import ReportUsage from './reportUsage.js'

interface Methods {
  saveToHistory(): Promise<void>
  calculateExchangeRates(): Promise<void>
  addComment(): void
}

const expenseReportSchema = () =>
  new Schema<ExpenseReport<Types.ObjectId, mongo.Binary>, Model<ExpenseReport<Types.ObjectId, mongo.Binary>>, Methods>(
    Object.assign(requestBaseSchema(expenseReportStates, ExpenseReportState.IN_WORK, 'ExpenseReport', true, false), {
      category: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
      currency: { type: String, ref: 'Currency' },
      exchangeRateDate: {
        type: Date,
        validate: { validator: (value: Date | string | number) => Date.now() >= new Date(value).valueOf(), message: 'futureNotAllowed' }
      },
      exchangeRate: { type: Number, min: 0 },
      expenses: [
        {
          description: { type: String, required: true },
          cost: positionedCostObject({ required: true, receiptsRequired: false }),
          note: { type: String }
        }
      ]
    }),
    { timestamps: true }
  )

const schema = expenseReportSchema()

const populates = {
  category: [{ path: 'category' }],
  currency: [{ path: 'currency' }],
  expenses: [
    { path: 'expenses.cost.currency' },
    { path: 'expenses.cost.receipts', select: { name: 1, type: 1 } },
    { path: 'expenses.cost.positions.project', select: { identifier: 1, organisation: 1 } },
    { path: 'expenses.cost.positions.category' }
  ],
  addUp: [{ path: 'addUp.currency' }, { path: 'addUp.project', select: { identifier: 1, organisation: 1 } }],
  advances: [{ path: 'advances', select: { name: 1, balance: 1, budget: 1, state: 1, project: 1, offsetAgainst: 1 } }],
  bookings: [{ path: 'bookings.ledgerAccount' }, { path: 'bookings.project', select: { identifier: 1, organisation: 1 } }],
  project: [{ path: 'project' }],
  owner: [{ path: 'owner', select: { name: 1, email: 1, additionalDetails: 1 } }],
  editor: [{ path: 'editor', select: { name: 1, email: 1 } }],
  log: expenseReportStates.map((state) => ({ path: `log.${state}.by`, select: { name: 1, email: 1 } })),
  comments: [{ path: 'comments.author', select: { name: 1, email: 1 } }]
}

schema.pre(
  /^find((?!Update).)*$/,
  async function (this: Query<ExpenseReport<Types.ObjectId, mongo.Binary>, ExpenseReport<Types.ObjectId, mongo.Binary>>) {
    await populateSelected(this, populates)
  }
)

schema.pre('deleteOne', { document: true, query: false }, async function () {
  const receiptIds: (string | Types.ObjectId)[] = []
  for (const expense of this.expenses) {
    if (expense.cost) {
      for (const receipt of expense.cost.receipts) {
        receiptIds.push(receipt._id)
      }
    }
  }
  await Promise.all([
    model('ExpenseReport').deleteMany({ _id: { $in: this.history } }),
    model('DocumentFile').deleteMany({ _id: { $in: receiptIds }, owner: this.owner._id })
  ])
})

schema.methods.saveToHistory = async function () {
  await addHistoryEntry(this, 'ExpenseReport')
  this.$locals.SKIP_POST_SAFE_HOOK = true
  await this.save()
  this.$locals.SKIP_POST_SAFE_HOOK = false
}

schema.methods.calculateExchangeRates = async function () {
  const { currencyConverter } = createOperationServices()
  if (this.currency) {
    for (const expense of this.expenses) {
      expense.cost.exchangeRate = null
    }
    if (!this.exchangeRateDate) {
      this.exchangeRate = null
      return
    }
    const conversion = await currencyConverter.convert(
      this.exchangeRateDate,
      1,
      idDocumentToId(this.currency).toString(),
      this.project.baseCurrency
    )
    this.exchangeRate = conversion?.rate ?? null
    return
  }
  const promiseList = []
  for (const expense of this.expenses) {
    promiseList.push(currencyConverter.addCostExchangeRate(expense.cost, expense.cost.date as Date, this.project.baseCurrency))
  }
  await Promise.all(promiseList)
}

schema.methods.addComment = function () {
  if (this.comment) {
    this.comments.push({ text: this.comment, author: delegationContext.getStore()?.actor ?? this.editor, toState: this.state } as Comment<
      Types.ObjectId,
      ExpenseReportState
    >)
    this.comment = undefined
  }
}

schema.pre('validate', async function () {
  const validatePositions = this.isNew || this.isModified('expenses') || this.isModified('project')
  this.addComment()
  if (!this.populated('project')) await this.populate('project')
  if (!this.project) {
    this.invalidate('project', 'invalidProject')
    return
  }
  if (validatePositions) {
    const issues = await getCostPositionValidationIssues(
      this.expenses.map(({ cost }) => cost),
      this.project.baseCurrency,
      'ExpenseReport',
      true,
      false
    )
    for (const issue of issues) {
      this.invalidate(`expenses.${issue.path.replace(/^(\d+)\./, '$1.cost.')}`, issue.message)
    }
  }
  if (!this.currency) {
    this.exchangeRateDate = undefined
    this.exchangeRate = undefined
  } else {
    const currency = idDocumentToId(this.currency).toString()
    if (currency === this.project.baseCurrency) this.invalidate('currency', 'baseCurrencyNotAllowed')
    for (const [index, expense] of this.expenses.entries()) {
      if (idDocumentToId(expense.cost.currency).toString() !== currency) {
        this.invalidate(`expenses.${index}.cost.currency`, 'reportCurrencyMismatch')
      }
    }
    const advanceIds = this.advances.map((advance) => idDocumentToId(advance))
    if (advanceIds.length > 0) {
      const advances = await model<AdvanceBase<Types.ObjectId>>('Advance')
        .find({ _id: { $in: advanceIds } })
        .select({ 'budget.currency': 1, 'balance.currency': 1 })
        .lean()
      if (
        advances.length !== advanceIds.length ||
        advances.some((advance) => idDocumentToId(advance.budget.currency).toString() !== currency)
      ) {
        this.invalidate('advances', 'reportCurrencyMismatch')
      }
    }
  }

  await this.calculateExchangeRates()
  if (!this.historic && this.state >= ExpenseReportState.REVIEW_COMPLETED && this.currency) {
    if (!this.exchangeRateDate) {
      this.invalidate('exchangeRateDate', 'required')
    } else if (typeof this.exchangeRate !== 'number') {
      this.invalidate('exchangeRateDate', 'exchangeRateUnavailable')
    }
  } else if (!this.historic && this.state >= ExpenseReportState.REVIEW_COMPLETED) {
    invalidateMissingCostExchangeRates(
      this,
      this.expenses.map(({ cost }) => cost),
      'expenses'
    )
  }
})

schema.pre('save', async function () {
  await populateAll(this, populates)

  this.addUp = addUp(this) as AddUp<Types.ObjectId, ExpenseReport<Types.ObjectId, mongo.Binary>>[]
  await populateAll(this, populates)
  clearFinanceNotificationOnStateChange(this)
  setLog(this)
  await addReferenceOnNewDocs(this, 'ExpenseReport')
  if (!this.historic && this.state < ExpenseReportState.REVIEW_COMPLETED) {
    this.bookings = []
  }
})

schema.post('save', async function () {
  if (this.historic || this.$locals.SKIP_POST_SAFE_HOOK) {
    return
  }
  if (this.state === ExpenseReportState.REVIEW_COMPLETED) {
    await addToProjectBalance(this)
    await offsetAdvance(this, 'ExpenseReport')
    await ReportUsage.addOrUpdate(this)
  }
})

schema.index({ historic: 1, state: 1, project: 1 })
schema.index({ owner: 1, createdAt: -1 }, { partialFilterExpression: { historic: false } })
schema.index({ updatedAt: -1 }, { partialFilterExpression: { historic: false } })
schema.index(
  { name: 'text', reason: 'text', 'comments.text': 'text', 'expenses.description': 'text' },
  { weights: { name: 10, 'expenses.description': 6, 'comments.text': 3 } }
)

export default model('ExpenseReport', schema)

export interface ExpenseReportDoc extends Methods, HydratedDocument<ExpenseReport<Types.ObjectId, mongo.Binary>> {}
