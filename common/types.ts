import type { mongo, Types } from 'mongoose'
import { DocumentFileType, documentFileTypes, ImageType, imageTypes } from './utils/file.js'

export type { DocumentFileType, ImageType }
export { documentFileTypes, imageTypes }

/**
 * @pattern ^[0-9a-fA-F]{24}$
 */
export type _id = string | Types.ObjectId
export type binary = mongo.Binary | Blob

/** A browser-safe authentication snapshot used to bind offline data to one session context. */
export interface AuthContext {
  userId: string
  cacheScope: string
  expiresAt: string
  permissions: Partial<Record<Access, boolean>>
}

export type IdDocument<idType = _id> = idType | { _id: idType }

type IdOf<T> = T extends { _id: infer I } ? I : T

export function idDocumentToId<T>(doc: T): IdOf<T> {
  return doc && typeof doc === 'object' && '_id' in doc ? (doc as { _id: IdOf<T> })._id : (doc as IdOf<T>)
}

/**
 * @pattern ^#([a-fA-F0-9]{6}|[a-fA-F0-9]{3})$
 */
export type HexColor = string

export const webhookMethods = ['POST', 'PUT', 'PATCH'] as const
export type WebhookMethod = (typeof webhookMethods)[number]

export type Webhook<idType extends _id = _id> = {
  name: string
  executionOrder: number
  reportType: ReportType[]
  onState: (AnyState | 35 | 45)[]
  script?: string | null
  isActive: boolean
  request: {
    url: string
    headers: { [key: string]: string }
    method: WebhookMethod
    convertBodyToFormData: boolean
    pdfFormFieldName?: string | null
    body?: unknown
  }
  _id: idType
}

export interface Settings<idType extends _id = _id> {
  userCanSeeAllProjects: boolean
  onlyShowProjectNamesOnAssigned: boolean
  autoSelectAvailableAdvances: boolean
  preventOwnersFromDeletingReportsAfterReviewCompleted: boolean
  defaultAccess: { [key in Access]: boolean }
  disableReportType: { [key in ReportType]: boolean }
  uploadTokenExpireAfterSeconds: number
  exchangeRateProvider: ExchangeRateProviderName
  isReadOnly: boolean
  version: string
  /**
   * @Hidden
   */
  migrateFrom?: string | null
  _id: idType
}

export interface ValidityPeriod {
  validFrom: Date | string
  validUntil: Date | string | null
}

export type DistanceRefunds = ValidityPeriod & Record<DistanceRefundType, number>

export interface TravelSettings {
  baseCountry: BaseCountry
  maxTravelDayCount: number
  allowSpouseRefund: boolean
  allowTravelApplicationForThePast: boolean
  toleranceStageDatesToApprovedTravelDates: number
  distanceRefunds: DistanceRefunds[]
  vehicleRegistrationWhenUsingOwnCar: 'required' | 'optional' | 'none'
  defaultLastPlaceOfWork: DefaultLastPlaceOfWorkSetting
  lumpSumCut: { [key in Meal]: number }
  factorCateringLumpSum: number
  factorCateringLumpSumExceptions: CountryCode[]
  factorOvernightLumpSum: number
  factorOvernightLumpSumExceptions: CountryCode[]
  fallbackLumpSumCountry: CountryCode
  secondNightOnAirplaneLumpSumCountry: CountryCode
  secondNightOnShipOrFerryLumpSumCountry: CountryCode
  minHoursOfTravel: number
  minProfessionalShare: number
}

export interface ldapauthSettings {
  url: string
  bindDN: string
  bindCredentials: string
  searchBase: string
  searchFilter: string
  tlsOptions: { rejectUnauthorized: boolean }
  mailAttribute: string
  uidAttribute: string
  familyNameAttribute: string
  givenNameAttribute: string
}

export const smtpAuthTypes = ['Login', 'OAuth2'] as const
export type SMTPAuthType = (typeof smtpAuthTypes)[number]

export interface smtpSettings {
  host: string
  port: number
  secure: boolean
  auth:
    | { authType: 'Login'; user: string; pass: string }
    | {
        authType: 'OAuth2'
        user?: string
        clientId?: string
        clientSecret?: string
        refreshToken?: string
        accessUrl?: string
        accessToken?: string
        privateKey?: string // | { key: string; passphrase: string }
        expires?: number
        timeout?: number
        serviceClient?: string
      }
  senderAddress: string
}

export interface microsoftSettings {
  clientId: string
  clientSecret: string
  tenant: string
}

export interface oidcSettings {
  server: string // Authorization server's Issuer Identifier URL
  clientId: string // Client identifier at the Authorization Server
  clientSecret: string // Client Secret
}

export interface ConnectionSettings<idType extends _id = _id> {
  PDFReportsViaEmail: { sendPDFReportsToOrganisationEmail: boolean; locale: Locale }
  auth: { microsoft?: microsoftSettings | null; ldapauth?: ldapauthSettings | null; oidc?: oidcSettings | null }
  smtp?: smtpSettings | null

  _id: idType
}

export type Schedule =
  | { type: 'everyXHour'; value: number }
  | { type: 'daily'; hour: number; minute: number }
  | { type: 'weekly'; weekdays: number[]; hour: number; minute: number }

export interface IntegrationScheduleSettings {
  enabled: boolean
  schedule: Schedule
}

export const workerJobStates = ['waiting', 'delayed', 'active', 'completed', 'failed'] as const
export type WorkerJobState = (typeof workerJobStates)[number]

export interface WorkerJobSummary {
  id: string
  name: string
  integrationKey: string
  operation: string
  state: WorkerJobState
  timestamp: number
  processedOn?: number
  finishedOn?: number
  attemptsMade: number
  attempts: number
}

export interface WorkerJobDetails extends WorkerJobSummary {
  payload: unknown
  result: unknown
  failedReason?: string
  stacktrace: string[]
}

export type WorkerJobCounts = Record<WorkerJobState, number>

export type WorkerJobsResponse = GETResponse<WorkerJobSummary[]> & { counts: WorkerJobCounts; jobNames: string[] }

export interface IntegrationSettings<idType extends _id = _id> {
  integrationKey: string
  schedules: { [scheduleKey: string]: IntegrationScheduleSettings }
  settings: Record<string, unknown>
  _id: idType
}

export interface RetentionIntegrationSettings<idType extends _id = _id> extends IntegrationSettings<idType> {
  integrationKey: 'retentionPolicy'
  schedules: { apply: IntegrationScheduleSettings }
  settings: { [key in RetentionType]: number }
}
export interface LumpSumIntegrationSettings<idType extends _id = _id> extends IntegrationSettings<idType> {
  integrationKey: 'lumpSums'
  schedules: { sync: IntegrationScheduleSettings }
  settings: Record<string, never>
}

export interface DisplaySettings<idType extends _id = _id> {
  auth: { magiclogin: boolean; microsoft: boolean; ldapauth: boolean; oidc: boolean; passkey: boolean }
  oidc: { label: string; icon: string }
  locale: { default: Locale; fallback: Locale; overwrite: { [key in Locale]: { [key: string]: string } } }
  nameDisplayFormat: NameDisplayFormat
  helpButton: {
    enabled: boolean
    examinersMail: boolean
    examinersMsTeams: boolean
    customOptions: { label: string; link: string; icon: string }[]
  }
  stateColors: { [key in AnyState]: BadgeStyle }
  accessIcons: { [key in Access]: string[] }
  reportTypeIcons: { [key in ReportType]: string[] }
  _id: idType
}

export interface PrinterSettings<idType extends _id = _id> extends PrintSettingsBase {
  fontName: FontName
  _id: idType
}

export interface PrintSettingsBase {
  fontSizes: { S: number; M: number; L: number }
  textColor: HexColor
  pagePadding: number
  borderColor: HexColor
  borderThickness: number
  cellPadding: { x: number; bottom: number }
  pageSize: { width: number; height: number }
  options: { [key in ReportType]: PrintOptions }
}

export interface PrintOptions {
  reviewDates: boolean
  metaInformation: boolean
  project: boolean
  comments: boolean
  notes: boolean
  bookingRemark: boolean
  additionalOwnerDetails: boolean
}

export interface BadgeStyle {
  color: HexColor
  text: TextColor
}

export interface Category<idType extends _id = _id> {
  name: string
  style: BadgeStyle
  ledgerAccount: LedgerAccount<idType>
  isDefault: boolean
  for: 'Travel' | 'ExpenseReport' | 'both'
  _id: idType
}

/**
 * @pattern ^[A-Z]{2}$
 */
export type CountryCode = string

export interface CountrySimple {
  _id: CountryCode
  name: { [key in Locale]: string }
  needsA1Certificate?: boolean | null
  alias?: { [key in Locale]?: string[] }
  flag?: string | null
  currency?: CurrencyCode | null
}

export type GermanLumpSum = { catering8: number; catering24: number; overnight: number }

export type LumpSumWithSpecials<Rate> = Rate & { specials?: (Rate & { city: string })[] }

export type DatedLumpSum<Rate> = LumpSumWithSpecials<Rate> & ValidityPeriod

export interface LumpSumTable<Rate> {
  rates: DatedLumpSum<Rate>[]
  lumpSumsFrom?: CountryCode | null
}

export interface Country extends CountrySimple {
  lumpSums: { DE: LumpSumTable<GermanLumpSum> }
}

export interface ExchangeRate {
  provider: ExchangeRateProviderName
  currency: string
  rate: number
  date: Date
}

/**
 * @pattern ^[A-Z]{3}$
 */
export type CurrencyCode = string

export interface Currency {
  name: { [key in Locale]: string }
  _id: CurrencyCode
  subunit?: string | null
  symbol?: string | null
  flag?: string | null
}

export interface Place {
  place: string
  country: CountrySimple
  special?: string
}

export interface DocumentFile<idType extends _id = _id, dataType extends binary = binary, T extends DocumentFileType = DocumentFileType> {
  data: dataType
  owner: idType
  type: T
  name: string
  _id: idType
}

export interface Token<idType extends _id = _id, dataType extends binary = binary> {
  _id: idType
  expireAt: Date | string
  files: DocumentFile<idType, dataType>[]
}

export interface Contact {
  email: string
  name: Name
}

export interface Name {
  givenName: string
  familyName: string
}

export interface UserSimple<idType extends _id = _id> extends Contact {
  _id: idType
}

export interface HealthInsurance<idType extends _id = _id> {
  name: string
  email: string
  _id: idType
}

export const baseCountries = ['DE'] as const
export const baseCurrencies = ['EUR'] as const
export type BaseCountry = (typeof baseCountries)[number]
export type BaseCurrency = (typeof baseCurrencies)[number]

export interface SettlementSettings {
  baseCurrency: BaseCurrency
}

export const defaultSettlementSettings = { baseCurrency: 'EUR' } as const satisfies SettlementSettings

export interface OrganisationSimple<idType extends _id = _id> {
  name: string
  _id: idType
}

export interface OrganisationWithVatSettings<idType extends _id = _id> extends OrganisationSimple<idType>, SettlementSettings {
  travelSettings: TravelSettings
  accountingSettings: { vatAccountingEnabled: boolean; vatRates: Pick<VatRate<idType>, 'rate'>[] }
}

export interface ProjectSimple<idType extends _id = _id> {
  identifier: string
  organisation: idType
  _id: idType
}

export interface ProjectSimpleWithName<idType extends _id = _id> extends ProjectSimple<idType>, SettlementSettings {
  name?: string
}

export interface Project<idType extends _id = _id> extends ProjectSimpleWithName<idType> {
  parentProject?: idType | null
  projectReviewer?: idType | null
  balance: BaseCurrencyMoneyNotNull
  budget?: BaseCurrencyMoney
}

export interface ProjectUsers<idType extends _id = _id> {
  assignees: idType[]
  supervisors: idType[]
}

export interface ProjectWithUsers<idType extends _id = _id> extends Project<idType>, ProjectUsers<idType> {}

export interface AccountingSettings<idType extends _id = _id> {
  employeeLiabilitiesAccount: LedgerAccount<idType>
  employeeClaimsAccount: LedgerAccount<idType>
  currencyExchangeDifferencesAccount: LedgerAccount<idType>
  employeeSpecificTemplate?: string | null
  accountMapping: { [key in TravelExpenseItem]: LedgerAccount<idType> }
  vatAccountingEnabled: boolean
  vatRates: VatRate<idType>[]
  payoutAccounts: OrganisationBankAccount<idType>[]
  includeBankBookings: boolean
}

export interface BankAccount {
  accountHolder: string
  iban: string
  bic?: string | null
}

export interface OrganisationBankAccount<idType extends _id = _id> extends BankAccount {
  _id: idType
  name: string
  ledgerAccount?: LedgerAccount<idType> | null
}

export interface VatRate<idType extends _id = _id> {
  rate: number
  inputTaxAccount?: LedgerAccount<idType> | null
}

export interface Organisation<idType extends _id = _id, dataType extends binary = binary>
  extends OrganisationSimple<idType>,
    SettlementSettings {
  travelSettings: TravelSettings
  subfolderPath: string
  accountingSettings: AccountingSettings<idType>
  reportEmail?: string | null
  a1CertificateEmail?: string | null
  bankDetails?: string | null
  companyNumber?: string | null
  logo?: DocumentFile<idType, dataType, ImageType> | null
  website?: string | null
}

export interface User<idType extends _id = _id, dataType extends binary = binary> extends UserSimple<idType> {
  employeeId?: string | null
  fk: { microsoft?: string | null; ldapauth?: string | null; magiclogin?: string | null; oidc?: string | null; httpBearer?: string | null }
  access: {
    [key in Access]: boolean
  }
  projects: UserProjects<idType>
  settings: {
    language: Locale
    hasUserSetLanguage: boolean
    lastCurrencies: Currency[]
    lastCountries: CountrySimple[]
    insurance?: HealthInsurance<idType> | null
    organisation?: OrganisationSimple<idType> | null
    bankAccount?: BankAccount | null
    showInstallBanner: boolean
  }
  loseAccessAt?: null | Date | string
  /** Last authenticated activity; regular requests update this at most every five minutes. */
  lastActiveAt?: Date | string
  additionalDetails?: string | null
  vehicleRegistration?: DocumentFile<idType, dataType>[] | null
  token?: Token<idType, dataType> | null
}

export interface DelegationSummary {
  _id: string
  grantor: UserWithName<string>
  delegate: UserWithName<string>
  accepted: boolean
}

export interface UserWithName<idType extends _id = _id> {
  _id: idType
  name: Name
}

export interface UserSimpleWithProject<idType extends _id = _id> extends UserSimple<idType> {
  projects: UserProjects<idType>
}

interface UserProjects<idType extends _id = _id> {
  assigned: Project<idType>[]
  supervised: idType[]
}

export const tokenAdminUser = {
  fk: { magiclogin: 'admin@to.ken' },
  email: 'admin@to.ken',
  name: { familyName: 'Token Access', givenName: 'Admin' },
  access: { user: true, admin: true, 'create/usersAndProjects': false },
  isActive: async () => true
}

export interface BaseCurrencyMoneyNotNull extends BaseCurrencyMoney {
  amount: number
}
export interface BaseCurrencyMoney {
  amount: number | null
}

export interface Money extends BaseCurrencyMoney {
  currency: Currency
  exchangeRate?: { date: Date | string; rate: number; amount: number } | null
}
export interface MoneyNotNull extends Money {
  amount: number
}

export interface MoneyPlus<idType extends _id = _id, dataType extends binary = binary> extends Money {
  receipts?: DocumentFile<idType, dataType>[] | null
  date?: Date | string | null
}

export interface CostPosition<idType extends _id = _id> {
  kind: 'manual' | 'ownCar'
  description?: string | null
  grossAmount: number
  vatRate: number
  vatAmountOverride?: number
  project: ProjectSimple<idType>
  category: Category<idType>
  _id?: idType
}

export interface Cost<idType extends _id = _id, dataType extends binary = binary> {
  positions: CostPosition<idType>[]
  currency: Currency
  exchangeRate?: { date: Date | string; rate: number } | null
  receipts: DocumentFile<idType, dataType>[]
  date?: Date | string | null
}

export interface Stage<idType extends _id = _id, dataType extends binary = binary> {
  departure: Date | string
  arrival: Date | string
  startLocation: Place
  endLocation: Place
  midnightCountries?: { date: Date | string; country: CountrySimple }[] | null
  transport: Transport
  cost: Cost<idType, dataType>
  purpose: Purpose
  note?: string | null
  _id: idType
}

export interface Expense<idType extends _id = _id, dataType extends binary = binary> {
  description: string
  cost: Cost<idType, dataType>
  note?: string | null
  _id: idType
}

export interface TravelExpense<idType extends _id = _id, dataType extends binary = binary> extends Expense<idType, dataType> {
  purpose: 'professional' | 'mixed'
}

export type TravelRecordType = 'stage' | 'expense'
export type TravelRecord<idType extends _id = _id, dataType extends binary = binary> =
  Stage<idType, dataType> | TravelExpense<idType, dataType>

export interface Comment<idType extends _id = _id, State extends AnyState = AnyState> {
  text: string
  author: UserSimple<idType>
  toState: State
  _id: idType
}

export type Transport =
  { type: (typeof transportTypesButOwnCar)[number] } | { type: 'ownCar'; distance: number; distanceRefundType: DistanceRefundType }

export interface TravelAllowance {
  country: CountrySimple
  special?: string
  refund: BaseCurrencyMoneyNotNull
}

export interface CateringPart extends TravelAllowance {
  /** Key of the rate in the selected country's allowance table. */
  rate: string
  fraction?: { numerator: number; denominator: number }
}

export interface TravelDay<idType extends _id = _id> {
  date: Date | string
  cateringRefund: {
    [key in Meal]: boolean
  }
  overnightRefund: boolean
  purpose: PurposeSimple
  lumpSums: { overnight: TravelAllowance; catering: CateringPart[] }
  _id?: idType
}

export type Log<idType extends _id = _id, S extends AnyState = AnyState> = {
  [key in S]?: { on: Date | string; by: UserSimple<idType> }
}
interface ReportOwner<idType extends _id = _id> extends UserSimple<idType> {
  additionalDetails?: string | null
}

export interface ReportSimple<idType extends _id = _id, S extends AnyState = AnyState> {
  name: string
  reference: number
  organisation: idType
  owner: ReportOwner<idType>
  editor: UserSimple<idType>
  project: Project<idType>
  comment?: string | null
  bookingRemark?: string | null
  comments: Comment<idType, S>[]
  state: S
  log: Log<idType, S>
  createdAt: Date | string
  updatedAt: Date | string
  _id: idType
}

export interface ProjectReviewSummary<idType extends _id = _id>
  extends Pick<ReportSimple<idType>, '_id' | 'name' | 'reference' | 'project' | 'owner'> {
  amount: number
  currency: string
  submittedOn?: Date | string
}

export interface Report<idType extends _id = _id, S extends AnyState = AnyState> extends ReportSimple<idType, S> {
  bookings: Booking<idType>[]
  history: idType[]
  historic: boolean
}

export interface AdvanceBase<idType extends _id = _id> {
  name: string
  budget: MoneyNotNull
  exchangeRateDate?: Date | string | null
  project: Project<idType>
  balance: MoneyNotNull
  reason: string
  state: AdvanceState
  receivedOn?: Date | string | null
  settledOn?: Date | string | null
  _id: idType
}

export interface AdvanceSimple<idType extends _id = _id> extends ReportSimple<idType, AdvanceState>, AdvanceBase<idType> {
  offsetAgainst: (MoneyNotNull & { type: ReportModelNameWithoutAdvance | 'offsetEntry'; reportId?: idType | null; subject: string })[]
}

export interface Advance<idType extends _id = _id> extends Report<idType, AdvanceState>, AdvanceSimple<idType> {}

interface TravelBase {
  reason: string
  destinationPlace: Omit<Place, 'special'>
  startDate: Date | string
  endDate: Date | string
  claimSpouseRefund?: boolean | null //travelSettings.allowSpouseRefund
  fellowTravelersNames?: string | null //travelSettings.allowSpouseRefund
}

export interface TravelSimple<idType extends _id = _id> extends TravelBase, ReportSimple<idType, TravelState> {
  progress: number
  addUp: AddUp<idType, Travel<_id, binary>>[]
  advances: AdvanceBase<idType>[]
  isCrossBorder?: boolean | null
  a1Certificate?: { exactAddress: string; destinationName: string } | null
}

export interface TravelStageImportSource<idType extends _id = _id> {
  _id: idType
  name: string
  reference: number
  destinationPlace: TravelSimple<idType>['destinationPlace']
  startDate: Date | string
  endDate: Date | string
}

export interface TravelStageImportRequest<idType extends _id = _id> {
  sourceTravelId: idType
  targetTravelId: idType
}

export interface Travel<idType extends _id = _id, dataType extends binary = binary>
  extends TravelSimple<idType>,
    Report<idType, TravelState> {
  lastPlaceOfWork?: Omit<Place, 'place'> | null
  professionalShare: number | null
  stages: Stage<idType, dataType>[]
  expenses: TravelExpense<idType, dataType>[]
  days: TravelDay<idType>[]
}

export interface ExpenseReportSimple<idType extends _id = _id> extends ReportSimple<idType, ExpenseReportState> {
  category?: Category<idType> | null
  addUp: AddUp<idType, ExpenseReport<_id, binary>>[]
  advances: AdvanceBase<idType>[]
  currency?: Currency | null
  exchangeRateDate?: Date | string | null
  exchangeRate?: number | null
}
export interface ExpenseReport<idType extends _id = _id, dataType extends binary = binary>
  extends ExpenseReportSimple<idType>,
    Report<idType, ExpenseReportState> {
  expenses: Expense<idType, dataType>[]
}

export interface HealthCareCostSimple<idType extends _id = _id> extends ReportSimple<idType, HealthCareCostState> {
  patientName: string
  insurance: HealthInsurance<idType>
  addUp: AddUp<idType, HealthCareCost<_id, binary>>[]
  advances: AdvanceBase<idType>[]
}
export interface HealthCareCost<idType extends _id = _id, dataType extends binary = binary>
  extends HealthCareCostSimple<idType>,
    Report<idType, HealthCareCostState> {
  expenses: Expense<idType, dataType>[]
}

export interface ApprovedTravel<idType extends _id = _id> extends TravelBase {
  traveler: string
  reportId?: idType
  organisationId: idType
  appliedForOn: Date | string
  approvedBy: string
  approvedOn: Date | string
}

export interface ReportUsage<idType extends _id = _id> {
  reportId: idType
  reference: number
  reportModelName: ReportModelName
  organisationId: idType
  projectId: idType
  createdAt: Date | string
  updatedAt: Date | string
}

export const State = {
  REJECTED: -10,
  APPLIED_FOR: 0,
  EDITABLE_BY_OWNER: 10,
  IN_PROJECT_REVIEW: 15,
  IN_REVIEW: 20,
  BOOKABLE: 30,
  BOOKED: 40
} as const

export enum TravelState {
  REJECTED = -10, //State.REJECTED
  APPLIED_FOR = 0, //State.APPLIED_FOR
  APPROVED = 10, //State.EDITABLE_BY_OWNER
  IN_PROJECT_REVIEW = 15,
  IN_REVIEW = 20, //State.IN_REVIEW
  REVIEW_COMPLETED = 30, //State.BOOKABLE
  BOOKED = 40 //State.BOOKED
}
export type TravelStateStrings = keyof typeof TravelState
export const travelStates = Object.values(TravelState).filter((v) => typeof v === 'number')

export enum AdvanceState {
  REJECTED = -10, //State.REJECTED
  APPLIED_FOR = 0, //State.APPLIED_FOR,
  APPROVED = 30, //State.BOOKABLE,
  BOOKED = 40 //State.BOOKED
}
export type AdvanceStateStrings = keyof typeof AdvanceState
export const advanceStates = Object.values(AdvanceState).filter((v) => typeof v === 'number')

export enum ExpenseReportState {
  IN_WORK = 10, //State.EDITABLE_BY_OWNER
  IN_PROJECT_REVIEW = 15,
  IN_REVIEW = 20, //State.IN_REVIEW
  REVIEW_COMPLETED = 30, //State.BOOKABLE
  BOOKED = 40 //State.BOOKED
}
export type ExpenseReportStateStrings = keyof typeof ExpenseReportState
export const expenseReportStates = Object.values(ExpenseReportState).filter((v) => typeof v === 'number')

export enum HealthCareCostState {
  IN_WORK = 10, //State.EDITABLE_BY_OWNER
  IN_PROJECT_REVIEW = 15,
  IN_REVIEW = 20, //State.IN_REVIEW
  REVIEW_COMPLETED = 30, //State.BOOKABLE
  BOOKED = 40 //State.BOOKED
}
export type HealthCareCostStateStrings = keyof typeof HealthCareCostState
export const healthCareCostStates = Object.values(HealthCareCostState).filter((v) => typeof v === 'number')

export type BookingSide = 'debit' | 'credit'

export interface Booking<idType extends _id = _id> {
  side: BookingSide
  ledgerAccount: LedgerAccount<idType>
  amount: number
  date: Date | string
  project: ProjectSimple<idType>
  remark?: string | null
  _id: idType
}

export interface BookingExportRow<idType extends _id = _id> extends Booking<idType> {
  report: { _id: idType; name: string; reference: number }
  reportType: ReportModelName
  employee: { _id: idType; name: User['name']; employeeId: User['employeeId'] }
}

export interface BookingExportAccount<idType extends _id = _id> {
  _id: idType
  name: string
  maskedIban: string
}

export interface BookingExportOrganisation<idType extends _id = _id> {
  _id: idType
  name: string
  amount: number
  accounts: BookingExportAccount<idType>[]
}

export interface BookingExportPreview<idType extends _id = _id> {
  organisations: BookingExportOrganisation<idType>[]
  errors: string[]
}

export interface BookingExportPackageRequest<idType extends _id = _id> {
  reports: IdDocument<idType>[]
  executionDate: string
  bankAccounts: { organisation: idType; account: idType }[]
}

export interface SepaExportFile {
  organisation: { name: string }
  account: { lastFour: string }
  xml: string
}

export interface BookingExportPackage<idType extends _id = _id> {
  bookings: BookingExportRow<idType>[]
  sepaFiles: SepaExportFile[]
}

export interface LedgerAccount<idType extends _id = _id> {
  identifier: string
  name: string
  _id: idType
}

export const locales = ['de', 'en', 'fr', 'ru', 'es', 'kk'] as const
export type Locale = (typeof locales)[number]

export const anyStates = new Set([...travelStates, ...expenseReportStates, ...healthCareCostStates, ...advanceStates])
export type AnyState = TravelState | HealthCareCostState | ExpenseReportState | AdvanceState
export type AnyStateEnum = typeof TravelState | typeof HealthCareCostState | typeof ExpenseReportState | typeof AdvanceState

const transportTypesButOwnCar = ['airplane', 'shipOrFerry', 'otherTransport'] as const
export const transportTypes = ['ownCar', ...transportTypesButOwnCar] as const
export type TransportType = (typeof transportTypes)[number]

export const distanceRefundTypes = ['car', 'motorcycle', 'halfCar'] as const
export type DistanceRefundType = (typeof distanceRefundTypes)[number]

export const reportModelNamesWithoutAdvance = ['Travel', 'ExpenseReport', 'HealthCareCost'] as const
export type ReportModelNameWithoutAdvance = (typeof reportModelNamesWithoutAdvance)[number]

export const reportModelNames = [...reportModelNamesWithoutAdvance, 'Advance'] as const
export type ReportModelName = (typeof reportModelNames)[number]

export const reportTypesWithoutAdvance = ['travel', 'expenseReport', 'healthCareCost'] as const
export type ReportTypeWithoutAdvance = (typeof reportTypesWithoutAdvance)[number]
export const reportTypes = [...reportTypesWithoutAdvance, 'advance'] as const
export type ReportType = (typeof reportTypes)[number]

export const nameDisplayFormats = ['givenNameFirst', 'familyNameFirst'] as const
export type NameDisplayFormat = (typeof nameDisplayFormats)[number]

export const defaultLastPlaceOfWorkSettings = ['destinationPlace', 'lastEndLocation'] as const
export type DefaultLastPlaceOfWorkSetting = (typeof defaultLastPlaceOfWorkSettings)[number]

export const travelExpenseItems = ['cateringLumpSum', 'overnightLumpSum', 'airplane', 'shipOrFerry', 'otherTransport', 'ownCar'] as const
export type TravelExpenseItem = (typeof travelExpenseItems)[number]

export function getReportTypeFromModelName(modelName: ReportModelName): ReportType {
  switch (modelName) {
    case 'Travel':
      return 'travel'
    case 'ExpenseReport':
      return 'expenseReport'
    case 'HealthCareCost':
      return 'healthCareCost'
    case 'Advance':
      return 'advance'
  }
}

const reportModelsByType = {
  travel: 'Travel',
  expenseReport: 'ExpenseReport',
  healthCareCost: 'HealthCareCost',
  advance: 'Advance'
} as const satisfies Record<ReportType, ReportModelName>

export function getReportModelNameFromType<T extends ReportType>(reportType: T) {
  return reportModelsByType[reportType]
}

export function getStateEnumFromModelName(modelName: ReportModelName): AnyStateEnum {
  switch (modelName) {
    case 'Travel':
      return TravelState
    case 'ExpenseReport':
      return ExpenseReportState
    case 'HealthCareCost':
      return HealthCareCostState
    case 'Advance':
      return AdvanceState
  }
}
export function getModelNameFromReport(report: Travel | ExpenseReport | HealthCareCost | Advance): ReportModelName
// biome-ignore lint/suspicious/noExplicitAny: generic type is needed for type guard
export function getModelNameFromReport(report: any): ReportModelName {
  if (reportIsTravel(report)) {
    return 'Travel'
  } else if (reportIsHealthCareCost(report)) {
    return 'HealthCareCost'
  } else if (reportIsAdvance(report)) {
    return 'Advance'
  } else {
    return 'ExpenseReport'
  }
}

export const retention = [
  'deleteBookedAfterXDays',
  'deleteApprovedTravelAfterXDaysUnused',
  'deleteInWorkReportsAfterXDaysUnused',
  'mailXDaysBeforeDeletion'
] as const
export type RetentionType = (typeof retention)[number]

export const accesses = [
  'user',
  'inWork:expenseReport',
  'inWork:healthCareCost',
  'appliedFor:advance',
  'appliedFor:travel',
  'approved:travel',
  'approve/advance',
  'approve/travel',
  'examine/travel',
  'examine/expenseReport',
  'examine/healthCareCost',
  'book/advance',
  'book/travel',
  'book/expenseReport',
  'book/healthCareCost',
  'create/usersAndProjects',
  'admin'
] as const
export type Access = (typeof accesses)[number]

export const actionAccesses = [
  'approve/advance',
  'approve/travel',
  'examine/travel',
  'examine/expenseReport',
  'examine/healthCareCost',
  'book/advance',
  'book/travel',
  'book/expenseReport',
  'book/healthCareCost'
] as const satisfies readonly Access[]
export type ActionAccess = (typeof actionAccesses)[number]
export type ActionCounts = Record<ActionAccess | 'projectReview', number>

export const meals = ['breakfast', 'lunch', 'dinner'] as const
export type Meal = (typeof meals)[number]

export const fontNames = ['NotoSans', 'Inter'] as const
export type FontName = (typeof fontNames)[number]

export const exchangeRateProviderNames = ['InforEuro', 'Frankfurter'] as const
export type ExchangeRateProviderName = (typeof exchangeRateProviderNames)[number]

export type PageOrientation = 'portrait' | 'landscape'

export const textColors = ['black', 'white'] as const
export type TextColor = (typeof textColors)[number]

export type PurposeSimple = 'professional' | 'private'

export type Purpose = PurposeSimple | 'mixed'

export interface Meta {
  count: number
  page: number
  limit: number
  countPages: number
}

export interface GETResponse<T> {
  data: T
  meta: Meta
}

export interface SETResponse<T> {
  message: string
  result: T
}

export const userReplaceCollections = ['travels', 'expensereports', 'healthcarecosts', 'advances'] as const
export type UserReplaceReferencesResult = {
  [key in (typeof userReplaceCollections)[number] | 'documentfiles']?: { matchedCount: number; modifiedCount: number }
}

export function reportIsTravel(
  report: Travel<_id, binary> | ExpenseReport<_id, binary> | HealthCareCost<_id, binary> | Advance<_id>
): report is Travel<_id, binary>
export function reportIsTravel(
  report: TravelSimple<_id> | ExpenseReportSimple<_id> | HealthCareCostSimple<_id> | Advance<_id>
): report is TravelSimple<_id>
export function reportIsTravel(report: AddUpTravel | AddUpReport): report is AddUpTravel
// biome-ignore lint/suspicious/noExplicitAny: generic type is needed for type guard
export function reportIsTravel(report: any): report is { startDate: Date | string } {
  return typeof report.startDate === 'string' || report.startDate instanceof Date
}

export function reportIsHealthCareCost(
  report: Travel<_id, binary> | ExpenseReport<_id, binary> | HealthCareCost<_id, binary> | Advance<_id>
): report is HealthCareCost<_id, binary>
export function reportIsHealthCareCost(
  report: TravelSimple<_id> | ExpenseReportSimple<_id> | HealthCareCostSimple<_id> | Advance<_id>
): report is HealthCareCostSimple<_id>
// biome-ignore lint/suspicious/noExplicitAny: generic type is needed for type guard
export function reportIsHealthCareCost(report: any): report is { patientName: string } {
  return typeof report.patientName === 'string'
}

export function reportIsAdvance(
  report: Travel<_id, binary> | ExpenseReport<_id, binary> | HealthCareCost<_id, binary> | Advance<_id>
): report is Advance<_id>
export function reportIsAdvance(
  report: TravelSimple<_id> | ExpenseReportSimple<_id> | HealthCareCostSimple<_id> | Advance<_id>
): report is Advance<_id>
// biome-ignore lint/suspicious/noExplicitAny: generic type is needed for type guard
export function reportIsAdvance(report: any): report is { startDate: Exclude<unknown, Date | string>; reason: string } {
  return !reportIsTravel(report) && typeof report.reason === 'string'
}

export function reportIsExpenseReport(
  report: Travel<_id, binary> | ExpenseReport<_id, binary> | HealthCareCost<_id, binary> | Advance<_id>
): report is ExpenseReport<_id, binary>
export function reportIsExpenseReport(
  report: TravelSimple<_id> | ExpenseReportSimple<_id> | HealthCareCostSimple<_id> | Advance<_id>
): report is ExpenseReportSimple<_id>
// biome-ignore lint/suspicious/noExplicitAny: generic type is needed for type guard
export function reportIsExpenseReport(report: any): report is any {
  return !reportIsTravel(report) && !reportIsAdvance(report) && !reportIsHealthCareCost(report)
}

type AddUpBase<idType extends _id = _id> = {
  project: ProjectSimple<idType>
  currency: Currency
  balance: BaseCurrencyMoneyNotNull
  total: BaseCurrencyMoneyNotNull
  advance: BaseCurrencyMoneyNotNull
  expenses: BaseCurrencyMoneyNotNull
  advanceOverflow: boolean
  negativeTotal: boolean
}

export interface AddUpTravel {
  expenses: Travel['expenses']
  stages: Travel['stages']
  days: Travel['days']
  professionalShare: Travel['professionalShare']
  project: (ExpenseReport | HealthCareCost)['project']
  advances: Travel['advances']
  startDate: Travel['startDate']
}
export interface AddUpReport {
  expenses: (ExpenseReport | HealthCareCost)['expenses']
  advances: (ExpenseReport | HealthCareCost)['advances']
  project: (ExpenseReport | HealthCareCost)['project']
  currency?: ExpenseReport['currency']
  exchangeRate?: ExpenseReport['exchangeRate']
}

export type AddUp<idType extends _id = _id, T extends AddUpTravel | AddUpReport = AddUpTravel | AddUpReport> = T extends AddUpTravel
  ? AddUpBase<idType> & { lumpSums: BaseCurrencyMoneyNotNull }
  : AddUpBase<idType>

export type FlatAddUp<idType extends _id = _id, T extends AddUpTravel | AddUpReport = AddUpTravel | AddUpReport> =
  AddUp<idType, T> | (Omit<AddUp<idType, T>, 'project'> & { project: idType })

export const emailRegex =
  /([-!#-'*+/-9=?A-Z^-~]+(\.[-!#-'*+/-9=?A-Z^-~]+)*|"(!#-[^-~ \t]|(\\[\t -~]))+")@[0-9A-Za-z]([0-9A-Za-z-]{0,61}[0-9A-Za-z])?(\.[0-9A-Za-z]([0-9A-Za-z-]{0,61}[0-9A-Za-z])?)+/

export const objectIdRegex = /^[0-9a-fA-F]{24}$/

export const hexColorRegex = /^#([a-fA-F0-9]{6}|[a-fA-F0-9]{3})$/

export const refStringRegex = /^[TEHA](-[0123456789ABCDEFGHJKMNPQRSTVWXYZ]{3})+$/
export const refStringRegexLax = /^[TEHA](-[0123456789ABCDEFGHJKMNPQRSTVWXYZILO]{3})+$/i

export const euro: Currency = {
  _id: 'EUR',
  name: { de: 'Euro', en: 'euro', fr: 'euro', es: 'euro', ru: 'евро', kk: 'Еуро' },
  subunit: 'Cent',
  symbol: '€',
  flag: '🇪🇺'
}
export const baseCurrencyByCode: Record<BaseCurrency, Currency> = { EUR: euro }

export const defaultLocale: Locale = 'de'
