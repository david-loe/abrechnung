import { Body, Delete, Get, Post, QueryParam, QueryParams, Route, Security, Tags } from '@tsoa/runtime'
import { BaseCurrency, CurrencyCode, defaultSettlementSettings, Currency as ICurrency, locales } from 'abrechnung-common/types.js'
import { createCurrencyConverter } from '../factory.js'
import Advance from '../models/advance.js'
import Country from '../models/country.js'
import Currency, { currencySchema } from '../models/currency.js'
import ExpenseReport from '../models/expenseReport.js'
import HealthCareCost from '../models/healthCareCost.js'
import Organisation from '../models/organisation.js'
import Project from '../models/project.js'
import Travel from '../models/travel.js'
import { mongooseSchemaToVueformSchema } from '../models/vueformGenerator.js'
import { Controller, GetterQuery, SetterBody } from './controller.js'

@Tags('Currency')
@Route('currency')
@Security('cookieAuth', ['user'])
@Security('httpBearer', ['user'])
export class CurrencyController extends Controller {
  @Get()
  public async get(@QueryParams() query: GetterQuery<ICurrency>) {
    return await this.getter(Currency, { query })
  }

  @Get('exchangeRate')
  public async getExchangeRate(
    @QueryParam() currency: CurrencyCode,
    @QueryParam() date: Date,
    @QueryParam() baseCurrency: BaseCurrency = defaultSettlementSettings.baseCurrency
  ) {
    const conversion = await createCurrencyConverter().convert(date, 1, currency, baseCurrency)
    return { data: conversion?.rate ?? null }
  }
}

@Tags('Currency')
@Route('admin/currency')
@Security('cookieAuth', ['admin'])
@Security('httpBearer', ['admin'])
export class CurrencyAdminController extends Controller {
  @Post()
  public async post(@Body() requestBody: SetterBody<ICurrency>) {
    return await this.setter(Currency, { requestBody: requestBody, allowNew: true })
  }
  @Post('bulk')
  public async postMany(@Body() requestBody: SetterBody<ICurrency>[]) {
    return await this.insertMany(Currency, { requestBody })
  }
  @Delete()
  public async delete(@QueryParam() _id: CurrencyCode) {
    return await this.deleter(Currency, {
      _id: _id,
      referenceChecks: [
        { model: Organisation, paths: ['baseCurrency'] },
        { model: Project, paths: ['baseCurrency'] },
        { model: Country, paths: ['currency'] },
        { model: Travel, paths: ['stages.cost.currency', 'expenses.cost.currency', 'addUp.currency'], conditions: { historic: false } },
        { model: ExpenseReport, paths: ['currency', 'expenses.cost.currency', 'addUp.currency'], conditions: { historic: false } },
        { model: HealthCareCost, paths: ['expenses.cost.currency', 'addUp.currency'], conditions: { historic: false } },
        { model: Advance, paths: ['budget.currency', 'balance.currency', 'offsetAgainst.currency'], conditions: { historic: false } }
      ],
      minDocumentCount: 1
    })
  }
  @Get('form')
  public async getForm() {
    return { data: mongooseSchemaToVueformSchema(currencySchema().obj, locales) }
  }
}
