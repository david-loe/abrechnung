import { Delete, Get, QueryParam, Request, Route, Security, SuccessResponse, Tags } from '@tsoa/runtime'
import type { DocumentFileType } from 'abrechnung-common/types.js'
import DocumentFile from '../models/documentFile.js'
import { Controller, checkOwner } from './controller.js'
import { NotAllowedError, NotFoundError } from './error.js'
import { AuthenticatedExpressRequest } from './types.js'

export const downloadMediaTypes: DocumentFileType[] = ['application/pdf', 'image/jpeg', 'image/png']

@Tags('Document File')
@Route('documentFile')
@Security('cookieAuth', ['user'])
@Security('httpBearer', ['user'])
export class DocumentFileController extends Controller {
  @Get()
  @SuccessResponse(200, 'Document file', downloadMediaTypes)
  public async getOwn(@QueryParam() _id: string, @Request() request: AuthenticatedExpressRequest) {
    const file = await DocumentFile.findOne({ _id: _id }).lean()
    if (!(file && request.user._id.equals(file.owner._id))) {
      throw new NotAllowedError()
    }
    return this.fileResponse(file.data.value(), file.name, file.type, 'inline')
  }

  @Delete()
  public async deleteOwn(@QueryParam() _id: string, @Request() request: AuthenticatedExpressRequest) {
    return await this.deleter(DocumentFile, { _id: _id, checkOldObject: checkOwner(request.user) })
  }
}

@Route('examine/documentFile')
@Security('cookieAuth', ['user', 'examine/travel'])
@Security('httpBearer', ['user', 'examine/travel'])
@Security('cookieAuth', ['user', 'examine/expenseReport'])
@Security('httpBearer', ['user', 'examine/expenseReport'])
@Security('cookieAuth', ['user', 'examine/healthCareCost'])
@Security('httpBearer', ['user', 'examine/healthCareCost'])
export class DocumentFileAdminController extends Controller {
  @Get()
  @SuccessResponse(200, 'Document file', downloadMediaTypes)
  public async getAny(@QueryParam() _id: string) {
    const file = await DocumentFile.findOne({ _id: _id }).lean()
    if (!file) {
      throw new NotFoundError('No file found')
    }
    return this.fileResponse(file.data.value(), file.name, file.type, 'inline')
  }

  @Delete()
  public async deleteAny(@QueryParam() _id: string) {
    return await this.deleter(DocumentFile, { _id: _id })
  }
}

@Tags('Admin', 'Document File')
@Route('admin/documentFile')
@Security('cookieAuth', ['admin'])
@Security('httpBearer', ['admin'])
export class AdminDocumentFileController extends Controller {
  @Get()
  @SuccessResponse(200, 'Document file', downloadMediaTypes)
  public async getAny(@QueryParam() _id: string) {
    const file = await DocumentFile.findOne({ _id }).lean()
    if (!file) {
      throw new NotFoundError('No file found')
    }
    return this.fileResponse(file.data.value(), file.name, file.type, 'inline')
  }
}
