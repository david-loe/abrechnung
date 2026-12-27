import { Body, Delete, Get, Post, QueryParam, QueryParams, Route, Security, Tags } from '@tsoa/runtime'
import { getSpecialLumpSumsList } from 'abrechnung-common/travel/lumpSums.js'
import { baseCountries, CountryCode, Country as ICountry, locales } from 'abrechnung-common/types.js'
import Country, { countrySchema } from '../models/country.js'
import Organisation from '../models/organisation.js'
import Project from '../models/project.js'
import Travel from '../models/travel.js'
import TravelSettings from '../models/travelSettings.js'
import { mongooseSchemaToVueformSchema } from '../models/vueformGenerator.js'
import { Controller, GetterQuery, SetterBody } from './controller.js'

@Tags('Country')
@Route('')
@Security('cookieAuth', ['user'])
@Security('httpBearer', ['user'])
export class CountryController extends Controller {
  @Get('country')
  public async get(@QueryParams() query: GetterQuery<ICountry>) {
    return await this.getter(Country, { query })
  }
  @Get('specialLumpSums')
  public async getSpecialLumpSums() {
    const cityFields = baseCountries.map((code) => `lumpSums.${code}.rates.specials.city`)
    const allCountries = await Country.find().select(cityFields).lean()
    return { data: getSpecialLumpSumsList(allCountries) }
  }
}

@Tags('Country')
@Route('admin/country')
@Security('cookieAuth', ['admin'])
@Security('httpBearer', ['admin'])
export class CountryAdminController extends Controller {
  @Post()
  public async post(@Body() requestBody: SetterBody<ICountry>) {
    return await this.setter(Country, { requestBody: requestBody, allowNew: true })
  }
  @Post('bulk')
  public async postMany(@Body() requestBody: SetterBody<ICountry>[]) {
    return await this.insertMany(Country, { requestBody })
  }
  @Delete()
  public async delete(@QueryParam() _id: CountryCode) {
    return await this.deleter(Country, {
      _id: _id,
      referenceChecks: [
        { model: Organisation, paths: ['baseCountry'] },
        { model: Project, paths: ['baseCountry'] },
        { model: Country, paths: baseCountries.map((code) => `lumpSums.${code}.lumpSumsFrom`), conditions: { _id: { $ne: _id } } },
        {
          model: TravelSettings,
          paths: [
            'factorCateringLumpSumExceptions',
            'factorOvernightLumpSumExceptions',
            'fallbackLumpSumCountry',
            'secondNightOnAirplaneLumpSumCountry',
            'secondNightOnShipOrFerryLumpSumCountry'
          ]
        },
        {
          model: Travel,
          paths: [
            'lastPlaceOfWork.country',
            'destinationPlace.country',
            'stages.startLocation.country',
            'stages.endLocation.country',
            'stages.midnightCountries.country',
            'days.country'
          ],
          conditions: { historic: false }
        }
      ],
      minDocumentCount: 1
    })
  }
  @Get('form')
  public async getForm() {
    return { data: mongooseSchemaToVueformSchema(countrySchema().obj, locales) }
  }
}
