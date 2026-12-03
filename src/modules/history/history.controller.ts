import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import { Paginated } from '../../common/pagination/paginated';
import type { AuthenticatedUser } from '../auth';
import { apiErrorExample, CurrentUser, Role, Roles } from '../auth';
import { CreateHistoryRecordDto } from './dto/create-history-record.dto';
import { HistoryRecordQueryDto } from './dto/history-record-query.dto';
import { HistoryRecordResponseDto } from './dto/history-record-response.dto';
import { RejectHistoryRecordDto } from './dto/reject-history-record.dto';
import { UpdateHistoryRecordDto } from './dto/update-history-record.dto';
import { VerifyHistoryRecordDto } from './dto/verify-history-record.dto';
import { HistoryService } from './history.service';

const VILLAGE_ID = 'dcb3e6f5-5918-4f90-a821-452873eb79ff';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000001';
const VILLAGE_PATH = `/api/v1/villages/${VILLAGE_ID}`;
const HISTORY_PATH = `${VILLAGE_PATH}/history`;
const RECORD_PATH = `${HISTORY_PATH}/${UNKNOWN_ID}`;
const validationError = (path: string, description: string) =>
  apiErrorExample(
    description,
    path,
    'VALIDATION_ERROR',
    'Request validation failed',
  );
const invalidIdError = (path: string) =>
  apiErrorExample(
    'Invalid village or history record ID',
    path,
    'BAD_REQUEST',
    'Validation failed (uuid is expected)',
  );
const villageNotFoundError = (path: string) =>
  apiErrorExample(
    'Village not found',
    path,
    'NOT_FOUND',
    `Village ${UNKNOWN_ID} not found`,
  );
const recordNotFoundError = (path: string) =>
  apiErrorExample(
    'History record not found',
    path,
    'NOT_FOUND',
    `History record ${UNKNOWN_ID} not found for village ${VILLAGE_ID}`,
  );
const sourceNotFoundError = (path: string) =>
  apiErrorExample(
    'Source not found',
    path,
    'UNPROCESSABLE_ENTITY',
    `Source ${UNKNOWN_ID} does not exist`,
  );
const unauthorizedError = (path: string) =>
  apiErrorExample(
    'Authentication required for PENDING or REJECTED records',
    path,
    'UNAUTHORIZED',
    'Authentication required',
  );
const forbiddenError = (path: string) =>
  apiErrorExample(
    'VIEWER role cannot view PENDING or REJECTED records',
    path,
    'FORBIDDEN',
    'Your role is not allowed to view unverified history records',
  );

@ApiTags('history')
@Controller('villages/:villageId/history')
export class HistoryController {
  constructor(private readonly historyService: HistoryService) {}

  @Get()
  @ApiSecurity({})
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List history records for a village',
    description:
      'Defaults to VERIFIED records, which are public. ' +
      'PENDING and REJECTED filters require an EDITOR, VERIFIER, or ADMIN access token.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiExtraModels(HistoryRecordResponseDto)
  @ApiOkResponse({
    description: 'Paginated history records returned',
    schema: {
      type: 'object',
      required: ['data', 'meta'],
      properties: {
        data: {
          type: 'array',
          items: { $ref: getSchemaPath(HistoryRecordResponseDto) },
        },
        meta: {
          type: 'object',
          required: ['page', 'limit', 'total', 'totalPages'],
          properties: {
            page: { type: 'integer', description: 'Current page number' },
            limit: { type: 'integer', description: 'Records per page' },
            total: { type: 'integer', description: 'Total matching records' },
            totalPages: {
              type: 'integer',
              description: 'Total number of pages',
            },
          },
        },
      },
    },
  })
  @ApiBadRequestResponse(
    validationError(`${HISTORY_PATH}?page=0`, 'Invalid query parameters'),
  )
  @ApiUnauthorizedResponse(unauthorizedError(HISTORY_PATH))
  @ApiForbiddenResponse(forbiddenError(HISTORY_PATH))
  @ApiNotFoundResponse(
    villageNotFoundError(`/api/v1/villages/${UNKNOWN_ID}/history`),
  )
  list(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Query() query: HistoryRecordQueryDto,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<Paginated<HistoryRecordResponseDto>> {
    return this.historyService.list(villageId, query, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a verified history record' })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'History record UUID' })
  @ApiOkResponse({ type: HistoryRecordResponseDto })
  @ApiBadRequestResponse(invalidIdError(`${HISTORY_PATH}/abc`))
  @ApiNotFoundResponse(recordNotFoundError(RECORD_PATH))
  findOne(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<HistoryRecordResponseDto> {
    return this.historyService.findOne(villageId, id);
  }

  @Post()
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({ summary: 'Create a history record' })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiCreatedResponse({ type: HistoryRecordResponseDto })
  @ApiBadRequestResponse(validationError(HISTORY_PATH, 'Invalid history data'))
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      HISTORY_PATH,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'EDITOR or ADMIN role required',
      HISTORY_PATH,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(
    villageNotFoundError(`/api/v1/villages/${UNKNOWN_ID}/history`),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'An overview already exists for this village',
      HISTORY_PATH,
      'CONFLICT',
      'A history overview already exists for this village',
    ),
  )
  @ApiUnprocessableEntityResponse(sourceNotFoundError(HISTORY_PATH))
  create(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Body() dto: CreateHistoryRecordDto,
  ): Promise<HistoryRecordResponseDto> {
    return this.historyService.create(villageId, dto);
  }

  @Patch(':id')
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Update a pending history record',
    description: 'Only PENDING history records can be edited.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'History record UUID' })
  @ApiOkResponse({ type: HistoryRecordResponseDto })
  @ApiBadRequestResponse(validationError(RECORD_PATH, 'Invalid history data'))
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      RECORD_PATH,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'EDITOR or ADMIN role required',
      RECORD_PATH,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(recordNotFoundError(RECORD_PATH))
  @ApiConflictResponse(
    apiErrorExample(
      'History record cannot be edited',
      RECORD_PATH,
      'CONFLICT',
      'Only PENDING history records can be updated',
    ),
  )
  @ApiUnprocessableEntityResponse(sourceNotFoundError(RECORD_PATH))
  update(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateHistoryRecordDto,
  ): Promise<HistoryRecordResponseDto> {
    return this.historyService.update(villageId, id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a pending or rejected history record' })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'History record UUID' })
  @ApiNoContentResponse({ description: 'History record deleted' })
  @ApiBadRequestResponse(invalidIdError(`${HISTORY_PATH}/abc`))
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      RECORD_PATH,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'ADMIN role required',
      RECORD_PATH,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(recordNotFoundError(RECORD_PATH))
  @ApiConflictResponse(
    apiErrorExample(
      'VERIFIED records cannot be deleted',
      RECORD_PATH,
      'CONFLICT',
      'VERIFIED history records cannot be deleted',
    ),
  )
  remove(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.historyService.remove(villageId, id);
  }

  @Post(':id/verify')
  @Roles(Role.VERIFIER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify a history record',
    description:
      'Requires a VERIFIER or ADMIN access token. The reviewer is the caller.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'History record UUID' })
  @ApiOkResponse({ type: HistoryRecordResponseDto })
  @ApiBadRequestResponse(
    validationError(`${RECORD_PATH}/verify`, 'Invalid review note'),
  )
  @ApiUnauthorizedResponse(unauthorizedError(`${RECORD_PATH}/verify`))
  @ApiForbiddenResponse(
    apiErrorExample(
      'Reviewer role is not permitted',
      `${RECORD_PATH}/verify`,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(recordNotFoundError(`${RECORD_PATH}/verify`))
  @ApiConflictResponse(
    apiErrorExample(
      'The record cannot transition to VERIFIED',
      `${RECORD_PATH}/verify`,
      'CONFLICT',
      'A REJECTED record cannot become VERIFIED',
    ),
  )
  verify(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: VerifyHistoryRecordDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<HistoryRecordResponseDto> {
    return this.historyService.verify(
      villageId,
      id,
      { reviewerId: user.id },
      dto,
    );
  }

  @Post(':id/reject')
  @Roles(Role.VERIFIER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reject a history record',
    description:
      'Requires a VERIFIER or ADMIN access token. The reviewer is the caller.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'History record UUID' })
  @ApiOkResponse({ type: HistoryRecordResponseDto })
  @ApiBadRequestResponse(
    validationError(`${RECORD_PATH}/reject`, 'Invalid rejection note'),
  )
  @ApiUnauthorizedResponse(unauthorizedError(`${RECORD_PATH}/reject`))
  @ApiForbiddenResponse(
    apiErrorExample(
      'Reviewer role is not permitted',
      `${RECORD_PATH}/reject`,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(recordNotFoundError(`${RECORD_PATH}/reject`))
  @ApiConflictResponse(
    apiErrorExample(
      'The record cannot transition to REJECTED',
      `${RECORD_PATH}/reject`,
      'CONFLICT',
      'A REJECTED record cannot become REJECTED',
    ),
  )
  reject(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RejectHistoryRecordDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<HistoryRecordResponseDto> {
    return this.historyService.reject(
      villageId,
      id,
      { reviewerId: user.id },
      dto,
    );
  }
}
