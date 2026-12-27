import { TextAlignment } from 'pdf-lib'
import { lumpSumRows, rateForDate } from '../travel/lumpSums.js'
import { travelRules } from '../travel/rules.js'
import {
  _id,
  Advance,
  AdvanceState,
  Comment,
  Cost,
  CountrySimple,
  DisplaySettings,
  ExpenseReport,
  getModelNameFromReport,
  getReportTypeFromModelName,
  HealthCareCost,
  idDocumentToId,
  Locale,
  Meal,
  Money,
  Place,
  PrinterSettings,
  PrintOptions,
  Purpose,
  PurposeSimple,
  ReportModelNameWithoutAdvance,
  reportIsAdvance,
  reportIsExpenseReport,
  reportIsHealthCareCost,
  reportIsTravel,
  Stage,
  State,
  Transport,
  Travel,
  TravelDay,
  TravelExpense,
  TravelSettings,
  TravelState,
  UserSimple
} from '../types.js'
import Formatter from '../utils/formatter.js'
import { getAddUpTableData, getTotalBalance, getTotalBaseCurrencyBalance, isValidDate, refNumberToString } from '../utils/scripts.js'
import { Column, EMPTY_CELL, Options, PDFDrawer, Printer, ReceiptMap, TableOptions } from './printer.js'

function getReceiptMap<idType extends _id>(costList: { cost: Cost<idType> }[], startNumber = 1) {
  let number = startNumber
  const map: ReceiptMap<idType> = {}
  for (const cost of costList) {
    if (cost.cost?.receipts) {
      for (const receipt of cost.cost.receipts) {
        map[receipt._id.toString()] = Object.assign({ number: number++, date: cost.cost.date as Date }, receipt)
      }
    }
  }
  return { map, number }
}

const datesTableWidth = 175

export class ReportPrinter<idType extends _id> extends Printer<idType> {
  reportTypeIcons: DisplaySettings['reportTypeIcons']

  constructor(
    settings: PrinterSettings,
    private readonly getTravelSettings: (organisation: idType) => Promise<TravelSettings>,
    formatter: Formatter,
    translateFunc: (textIdentifier: string, language: Locale, interpolation?: Record<string, string>) => string,
    getDocumentFileBufferById: PDFDrawer<idType>['getDocumentFileBufferById'],
    getOrganisationLogoIdById: PDFDrawer<idType>['getOrganisationLogoIdById'],
    reportTypeIcons: DisplaySettings['reportTypeIcons'],
    private readonly getVatOrganisationIds: (ids: string[]) => Promise<Set<string>>
  ) {
    super(settings, formatter, translateFunc, getDocumentFileBufferById, getOrganisationLogoIdById)
    this.reportTypeIcons = reportTypeIcons
  }

  async print(
    report: Travel<idType> | ExpenseReport<idType> | HealthCareCost<idType> | Advance<idType>,
    language: Locale,
    options?: Partial<PrintOptions>
  ) {
    const print = await ReportPrint.create(
      report,
      this.settings,
      this.getDocumentFileBufferById,
      this.getOrganisationLogoIdById,
      reportIsTravel(report) ? await this.getTravelSettings(report.organisation) : undefined,
      this.formatter,
      this.translateFunc,
      language,
      this.reportTypeIcons
    )
    const organisations = new Set<string>()
    if (reportIsExpenseReport(report)) {
      for (const { cost } of report.expenses) {
        for (const position of cost.positions) organisations.add(position.project.organisation.toString())
      }
    }
    const vatOrganisations = organisations.size ? await this.getVatOrganisationIds([...organisations]) : new Set<string>()
    return await print.run(vatOrganisations, options)
  }
}

class ReportPrint<idType extends _id> {
  drawer: PDFDrawer<idType>
  report: Travel<idType> | ExpenseReport<idType> | HealthCareCost<idType> | Advance<idType>
  travelSettings: TravelSettings | undefined
  translateFunc: (textIdentifier: string, language: Locale, interpolation?: Record<string, string>) => string
  reportTypeIcons: DisplaySettings['reportTypeIcons']

  constructor(
    report: Travel<idType> | ExpenseReport<idType> | HealthCareCost<idType> | Advance<idType>,
    drawer: PDFDrawer<idType>,
    travelSettings: TravelSettings | undefined,
    translateFunc: (textIdentifier: string, language: Locale, interpolation?: Record<string, string>) => string,
    reportTypeIcons: DisplaySettings['reportTypeIcons']
  ) {
    this.report = report
    this.drawer = drawer
    this.travelSettings = travelSettings
    this.translateFunc = translateFunc
    this.reportTypeIcons = reportTypeIcons
  }

  static async create<idType extends _id>(
    report: Travel<idType> | ExpenseReport<idType> | HealthCareCost<idType> | Advance<idType>,
    settings: PrinterSettings,
    getDocumentFileBufferById: PDFDrawer<idType>['getDocumentFileBufferById'],
    getOrganisationLogoIdById: PDFDrawer<idType>['getOrganisationLogoIdById'],
    travelSettings: TravelSettings | undefined,
    formatter: Formatter,
    translateFunc: (textIdentifier: string, language: Locale, interpolation?: Record<string, string>) => string,
    language: Locale,
    reportTypeIcons: DisplaySettings['reportTypeIcons']
  ) {
    const drawer = await PDFDrawer.create(settings, getDocumentFileBufferById, getOrganisationLogoIdById, formatter, language, 'landscape')
    return new ReportPrint<idType>(report, drawer, travelSettings, translateFunc, reportTypeIcons)
  }

  async run(vatOrganisations: Set<string>, options?: Partial<PrintOptions>) {
    const modelName = getModelNameFromReport(this.report)

    const reportType = getReportTypeFromModelName(modelName)
    const opts = { ...this.drawer.settings.options[reportType], ...options }
    const pageTop = this.drawer.currentPage.getSize().height

    const headerX = this.drawer.settings.pagePadding / 3
    let y = this.drawer.drawLogo(this.t('headlines.title'), {
      fontSize: this.drawer.settings.fontSizes.M,
      xStart: headerX,
      yStart: pageTop - headerX
    })

    if (this.report.reference > 0) {
      await this.drawer.drawMultilineText(refNumberToString(this.report.reference, modelName), {
        alignment: TextAlignment.Center,
        xStart: 0,
        yStart: pageTop - 2,
        width: this.drawer.currentPage.getSize().width,
        fontSize: this.drawer.settings.fontSizes.S
      })
    }

    await this.drawer.drawOrganisationLogo(this.report.organisation, {
      xStart: this.drawer.currentPage.getSize().width - 166,
      yStart: pageTop - 16,
      maxHeight: 50,
      maxWidth: 150
    })
    y = this.drawer.drawIconLabel(this.reportTypeIcons[reportType], this.t(`labels.${reportType}`), {
      xStart: headerX,
      yStart: y - this.drawer.settings.fontSizes.S / 3,
      fontSize: this.drawer.settings.fontSizes.L
    })

    y =
      this.drawNameAndProject(
        { xStart: this.drawer.settings.pagePadding, yStart: y - 16, fontSize: this.drawer.settings.fontSizes.M },
        opts.project
      ) - 6
    if (opts.metaInformation) {
      y = await this.drawMetaInformation(
        {
          xStart: this.drawer.settings.pagePadding,
          yStart: y,
          fontSize: this.drawer.settings.fontSizes.M,
          width: this.drawer.currentPage.getSize().width - 2 * this.drawer.settings.pagePadding
        },
        opts.additionalOwnerDetails
      )
    }

    const receiptMap = {}
    if (!reportIsAdvance(this.report)) {
      const optionalMapTravel = reportIsTravel(this.report)
        ? getReceiptMap(
            this.report.stages.filter(
              (s) => this.travelSettings?.vehicleRegistrationWhenUsingOwnCar !== 'none' || s.transport.type !== 'ownCar'
            )
          )
        : { map: {}, number: 1 }

      Object.assign(receiptMap, optionalMapTravel.map, getReceiptMap(this.report.expenses, optionalMapTravel.number).map)
    }
    let yDates = y
    y = await this.drawSummary({ xStart: this.drawer.settings.pagePadding, yStart: y - 10, fontSize: this.drawer.settings.fontSizes.M })

    if (opts.reviewDates) {
      yDates = await this.drawDates({
        xStart: this.drawer.currentPage.getSize().width - this.drawer.settings.pagePadding - datesTableWidth,
        yStart: yDates,
        fontSize: this.drawer.settings.fontSizes.S
      })
    }

    y = Math.min(y, yDates)

    y = await this.drawStages(
      receiptMap,
      { xStart: this.drawer.settings.pagePadding, yStart: y - 16, fontSize: this.drawer.settings.fontSizes.S },
      opts.notes
    )
    y = await this.drawExpenses(
      receiptMap,
      vatOrganisations,
      { xStart: this.drawer.settings.pagePadding, yStart: y - 16, fontSize: this.drawer.settings.fontSizes.S },
      opts.notes
    )
    y = await this.drawDays({ xStart: this.drawer.settings.pagePadding, yStart: y - 16, fontSize: this.drawer.settings.fontSizes.S })
    y = await this.drawReports({ xStart: this.drawer.settings.pagePadding, yStart: y - 16, fontSize: this.drawer.settings.fontSizes.S })

    y = await this.drawComments(opts.comments, opts.bookingRemark, {
      xStart: this.drawer.settings.pagePadding,
      yStart: y - 16,
      fontSize: this.drawer.settings.fontSizes.S
    })

    await this.drawer.attachReceipts(receiptMap)

    return await this.drawer.finish()
  }

  drawNameAndProject(options: Options, drawProject = true) {
    const y = this.drawer.drawMultilineText(this.report.name, { ...options, fontSize: options.fontSize * 1.5 })
    const projectText = `${this.t('labels.project')}: ${this.report.project.identifier}${this.report.project.name ? ` - ${this.report.project.name}` : ''}`
    const category = reportIsExpenseReport(this.report) ? this.report.category : undefined
    if (!category) {
      return drawProject ? this.drawer.drawMultilineText(projectText, { ...options, yStart: y }) : y
    }

    const rowTop = y - 4
    let projectBottom = rowTop
    let categoryX = options.xStart
    if (drawProject) {
      const width = this.drawer.currentPage.getWidth() - this.drawer.settings.pagePadding - options.xStart
      const projectWidth = Math.min(this.drawer.font.widthOfTextAtSize(projectText, options.fontSize), width * 0.6)
      projectBottom = this.drawer.drawMultilineText(projectText, { ...options, yStart: rowTop, width: projectWidth })
      categoryX += projectWidth + 16
    }

    const label = `${this.t('labels.category')}: `
    const labelBottom = this.drawer.drawText(label, { ...options, xStart: categoryX, yStart: rowTop })
    const badgeBottom = this.drawer.drawBadge(category.name, category.style, {
      ...options,
      xStart: categoryX + this.drawer.font.widthOfTextAtSize(label, options.fontSize),
      yStart: rowTop
    })
    return Math.min(projectBottom, labelBottom, badgeBottom)
  }

  async drawMetaInformation(options: Options & { width: number }, drawAdditionalOwnerDetails = true) {
    let x = options.xStart
    let width = options.width * (3 / 8) // width left
    let ownerLine: string
    let metaInformation: string[] = []
    const placeLines: { text: string; place: { country: CountrySimple; place?: string } }[] = []
    if (reportIsTravel(this.report)) {
      const sc = this.report.stages.length
      ownerLine = `${this.t('labels.traveler')}: ${this.drawer.formatter.name(this.report.owner.name)}`
      metaInformation = [
        this.report.claimSpouseRefund ? `${this.t('labels.fellowTravelersNames')}: ${this.report.fellowTravelersNames}` : '',
        `${this.t('labels.reason')}: ${this.report.reason}`,
        `${this.t('labels.from')}: ${sc > 0 ? this.drawer.formatter.dateTime(this.report.stages[0].departure) : this.drawer.formatter.date(this.report.startDate)}    ${this.t('labels.to')}: ${sc > 0 ? this.drawer.formatter.dateTime(this.report.stages[sc - 1].arrival) : this.drawer.formatter.date(this.report.endDate)}`,
        this.report.professionalShare !== null && this.report.professionalShare !== 1
          ? `${this.t('labels.professionalShare')}: ${Math.round(this.report.professionalShare * 100)}%`
          : ''
      ].filter((line) => line !== '')
      placeLines.push({ text: `${this.t('labels.destinationPlace')}: `, place: this.report.destinationPlace })
      if (this.report.lastPlaceOfWork) {
        const lastPlace = { country: this.report.lastPlaceOfWork.country, place: this.report.lastPlaceOfWork.special }
        placeLines.push({ text: `${this.t('labels.lastPlaceOfWork')}: `, place: lastPlace })
      }
    } else if (reportIsAdvance(this.report)) {
      ownerLine = `${this.t('labels.advanceRecipient')}: ${this.drawer.formatter.name(this.report.owner.name)}`
      metaInformation = [
        `${this.t('labels.reason')}: ${this.report.reason}`,
        idDocumentToId(this.report.budget.currency) !== this.report.project.baseCurrency && this.report.exchangeRateDate
          ? `${this.t('labels.exchangeRateDate')}: ${this.drawer.formatter.date(this.report.exchangeRateDate)}${typeof this.report.budget.exchangeRate?.rate === 'number' ? ` - ${this.drawer.formatter.float(this.report.budget.exchangeRate.rate)}` : ''}`
          : ''
      ].filter((line) => line !== '')
    } else if (reportIsHealthCareCost(this.report)) {
      ownerLine = `${this.t('labels.applicant')}: ${this.drawer.formatter.name(this.report.owner.name)}`
      const ec = this.report.expenses.length
      metaInformation = [
        `${this.t('labels.patientName')}: ${this.report.patientName}`,
        `${this.t('labels.insurance')}: ${this.report.insurance.name}`,
        ec > 0
          ? `${this.t('labels.from')}: ${this.drawer.formatter.date(this.report.expenses[0].cost.date || '')}    ${this.t('labels.to')}: ${this.drawer.formatter.date(this.report.expenses[ec - 1].cost.date || '')}`
          : ''
      ].filter((line) => line !== '')
    } else {
      ownerLine = `${this.t('labels.expensePayer')}: ${this.drawer.formatter.name(this.report.owner.name)}`
      const ec = this.report.expenses.length
      metaInformation = [
        this.report.currency ? `${this.t('labels.currency')}: ${idDocumentToId(this.report.currency)}` : '',
        this.report.currency && this.report.exchangeRateDate
          ? `${this.t('labels.exchangeRateDate')}: ${this.drawer.formatter.date(this.report.exchangeRateDate)}`
          : '',
        this.report.currency && typeof this.report.exchangeRate === 'number'
          ? `${this.t('labels.exchangeRate')}: ${this.drawer.formatter.float(this.report.exchangeRate)}`
          : '',
        ec > 0
          ? `${this.t('labels.from')}: ${this.drawer.formatter.date(this.report.expenses[0].cost.date || '')}    ${this.t('labels.to')}: ${this.drawer.formatter.date(this.report.expenses[ec - 1].cost.date || '')}`
          : ''
      ].filter((line) => line !== '')
    }
    let yLeft = this.drawer.drawMultilineText(ownerLine, { xStart: x, yStart: options.yStart, fontSize: options.fontSize, width })
    if (drawAdditionalOwnerDetails && this.report.owner.additionalDetails) {
      yLeft = this.drawer.drawMultilineText(this.report.owner.additionalDetails, {
        xStart: x,
        yStart: yLeft,
        fontSize: options.fontSize,
        width
      })
    }
    for (const place of placeLines) {
      yLeft = await this.drawer.drawMultilineTextWithPlace(place.text, place.place, {
        xStart: x,
        yStart: yLeft,
        fontSize: options.fontSize,
        width
      })
    }
    x += width
    width = options.width - width // width right
    let yRight = options.yStart
    for (const line of metaInformation) {
      yRight = this.drawer.drawMultilineText(line, { xStart: x, yStart: yRight, fontSize: options.fontSize, width })
    }
    return Math.min(yLeft, yRight)
  }

  async drawSummary(options: Options) {
    const columns: Column[] = []
    columns.push({
      key: '0',
      width: 100,
      alignment: TextAlignment.Left,
      title: 'title',
      fn: (l: string) => this.t(l, { currency: this.report.project.baseCurrency })
    })
    const moneyColumn = (key: string, width = 75) => ({ key, width, alignment: TextAlignment.Right, title: 'title' })
    let summary = []
    if (reportIsAdvance(this.report)) {
      columns.push(moneyColumn('1', 150))
      summary.push({ '0': this.t('labels.advance'), '1': this.formatConvertedMoney(this.report.budget) })
      summary.push({ '0': this.t('labels.balance'), '1': this.formatConvertedMoney(this.report.balance) })
    } else {
      for (let i = 0; i < this.report.addUp.length; i++) {
        columns.push(moneyColumn((i + 1).toString(10)))
      }
      const tableData = getAddUpTableData(
        this.drawer.formatter,
        this.report.addUp,
        this.report.project.baseCurrency,
        reportIsTravel(this.report),
        reportIsExpenseReport(this.report) ? this.report.exchangeRate : undefined
      )
      summary = tableData.map((row) => Object.fromEntries(row.map((value, index) => [index.toString(10), value])))
    }
    const fontSize = options.fontSize + 2
    const headingBottom = this.drawer.drawText(this.t('labels.summary'), { ...options, fontSize })
    const tableOptions: TableOptions = options
    tableOptions.yStart = headingBottom - fontSize / 4
    tableOptions.firstRow = false
    let y = await this.drawer.drawTable(summary, columns, tableOptions)
    if (!reportIsAdvance(this.report) && this.report.addUp.length > 1) {
      options.yStart = y - 4
      y = this.drawer.drawMultilineText(
        `${this.t('labels.totalBalance')}: ${this.drawer.formatter.currency(
          reportIsExpenseReport(this.report) ? getTotalBaseCurrencyBalance(this.report) : getTotalBalance(this.report.addUp),
          this.report.project.baseCurrency
        )}`,
        options
      )
    }
    return y
  }

  async drawDates(options: Options) {
    const projectReview = !reportIsAdvance(this.report) ? this.report.log[State.IN_PROJECT_REVIEW] : undefined
    const labelWidth = projectReview ? 95 : 80
    const columns: Column[] = []
    columns.push({ key: 'reference', width: labelWidth, alignment: TextAlignment.Left, title: 'reference' })
    columns.push({
      key: 'value',
      width: datesTableWidth - labelWidth,
      alignment: TextAlignment.Left,
      title: 'value',
      fn: (d: Date | string) => {
        const validDate = isValidDate(d)
        return validDate ? this.drawer.formatter.date(validDate) : String(d)
      }
    })

    const summary = []
    if (reportIsAdvance(this.report)) {
      if (this.report.log[AdvanceState.APPLIED_FOR]) {
        summary.push({ reference: this.t('labels.appliedForOn'), value: this.report.log[AdvanceState.APPLIED_FOR].on })
      }
      summary.push({ reference: this.t('labels.approvedOn'), value: this.report.log[AdvanceState.APPROVED]?.on })
      summary.push({
        reference: this.t('labels.approvedBy'),
        value: `${this.drawer.formatter.name(this.report.log[AdvanceState.APPROVED]?.by.name)}`
      })
      if (this.report.receivedOn) {
        summary.push({ reference: this.t('labels.receivedOn'), value: this.report.receivedOn })
      }
    } else {
      if (reportIsTravel(this.report)) {
        if (this.report.log[TravelState.APPLIED_FOR]) {
          summary.push({ reference: this.t('labels.appliedForOn'), value: this.report.log[TravelState.APPLIED_FOR].on })
        }
        summary.push({ reference: this.t('labels.approvedOn'), value: this.report.log[TravelState.APPROVED]?.on })
        summary.push({
          reference: this.t('labels.approvedBy'),
          value: `${this.drawer.formatter.name(this.report.log[TravelState.APPROVED]?.by.name)}`
        })
      }
      summary.push({ reference: this.t('labels.submittedOn'), value: this.report.log[State.IN_REVIEW]?.on })
      if (projectReview) {
        summary.push({ reference: this.t('labels.projectReviewedOn'), value: projectReview.on })
        summary.push({ reference: this.t('labels.projectReviewedBy'), value: this.drawer.formatter.name(projectReview.by.name) })
      }
      summary.push({ reference: this.t('labels.examinedOn'), value: this.report.log[State.BOOKABLE]?.on })
      summary.push({
        reference: this.t('labels.examinedBy'),
        value: `${this.drawer.formatter.name(this.report.log[State.BOOKABLE]?.by.name)}`
      })
    }

    const tableOptions: TableOptions = options
    tableOptions.firstRow = false

    return await this.drawer.drawTable(summary, columns, tableOptions)
  }

  async drawComments(drawComments: boolean, drawBookingRemark: boolean, options: Options) {
    if ((this.report.comments.length === 0 || !drawComments) && (!this.report.bookingRemark || !drawBookingRemark)) {
      return options.yStart
    }
    const columns: Column[] = []
    columns.push({
      key: 'author',
      width: 120,
      alignment: TextAlignment.Left,
      title: 'author',
      fn: (a: Comment['author'] | string) => ((a as UserSimple).name ? this.drawer.formatter.name((a as UserSimple).name) : (a as string))
    })
    columns.push({ key: 'text', width: 300, alignment: TextAlignment.Left, title: 'value' })

    const fontSize = options.fontSize + 2
    const headingBottom = this.drawer.drawText(this.t('labels.comments'), { ...options, fontSize })
    options.yStart = headingBottom - fontSize / 4

    const tableOptions: TableOptions = options
    tableOptions.firstRow = false

    let rows: { author: Comment['author'] | string; text: string }[] = []
    if (drawComments) {
      rows = [...this.report.comments]
    }
    if (drawBookingRemark && this.report.bookingRemark) {
      rows.push({ author: this.t('labels.bookingRemark'), text: this.report.bookingRemark })
    }

    return await this.drawer.drawTable<{ author: Comment['author'] | string; text: string }>(rows, columns, tableOptions)
  }

  getReceiptNumberLinkSegments(cost: Cost, receiptMap: ReceiptMap<idType>) {
    return cost.receipts
      .filter((r) => receiptMap[(r._id as _id).toString()]) // if vehicle registration is 'none', receipts for ownCar stages are not included
      .map((r) => {
        // receipts always have an _id in backend
        const id = (r._id as _id).toString()
        return { text: receiptMap[id].number.toString(), targetId: id }
      })
  }

  private transportLabel({ transport, departure }: Stage, settings: TravelSettings) {
    if (transport.type !== 'ownCar') return this.t(`labels.${transport.type}`)
    const rates = rateForDate(settings.distanceRefunds, departure)
    const currency = travelRules[settings.baseCountry].currency
    const name = this.t(`distanceRefundTypes.${transport.distanceRefundType}`)
    return rates ? `${name} (${rates[transport.distanceRefundType]} ${currency.symbol ?? currency._id}/km)` : name
  }

  async drawStages(receiptMap: ReceiptMap<idType>, options: Options, drawNotes = true) {
    if (!reportIsTravel(this.report) || !this.travelSettings || this.report.stages.length === 0) {
      return options.yStart
    }
    const travel = this.report
    const settings = this.travelSettings
    const rows = travel.stages.flatMap((stage) =>
      (stage.cost.positions.length > 0 ? stage.cost.positions : [undefined]).map((position) => ({
        ...stage,
        transportLabel: this.transportLabel(stage, settings),
        positionDetails: position
          ? `${position.kind === 'ownCar' ? this.t('labels.ownCar') : position.description || ''} · ${position.category.name} · ${position.vatRate} %`
          : '',
        cost: position ? { ...stage.cost, positions: [position] } : stage.cost
      }))
    )
    const columns: Column[] = []
    columns.push({
      key: 'departure',
      width: 45,
      alignment: TextAlignment.Left,
      title: this.t('labels.departure'),
      fn: (d: Date) => this.drawer.formatter.simpleDateTime(d)
    })
    columns.push({
      key: 'arrival',
      width: 45,
      alignment: TextAlignment.Left,
      title: this.t('labels.arrival'),
      fn: (d: Date) => this.drawer.formatter.simpleDateTime(d)
    })
    columns.push({
      key: 'startLocation',
      width: 115,
      alignment: TextAlignment.Left,
      title: this.t('labels.startLocation'),
      fn: (p: Place) => `${p.place}, ${p.country.name[this.drawer.settings.language]}`,
      countryCodeForFlag: (p: Place) => p.country._id
    })
    columns.push({
      key: 'endLocation',
      width: 115,
      alignment: TextAlignment.Left,
      title: this.t('labels.endLocation'),
      fn: (p: Place) => `${p.place}, ${p.country.name[this.drawer.settings.language]}`,
      countryCodeForFlag: (p: Place) => p.country._id
    })
    columns.push({ key: 'transportLabel', width: 75, alignment: TextAlignment.Left, title: this.t('labels.transport') })
    columns.push({
      key: 'transport',
      width: 45,
      alignment: TextAlignment.Right,
      title: this.t('labels.distance'),
      fn: (t: Transport) => (t.type === 'ownCar' ? String(t.distance) : EMPTY_CELL)
    })
    columns.push({
      key: 'purpose',
      width: 55,
      alignment: TextAlignment.Left,
      title: this.t('labels.purpose'),
      fn: (p: Purpose) =>
        this.t(`labels.${p}`) + (p === 'mixed' && travel.professionalShare ? ` (${Math.round(travel.professionalShare * 100)}%)` : '')
    })
    columns.push({ key: 'positionDetails', width: 105, alignment: TextAlignment.Left, title: this.t('labels.position') })
    columns.push({
      key: 'cost',
      width: 75,
      alignment: TextAlignment.Right,
      title: this.t('labels.cost'),
      fn: (m: Cost) => this.drawer.formatter.detailedMoney(m, this.report.project.baseCurrency)
    })
    if (drawNotes) {
      columns.push({ key: 'note', width: 55, alignment: TextAlignment.Left, title: this.t('labels.note') })
    }
    columns.push({
      key: 'cost',
      width: 45,
      alignment: TextAlignment.Left,
      title: this.t('labels.receiptNumber'),
      fn: (m: Cost) =>
        this.getReceiptNumberLinkSegments(m, receiptMap)
          .map((segment) => segment.text)
          .join(', '),
      internalPdfLinkSegments: (m: Cost) => this.getReceiptNumberLinkSegments(m, receiptMap)
    })

    const fontSize = options.fontSize + 2
    const headingBottom = this.drawer.drawText(this.t('labels.stages'), { ...options, fontSize })
    options.yStart = headingBottom - fontSize / 4

    return await this.drawer.drawTable(rows, columns, options)
  }

  async drawExpenses(receiptMap: ReceiptMap<idType>, vatOrganisations: Set<string>, options: Options, drawNotes = true) {
    if (reportIsAdvance(this.report) || this.report.expenses.length === 0) {
      return options.yStart
    }
    const separateColumns = reportIsExpenseReport(this.report)
    const { formatter } = this.drawer
    const rows = this.report.expenses.flatMap((expense) => {
      const { cost, description } = expense
      const grouped = separateColumns && cost.positions.length > 1
      const date = formatter.date(cost.date || '')
      const receipts = this.getReceiptNumberLinkSegments(cost, receiptMap)
      const positions = cost.positions.map((position) => {
        const name = position.description ?? ''
        const showVat = separateColumns && vatOrganisations.has(position.project.organisation.toString())
        let label = description
        if (grouped) label = name
        else if (separateColumns && name) label = `${description} – ${name}`
        return {
          ...expense,
          description: label,
          grouped,
          positionDetails: separateColumns ? '' : `${name} · ${position.category.name} · ${position.vatRate} %`,
          category: position.category.name,
          vat: showVat ? `${formatter.float(position.vatRate)} %` : '',
          amount: formatter.detailedMoney({ ...cost, positions: [position] }, this.report.project.baseCurrency),
          date: grouped ? '' : date,
          note: grouped ? '' : expense.note,
          receipts: grouped ? [] : receipts
        }
      })
      if (!grouped) return positions
      const heading = { ...expense, grouped: false, category: '', vat: '', positionDetails: '', amount: '', date, receipts }
      return [heading, ...positions]
    })
    const positionIndent = this.drawer.font.widthOfTextAtSize('    ', options.fontSize)
    const columns: Column[] = []
    columns.push({
      key: 'description',
      indent: (row: (typeof rows)[number]) => (row.grouped ? positionIndent : 0),
      width: separateColumns ? 220 : 140,
      alignment: TextAlignment.Left,
      title: this.t('labels.description')
    })
    if (separateColumns) {
      columns.push({ key: 'category', width: 130, alignment: TextAlignment.Left, title: this.t('labels.category') })
      if (vatOrganisations.size) {
        columns.push({ key: 'vat', width: 55, alignment: TextAlignment.Right, title: this.t('labels.vatAmount') })
      }
    } else {
      columns.push({ key: 'positionDetails', width: 140, alignment: TextAlignment.Left, title: this.t('labels.position') })
    }
    if (reportIsTravel(this.report)) {
      const travel = this.report
      columns.push({
        key: 'purpose',
        width: 55,
        alignment: TextAlignment.Left,
        title: this.t('labels.purpose'),
        fn: (p: TravelExpense['purpose']) =>
          this.t(`labels.${p}`) + (p === 'mixed' && travel.professionalShare ? ` (${Math.round(travel.professionalShare * 100)}%)` : '')
      })
    }
    columns.push({ key: 'amount', width: 90, alignment: TextAlignment.Right, title: this.t('labels.cost') })
    columns.push({ key: 'date', width: 90, alignment: TextAlignment.Left, title: this.t('labels.invoiceDate') })
    if (drawNotes) {
      columns.push({ key: 'note', width: 130, alignment: TextAlignment.Left, title: this.t('labels.note') })
    }
    columns.push({
      key: 'receipts',
      width: separateColumns ? 60 : 45,
      alignment: TextAlignment.Left,
      title: this.t('labels.receiptNumber'),
      fn: (receipts: { text: string }[]) => receipts.map((segment) => segment.text).join(', '),
      internalPdfLinkSegments: (receipts) => receipts
    })

    if (separateColumns) {
      const availableWidth = this.drawer.currentPage.getWidth() - options.xStart - this.drawer.settings.pagePadding
      const tableWidth = columns.reduce((sum, column) => sum + column.width, 0)
      if (tableWidth > availableWidth) {
        for (const column of columns) column.width *= availableWidth / tableWidth
      }
    }

    const fontSize = options.fontSize + 2
    const headingBottom = this.drawer.drawText(this.t('labels.expenses'), { ...options, fontSize })
    options.yStart = headingBottom - fontSize / 4

    return await this.drawer.drawTable(rows, columns, options)
  }

  async drawDays(options: Options) {
    if (!reportIsTravel(this.report) || this.report.days.length === 0) {
      return options.yStart
    }
    const columns: Column[] = []
    columns.push({
      key: 'date',
      width: 70,
      alignment: TextAlignment.Left,
      title: this.t('labels.date'),
      fn: (d: Date) => this.drawer.formatter.date(d)
    })
    columns.push({
      key: 'country',
      width: 120,
      alignment: TextAlignment.Left,
      title: this.t('labels.country'),
      fn: (c: CountrySimple) => c.name[this.drawer.settings.language],
      countryCodeForFlag: (c: CountrySimple) => c._id
    })
    columns.push({ key: 'special', width: 80, alignment: TextAlignment.Left, title: this.t('labels.city'), fn: (s?: string) => s || '' })
    columns.push({
      key: 'purpose',
      width: 55,
      alignment: TextAlignment.Left,
      title: this.t('labels.purpose'),
      fn: (p: PurposeSimple) => this.t(`labels.${p}`)
    })
    columns.push({
      key: 'cateringRefund',
      width: 120,
      alignment: TextAlignment.Left,
      title: this.t('labels.cateringNoRefund'),
      fn: (c: TravelDay['cateringRefund']) => (Object.keys(c) as Meal[]).map((k) => (c[k] ? '' : this.t(`labels.${k}`))).join(' ')
    })
    columns.push({
      key: 'catering',
      width: 80,
      alignment: TextAlignment.Right,
      title: this.t('lumpSums.catering24/'),
      fn: (text: string) => text
    })
    columns.push({
      key: 'overnight',
      width: 80,
      alignment: TextAlignment.Right,
      title: this.t('lumpSums.overnight/'),
      fn: (refund: TravelDay['lumpSums']['overnight']['refund']) =>
        this.drawer.formatter.detailedMoney(refund, this.report.project.baseCurrency)
    })

    const fontSize = options.fontSize + 2
    const headingBottom = this.drawer.drawText(
      this.t('labels.lumpSums') + (this.report.claimSpouseRefund ? ` (${this.t('labels.claimSpouseRefund')})` : ''),
      { xStart: options.xStart, yStart: options.yStart, fontSize: fontSize }
    )
    options.yStart = headingBottom - fontSize / 4

    const rows = this.report.days.flatMap((day) =>
      lumpSumRows(day).map((row) => {
        const amount = this.drawer.formatter.detailedMoney(row.catering, this.report.project.baseCurrency)
        return { ...day, ...row, catering: row.fraction ? `${row.fraction} · ${amount}` : amount }
      })
    )
    return await this.drawer.drawTable(rows, columns, options)
  }

  async drawReports(options: Options) {
    if (!reportIsAdvance(this.report) || this.report.offsetAgainst.length === 0) {
      return options.yStart
    }
    const rows = this.report.offsetAgainst.map((offset) => ({ ...offset, formattedAmount: this.formatConvertedMoney(offset) }))
    const columns: Column[] = []
    columns.push({ key: 'subject', width: 280, alignment: TextAlignment.Left, title: this.t('labels.subject') })
    columns.push({
      key: 'type',
      width: 105,
      alignment: TextAlignment.Left,
      title: this.t('labels.type'),
      fn: (t: ReportModelNameWithoutAdvance | 'offsetEntry') =>
        t === 'offsetEntry' ? this.t('labels.offsetEntry') : this.t(`labels.${getReportTypeFromModelName(t)}`)
    })
    columns.push({
      key: 'formattedAmount',
      width: 100,
      alignment: TextAlignment.Right,
      title: this.t('labels.amount'),
      fn: (amount: string) => amount
    })

    const fontSize = options.fontSize + 2
    const headingBottom = this.drawer.drawText(this.t('labels.offsetAgainst'), { ...options, fontSize })
    options.yStart = headingBottom - fontSize / 4

    return await this.drawer.drawTable(rows, columns, options)
  }

  formatConvertedMoney(money: Money) {
    const parts = this.drawer.formatter.moneyDisplayParts(money, this.report.project.baseCurrency)
    return parts.secondary ? `${parts.primary} - ${parts.secondary}` : parts.primary
  }
  t(textIdentifier: string, interpolation: Record<string, string> = {}) {
    return this.translateFunc(textIdentifier, this.drawer.settings.language, interpolation)
  }
}
