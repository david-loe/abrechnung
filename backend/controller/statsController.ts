import { Body, Get, Post, QueryParams, Route, Security, Tags } from '@tsoa/runtime'
import type { ReportModelName } from 'abrechnung-common/types.js'
import { datetimeToDate, isValidDate } from 'abrechnung-common/utils/scripts.js'
import mongoose from 'mongoose'
import { BACKEND_CACHE } from '../db.js'
import ReportUsage from '../models/reportUsage.js'
import Settings from '../models/settings.js'
import { getRuntimeStatus } from '../runtime.js'
import { Controller } from './controller.js'
import { ClientError, NotFoundError } from './error.js'

interface ReportUsageQuery {
  /**
   * @isDate
   */
  from: Date
  /**
   * @isDate
   */
  to: Date
}

@Tags('Stats')
@Route()
export class StatsController extends Controller {
  @Get('health')
  public async get() {
    const health: { status: 'ok' } = { status: 'ok' }
    return health
  }

  @Get('ready')
  public async getReady() {
    const db = getDbState()
    const runtime = getRuntimeStatus()
    const isReady = db === 'connected' && runtime.config === 'ready' && runtime.redis === 'ready'
    this.setStatus(isReady ? 200 : 503)
    return { status: isReady ? 'ok' : 'not_ready', db, ...runtime }
  }

  @Get('stats/dbUsage')
  @Security('cookieAuth', ['admin'])
  @Security('httpBearer', ['admin'])
  @Security('usageToken')
  public async getDBUsage() {
    return { data: await getDBUsage() }
  }

  @Get('stats/reportUsage')
  @Security('cookieAuth', ['admin'])
  @Security('httpBearer', ['admin'])
  @Security('usageToken')
  public async getReportUsage(@QueryParams() q: ReportUsageQuery) {
    const from = datetimeToDate(q.from)
    const to = new Date(datetimeToDate(q.to).valueOf() + 86_400_000 - 1) // include whole day
    if (!isValidDate(from) || !isValidDate(to) || from > to) {
      throw new ClientError('Invalid dates')
    }
    const data = { reportUsage: await getReportUsage(from, to), from, to }
    return { data }
  }

  @Post('readOnly')
  @Security('usageToken')
  public async postReadOnly(@Body() requestBody: { isReadOnly: boolean }) {
    return await this.setter(Settings, { requestBody: { _id: BACKEND_CACHE.settings._id, ...requestBody }, allowNew: false })
  }
}

async function getDBUsage(scale?: number) {
  const dbUsage = await mongoose.connection.db?.command({ dbStats: 1, scale })
  if (!dbUsage) {
    throw new NotFoundError('No database stats available')
  }
  return {
    totalSize: dbUsage.totalSize as number,
    scale: dbUsage.scaleFactor as number,
    fsUsedSize: dbUsage.fsUsedSize as number,
    fsTotalSize: dbUsage.fsTotalSize as number
  }
}

function getDbState() {
  return mongoose.ConnectionStates[mongoose.connection.readyState] as keyof typeof mongoose.ConnectionStates
}

async function getReportUsage(from: Date, to: Date) {
  const reportUsage: Record<ReportModelName, number> = { ExpenseReport: 0, Travel: 0, HealthCareCost: 0, Advance: 0 }
  const result = await ReportUsage.aggregate([
    { $match: { createdAt: { $gte: from, $lte: to } } },
    { $group: { _id: '$reportModelName', count: { $sum: 1 } } }
  ])
  for (const r of result) {
    reportUsage[r._id as keyof typeof reportUsage] = r.count
  }
  return reportUsage
}
