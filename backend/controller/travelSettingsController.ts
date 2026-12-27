import { Body, Get, Post, Route, Security, Tags } from '@tsoa/runtime'
import { locales, TravelSettings } from 'abrechnung-common/types.js'
import Organisation from '../models/organisation.js'
import { travelSettingsSchema } from '../models/travelSettings.js'
import { mongooseSchemaToVueformSchema } from '../models/vueformGenerator.js'
import { Controller, setResponse } from './controller.js'
import { NotFoundError } from './error.js'

@Tags('Travel Settings')
@Route('admin/travelSettings')
@Security('cookieAuth', ['admin'])
@Security('httpBearer', ['admin'])
export class TravelSettingsAdminController extends Controller {
  @Post()
  public async post(@Body() requestBody: { organisation: string; travelSettings: TravelSettings }) {
    const organisation = await Organisation.findById(requestBody.organisation).select('travelSettings')
    if (!organisation) throw new NotFoundError('Organisation not found')
    organisation.travelSettings = requestBody.travelSettings
    await organisation.save()
    return setResponse(organisation.travelSettings)
  }

  @Get('form')
  public async getForm() {
    return { data: mongooseSchemaToVueformSchema(travelSettingsSchema().obj, locales, {}, false) }
  }
}
