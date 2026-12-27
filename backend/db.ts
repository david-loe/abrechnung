import countries from 'abrechnung-common/data/countries.json' with { type: 'json' }
import currencies from 'abrechnung-common/data/currencies.json' with { type: 'json' }
import displaySettings from 'abrechnung-common/data/displaySettings.js'
import printerSettings from 'abrechnung-common/print/printerSettings.js'
import travelSettings from 'abrechnung-common/travel/travelSettings.js'
import {
  _id,
  accesses,
  ConnectionSettings as IConnectionSettings,
  DisplaySettings as IDisplaySettings,
  PrinterSettings as IPrinterSettings,
  Settings as ISettings,
  TravelSettings as ITravelSettings,
  User as IUser,
  LumpSumIntegrationSettings,
  RetentionIntegrationSettings,
  TravelExpenseItem,
  tokenAdminUser,
  travelExpenseItems
} from 'abrechnung-common/types.js'
import { mergeDeep } from 'abrechnung-common/utils/scripts.js'
import MongoStore from 'connect-mongo'
import mongoose, { Connection, ConnectOptions, Model } from 'mongoose'
import { CACHE } from './data/cache.js'
import connectionSettingsDev from './data/connectionSettings.development.js'
import connectionSettingsProd from './data/connectionSettings.production.js'
import healthInsurances from './data/healthInsurances.json' with { type: 'json' }
import integrationSettings from './data/integrationSettings.js'
import settings from './data/settings.js'
import ENV from './env.js'
import { genAuthenticatedLink } from './helper.js'
import { syncLumpSums } from './integrations/lumpSums/sync.js'
import { logger } from './logger.js'
import { assertSupportedMigration, initializeSettlementSettings } from './migrations.js'
import Category from './models/category.js'
import Country from './models/country.js'
import Currency from './models/currency.js'
import HealthInsurance from './models/healthInsurance.js'
import LedgerAccount from './models/ledgerAccount.js'
import Organisation from './models/organisation.js'
import Project from './models/project.js'

let connectionPromise: Promise<Connection> | null = null

export function connectDB(init = true, options: Pick<ConnectOptions, 'autoIndex' | 'autoCreate'> = {}) {
  if (!connectionPromise) {
    mongoose.connection.on('connected', () => logger.debug('Connected to Database'))
    mongoose.connection.on('disconnected', () => logger.debug('Disconnected from Database'))
    connectionPromise = (async () => {
      const mongoDB = await mongoose.connect(ENV.MONGO_URL, options)
      if (init) {
        await initDB()
      }
      return mongoDB.connection
    })()
  }
  return connectionPromise
}

export async function disconnectDB() {
  await mongoose.disconnect()
}

let sessionStorePromise: Promise<MongoStore> | null = null

export function sessionStore() {
  if (!sessionStorePromise) {
    if (connectionPromise) {
      sessionStorePromise = (async () => {
        return MongoStore.create({ client: (await connectionPromise).getClient(), touchAfter: 300 })
      })()
    } else {
      throw Error('No connection to database started')
    }
  }
  return sessionStorePromise
}

export async function initializeDisplaySettings(collection = mongoose.connection.collection('displaysettings')) {
  await collection.updateMany({ 'stateColors.15': { $exists: false } }, { $set: { 'stateColors.15': displaySettings.stateColors[15] } })
  // Existing installations opt in; only newly created settings enable passkeys by default.
  await collection.updateMany({ 'auth.passkey': { $exists: false } }, { $set: { 'auth.passkey': false } })
  if ((await collection.countDocuments()) === 0) {
    await collection.insertOne(displaySettings satisfies Omit<IDisplaySettings, '_id'>)
  }
}

export async function initDB() {
  const DBsettings = (await mongoose.connection.collection('settings').findOne()) as ISettings | null
  if (DBsettings) {
    // Reject unsupported source versions before changing settings or inserting defaults.
    assertSupportedMigration(DBsettings.version, settings.version)
    if (DBsettings.migrateFrom) {
      assertSupportedMigration(DBsettings.migrateFrom, settings.version)
    }
    if (DBsettings.version !== settings.version && !DBsettings.migrateFrom) {
      DBsettings.migrateFrom = DBsettings.version
    }
    DBsettings.version = settings.version
    const mergedSettings = mergeDeep({}, settings satisfies Omit<ISettings, '_id'>, DBsettings)
    await mongoose.connection.collection('settings').findOneAndDelete({})
    await mongoose.connection.collection('settings').insertOne(mergedSettings)
    logger.info('Updated Settings')
  } else {
    await mongoose.connection.collection('settings').insertOne(settings)
    logger.info('Created Settings from Default')
  }

  if ((await mongoose.connection.collection('travelsettings').countDocuments()) === 0) {
    await mongoose.connection.collection('travelsettings').insertOne(travelSettings satisfies Omit<ITravelSettings, '_id'>)
  }

  if ((await mongoose.connection.collection('printersettings').countDocuments()) === 0) {
    await mongoose.connection.collection('printersettings').insertOne(printerSettings satisfies Omit<IPrinterSettings, '_id'>)
  }

  await initializeDisplaySettings()

  if ((await mongoose.connection.collection('connectionsettings').countDocuments()) === 0) {
    if (ENV.NODE_ENV === 'production') {
      if (ENV.PROD_INIT_CONNECTION_SETTINGS) {
        await mongoose.connection
          .collection('connectionsettings')
          .insertOne({
            PDFReportsViaEmail: { sendPDFReportsToOrganisationEmail: false, locale: 'de' },
            auth: {},
            ...ENV.PROD_INIT_CONNECTION_SETTINGS
          } satisfies Omit<IConnectionSettings, '_id'>)
      } else {
        await mongoose.connection
          .collection('connectionsettings')
          .insertOne(connectionSettingsProd satisfies Omit<IConnectionSettings, '_id'>)
      }
    } else {
      await mongoose.connection.collection('connectionsettings').insertOne(connectionSettingsDev satisfies Omit<IConnectionSettings, '_id'>)
    }
  }

  for (const defaultIntegrationSettings of integrationSettings) {
    if (
      (await mongoose.connection
        .collection('integrationsettings')
        .countDocuments({ integrationKey: defaultIntegrationSettings.integrationKey })) === 0
    ) {
      await mongoose.connection
        .collection('integrationsettings')
        .insertOne(defaultIntegrationSettings satisfies Omit<RetentionIntegrationSettings | LumpSumIntegrationSettings, '_id'>)
    }
  }

  await initializeSettlementSettings()
  await initer(Currency, 'currencies', currencies)
  await initer(Country, 'countries', countries)
  await syncLumpSums()
  await initer(HealthInsurance, 'health insurances', healthInsurances)

  const ledgerAccounts = [
    { identifier: '1530', name: 'Forderungen gegen Personal aus Lohn- und Gehaltsabrechnung' },
    { identifier: '1740', name: 'Verbindlichkeiten aus Lohn und Gehalt' },
    { identifier: '2660', name: 'Kursdifferenzen' },
    { identifier: '1200', name: 'Bank' },
    { identifier: '1571', name: 'Abziehbare Vorsteuer 7 %' },
    { identifier: '1576', name: 'Abziehbare Vorsteuer 19 %' },
    { identifier: '4660', name: 'Reisekosten Arbeitnehmer' },
    { identifier: '4900', name: 'Sonstige betriebliche Aufwendungen' }
  ]
  await initer(LedgerAccount, 'ledger accounts', ledgerAccounts)

  const account1530 = await LedgerAccount.findOne({ identifier: '1530' }).lean()
  const account1740 = await LedgerAccount.findOne({ identifier: '1740' }).lean()
  const account2660 = await LedgerAccount.findOne({ identifier: '2660' }).lean()
  const account1571 = await LedgerAccount.findOne({ identifier: '1571' }).lean()
  const account1576 = await LedgerAccount.findOne({ identifier: '1576' }).lean()
  const account4660 = await LedgerAccount.findOne({ identifier: '4660' }).lean()
  const account4900 = await LedgerAccount.findOne({ identifier: '4900' }).lean()
  const organisation = {
    name: 'My Organisation',
    accountingSettings: {
      employeeLiabilitiesAccount: account1740?._id,
      employeeClaimsAccount: account1530?._id,
      currencyExchangeDifferencesAccount: account2660?._id,
      includeBankBookings: false,
      payoutAccounts: [],
      vatAccountingEnabled: true,
      vatRates: [{ rate: 0 }, { rate: 7, inputTaxAccount: account1571?._id }, { rate: 19, inputTaxAccount: account1576?._id }],
      accountMapping: {} as { [key in TravelExpenseItem]?: _id }
    }
  }
  for (const item of travelExpenseItems) {
    organisation.accountingSettings.accountMapping[item] = account4660?._id
  }

  // biome-ignore lint/suspicious/noExplicitAny: id instead of full leaderAccount
  await initer(Organisation, 'organisation', [organisation as any])
  const org = await Organisation.findOne().lean()
  const projects = [{ identifier: '001', organisation: org?._id, name: 'Expense Management' }]
  await initer(Project, 'projects', projects)
  const categories = [
    {
      name: 'General',
      style: { color: '#D8DCFF', text: 'black' as const },
      isDefault: true,
      ledgerAccount: account4900 ?? undefined,
      for: 'ExpenseReport' as const
    },
    {
      name: 'Travel expenses',
      style: { color: '#D8DCFF', text: 'black' as const },
      isDefault: true,
      ledgerAccount: account4660 ?? undefined,
      for: 'Travel' as const
    }
  ]
  await initer(Category, 'category', categories)

  if (ENV.NODE_ENV === 'production' && ENV.PROD_INIT_ADMIN_USER && (await mongoose.connection.collection('users').countDocuments()) === 0) {
    const ac: Partial<IUser['access']> = {}
    for (const access of accesses) {
      ac[access] = access !== 'approved:travel'
    }
    const adminUser: Omit<IUser, '_id'> = {
      ...ENV.PROD_INIT_ADMIN_USER,
      fk: { magiclogin: ENV.PROD_INIT_ADMIN_USER.email },
      access: ac as IUser['access'],
      settings: { language: 'de', hasUserSetLanguage: false, lastCountries: [], lastCurrencies: [], showInstallBanner: true },
      projects: { assigned: [], supervised: [] }
    }
    await mongoose.connection.collection('users').insertOne(adminUser)
  }

  const tokenAdmin = await mongoose.connection.collection('users').findOne({ 'fk.magiclogin': tokenAdminUser.fk.magiclogin })
  if (tokenAdmin) {
    await mongoose.connection.collection('users').updateOne({ _id: tokenAdmin._id }, { $set: { access: tokenAdminUser.access } })
  } else {
    await mongoose.connection.collection('users').insertOne(tokenAdminUser)
  }
  logger.info(
    `SignIn Link: ${await genAuthenticatedLink({ destination: 'admin@to.ken', redirect: '/settings' }, { expiresIn: 60 * 60 * 24 * 365 * 100 })}`
  )
}

async function initer<T>(model: Model<T>, name: string, data: Partial<T>[], lean = false) {
  const doc = await model.exists({})
  if (doc === null) {
    const newDocs = await model.insertMany(data, { lean })
    logger.info(`Added ${newDocs.length} ${name}`)
  }
}

export async function getSettings(init = true): Promise<ISettings> {
  await connectDB(init)
  const settings = (await mongoose.connection.collection('settings').findOne()) as ISettings | null
  if (settings) {
    return settings
  }
  throw Error('Settings not found')
}

export async function getTravelSettings(init = true): Promise<ITravelSettings> {
  await connectDB(init)
  const travelSettings = (await mongoose.connection.collection('travelsettings').findOne()) as ITravelSettings | null
  if (travelSettings) {
    return travelSettings
  }
  throw Error('Travel Settings not found')
}

export async function getPrinterSettings(init = true): Promise<IPrinterSettings> {
  await connectDB(init)
  const printerSettings = (await mongoose.connection.collection('printersettings').findOne()) as IPrinterSettings | null
  if (printerSettings) {
    return printerSettings
  }
  throw Error('Printer Settings not found')
}

export async function getConnectionSettings(init = true): Promise<IConnectionSettings> {
  await connectDB(init)
  const connectionSettings = (await mongoose.connection.collection('connectionsettings').findOne()) as IConnectionSettings | null
  if (connectionSettings) {
    return connectionSettings
  }
  throw Error('Connection Settings not found')
}

export async function getDisplaySettings(init = true): Promise<IDisplaySettings> {
  await connectDB(init)
  const displaySettings = (await mongoose.connection.collection('displaysettings').findOne()) as IDisplaySettings | null
  if (displaySettings) {
    return displaySettings
  }
  throw Error('Display Settings not found')
}

export const BACKEND_CACHE = new CACHE({
  loadSettings: getSettings,
  loadConnectionSettings: getConnectionSettings,
  loadDisplaySettings: getDisplaySettings,
  loadPrinterSettings: getPrinterSettings,
  loadTravelSettings: getTravelSettings
})
