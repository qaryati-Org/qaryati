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
import { CreatePopulationRecordDto } from './dto/create-population-record.dto';
import { PopulationConflictsQueryDto } from './dto/population-conflicts-query.dto';
import {
  PopulationConflictGroupDto,
  PopulationConflictRecordDto,
} from './dto/population-conflicts-response.dto';
import { PopulationHistoryQueryDto } from './dto/population-history-query.dto';
import {
  PopulationHistoryResponseDto,
  PopulationHistorySourceDto,
} from './dto/population-history-response.dto';
import { PopulationRecordQueryDto } from './dto/population-record-query.dto';
import { PopulationRecordResponseDto } from './dto/population-record-response.dto';
import { RejectPopulationRecordDto } from './dto/reject-population-record.dto';
import { UpdatePopulationRecordDto } from './dto/update-population-record.dto';
import { VerifyPopulationRecordDto } from './dto/verify-population-record.dto';
import { PopulationService } from './population.service';

const VILLAGE_ID = 'dcb3e6f5-5918-4f90-a821-452873eb79ff';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000001';
const VILLAGE_PATH = `/api/v1/villages/${VILLAGE_ID}`;
const RECORDS_PATH = `${VILLAGE_PATH}/population-records`;
const RECORD_PATH = `${RECORDS_PATH}/${UNKNOWN_ID}`;
const validationError = (path: string, description: string) =>
  apiErrorExample(
    description,
    path,
    'VALIDATION_ERROR',
    'Request validation failed',
  );
const invalidIdError = (path: string) =>
  apiErrorExample(
    'Invalid village or population record ID',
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
    'Population record not found',
    path,
    'NOT_FOUND',
    `Population record ${UNKNOWN_ID} not found for village ${VILLAGE_ID}`,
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
    'Authentication required to access unverified records',
    path,
    'UNAUTHORIZED',
    'Authentication required',
  );
const forbiddenError = (path: string) =>
  apiErrorExample(
    'Role is not permitted to access unverified population records',
    path,
    'FORBIDDEN',
    'Your role is not allowed to view unverified population records',
  );

@ApiTags('population')
@Controller('villages/:villageId/population-records')
export class PopulationController {
  constructor(private readonly populationService: PopulationService) {}

  @Get()
  @ApiSecurity({})
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List population records for a village',
    description:
      'Results default to VERIFIED records. PENDING and REJECTED filters require an EDITOR, VERIFIER, or ADMIN access token.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiExtraModels(PopulationRecordResponseDto)
  @ApiOkResponse({
    description: 'Paginated population records returned',
    schema: {
      type: 'object',
      required: ['data', 'meta'],
      properties: {
        data: {
          type: 'array',
          items: { $ref: getSchemaPath(PopulationRecordResponseDto) },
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
    validationError(`${RECORDS_PATH}?page=0`, 'Invalid query parameters'),
  )
  @ApiNotFoundResponse(
    villageNotFoundError(`/api/v1/villages/${UNKNOWN_ID}/population-records`),
  )
  @ApiUnauthorizedResponse(unauthorizedError(RECORDS_PATH))
  @ApiForbiddenResponse(forbiddenError(RECORDS_PATH))
  list(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Query() query: PopulationRecordQueryDto,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ): Promise<Paginated<PopulationRecordResponseDto>> {
    return this.populationService.list(villageId, query, user);
  }

  @Get(':id')
  @ApiSecurity({})
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get a population record by ID for a village',
    description:
      'VERIFIED records are public. PENDING and REJECTED records require an EDITOR, VERIFIER, or ADMIN access token.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Population record UUID' })
  @ApiOkResponse({ type: PopulationRecordResponseDto })
  @ApiBadRequestResponse(invalidIdError(`${RECORDS_PATH}/abc`))
  @ApiNotFoundResponse(
    recordNotFoundError(
      `/api/v1/villages/${VILLAGE_ID}/population-records/${UNKNOWN_ID}`,
    ),
  )
  @ApiUnauthorizedResponse(unauthorizedError(RECORD_PATH))
  @ApiForbiddenResponse(forbiddenError(RECORD_PATH))
  findOne(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ): Promise<PopulationRecordResponseDto> {
    return this.populationService.findOne(villageId, id, user);
  }

  @Post()
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Create a population record',
    description: 'New population records always start with PENDING status.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiCreatedResponse({ type: PopulationRecordResponseDto })
  @ApiBadRequestResponse(
    validationError(RECORDS_PATH, 'Invalid population data'),
  )
  @ApiNotFoundResponse(
    villageNotFoundError(`/api/v1/villages/${UNKNOWN_ID}/population-records`),
  )
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      RECORDS_PATH,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'EDITOR or ADMIN role required',
      RECORDS_PATH,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'Duplicate population figure',
      RECORDS_PATH,
      'CONFLICT',
      'This population figure already exists for the village, year, and source',
    ),
  )
  @ApiUnprocessableEntityResponse(sourceNotFoundError(RECORDS_PATH))
  create(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Body() dto: CreatePopulationRecordDto,
  ): Promise<PopulationRecordResponseDto> {
    return this.populationService.create(villageId, dto);
  }

  @Patch(':id')
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Update a population record',
    description: 'Only PENDING population records can be edited.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Population record UUID' })
  @ApiOkResponse({ type: PopulationRecordResponseDto })
  @ApiBadRequestResponse(
    validationError(RECORD_PATH, 'Invalid population data'),
  )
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
      'Only PENDING records can be edited',
      RECORD_PATH,
      'CONFLICT',
      'Only PENDING population records can be updated',
    ),
  )
  @ApiUnprocessableEntityResponse(sourceNotFoundError(RECORD_PATH))
  update(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePopulationRecordDto,
  ): Promise<PopulationRecordResponseDto> {
    return this.populationService.update(villageId, id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a population record' })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Population record UUID' })
  @ApiNoContentResponse({ description: 'Population record deleted' })
  @ApiBadRequestResponse(invalidIdError(`${RECORDS_PATH}/abc`))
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
      'VERIFIED population records cannot be deleted',
    ),
  )
  remove(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.populationService.remove(villageId, id);
  }

  @Post(':id/verify')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.VERIFIER, Role.ADMIN)
  @ApiOperation({
    summary: 'Verify a population record',
    description:
      'Requires a VERIFIER or ADMIN access token. The reviewer is the caller.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Population record UUID' })
  @ApiOkResponse({ type: PopulationRecordResponseDto })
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
    @Body() dto: VerifyPopulationRecordDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PopulationRecordResponseDto> {
    return this.populationService.verify(
      villageId,
      id,
      { reviewerId: user.id },
      dto,
    );
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.VERIFIER, Role.ADMIN)
  @ApiOperation({
    summary: 'Reject a population record',
    description:
      'Requires a VERIFIER or ADMIN access token. The reviewer is the caller.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Population record UUID' })
  @ApiOkResponse({ type: PopulationRecordResponseDto })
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
    @Body() dto: RejectPopulationRecordDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PopulationRecordResponseDto> {
    return this.populationService.reject(
      villageId,
      id,
      { reviewerId: user.id },
      dto,
    );
  }
}

@ApiTags('population')
@Controller('villages/:villageId')
export class PopulationHistoryController {
  constructor(private readonly populationService: PopulationService) {}

  @Get('population-history')
  @ApiOperation({
    summary: 'Get verified population history for a village',
    description:
      'Returns verified observations from oldest to newest; years without verified data are omitted.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiExtraModels(PopulationHistoryResponseDto, PopulationHistorySourceDto)
  @ApiOkResponse({
    description: 'Paginated verified population history returned',
    schema: {
      type: 'object',
      required: ['data', 'meta'],
      properties: {
        data: {
          type: 'array',
          items: { $ref: getSchemaPath(PopulationHistoryResponseDto) },
        },
        meta: {
          type: 'object',
          required: ['page', 'limit', 'total', 'totalPages'],
          properties: {
            page: { type: 'integer', description: 'Current page number' },
            limit: { type: 'integer', description: 'Records per page' },
            total: {
              type: 'integer',
              description: 'Total verified observations',
            },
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
    validationError(
      `/api/v1/villages/${VILLAGE_ID}/population-history?page=0`,
      'Invalid pagination parameters',
    ),
  )
  @ApiNotFoundResponse(
    villageNotFoundError(`/api/v1/villages/${UNKNOWN_ID}/population-history`),
  )
  history(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Query() query: PopulationHistoryQueryDto,
  ): Promise<Paginated<PopulationHistoryResponseDto>> {
    return this.populationService.history(villageId, query);
  }

  @Get('population-conflicts')
  @Roles(Role.EDITOR, Role.VERIFIER, Role.ADMIN)
  @ApiOperation({
    summary: 'List conflicting population records for a village',
    description:
      'A reference year conflicts when its records contain at least two distinct population values. Results include all records for each conflicting year.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiExtraModels(
    PopulationConflictGroupDto,
    PopulationConflictRecordDto,
    PopulationHistorySourceDto,
  )
  @ApiOkResponse({
    description: 'Paginated conflicting population years returned',
    schema: {
      type: 'object',
      required: ['data', 'meta'],
      properties: {
        data: {
          type: 'array',
          items: { $ref: getSchemaPath(PopulationConflictGroupDto) },
        },
        meta: {
          type: 'object',
          required: ['page', 'limit', 'total', 'totalPages'],
          properties: {
            page: { type: 'integer', description: 'Current page number' },
            limit: { type: 'integer', description: 'Conflict years per page' },
            total: { type: 'integer', description: 'Total conflicting years' },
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
    validationError(
      `/api/v1/villages/${VILLAGE_ID}/population-conflicts?page=0`,
      'Invalid pagination parameters',
    ),
  )
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      `/api/v1/villages/${VILLAGE_ID}/population-conflicts`,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'Role is not permitted to view population conflicts',
      `/api/v1/villages/${VILLAGE_ID}/population-conflicts`,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(
    villageNotFoundError(`/api/v1/villages/${UNKNOWN_ID}/population-conflicts`),
  )
  conflicts(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Query() query: PopulationConflictsQueryDto,
  ): Promise<Paginated<PopulationConflictGroupDto>> {
    return this.populationService.conflicts(villageId, query);
  }
}
