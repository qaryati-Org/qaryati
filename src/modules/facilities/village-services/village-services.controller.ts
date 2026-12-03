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
  ApiBadRequestResponse,
  ApiBearerAuth,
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
import { Paginated } from '../../../common/pagination/paginated';
import type { AuthenticatedUser } from '../../auth';
import { apiErrorExample, CurrentUser, Role, Roles } from '../../auth';
import { CreateVillageServiceDto } from './dto/create-village-service.dto';
import { QueryVillageServicesDto } from './dto/query-village-services.dto';
import { RejectVillageServiceDto } from './dto/reject-village-service.dto';
import { UpdateVillageServiceDto } from './dto/update-village-service.dto';
import { VerifyVillageServiceDto } from './dto/verify-village-service.dto';
import { VillageServiceResponseDto } from './dto/village-service-response.dto';
import { VillageServicesService } from './village-services.service';

const EXAMPLE_VILLAGE_ID = '00000000-0000-4000-8000-000000000001';
const EXAMPLE_SERVICE_ID = '00000000-0000-4000-8000-000000000002';
const EXAMPLE_SOURCE_ID = '00000000-0000-4000-8000-000000000003';
const VILLAGE_SERVICES_PATH = `/api/v1/villages/${EXAMPLE_VILLAGE_ID}/services`;
const villageServicePath = (id = EXAMPLE_SERVICE_ID) =>
  `${VILLAGE_SERVICES_PATH}/${id}`;
const badRequestExample = (description: string, path: string) =>
  apiErrorExample(
    description,
    path,
    'BAD_REQUEST',
    'Validation failed (uuid is expected)',
  );
const validationExample = (description: string, path: string) =>
  apiErrorExample(
    description,
    path,
    'VALIDATION_ERROR',
    'Request validation failed',
  );
const unauthorizedExample = (description: string, path: string) =>
  apiErrorExample(description, path, 'UNAUTHORIZED', 'Authentication required');
const forbiddenExample = (description: string, path: string) =>
  apiErrorExample(
    description,
    path,
    'FORBIDDEN',
    'Your role is not allowed to perform this action',
  );

@ApiTags('village services')
@ApiExtraModels(VillageServiceResponseDto)
@Controller('villages/:villageId/services')
export class VillageServicesController {
  constructor(
    private readonly villageServicesService: VillageServicesService,
  ) {}

  @Get()
  @ApiSecurity({})
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List village services for a village',
    description:
      'Defaults to VERIFIED village services. PENDING and REJECTED filters require an EDITOR, VERIFIER, or ADMIN access token.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiOkResponse({
    description: 'Paginated village services returned',
    schema: {
      type: 'object',
      required: ['data', 'meta'],
      properties: {
        data: {
          type: 'array',
          items: { $ref: getSchemaPath(VillageServiceResponseDto) },
        },
        meta: {
          type: 'object',
          required: ['page', 'limit', 'total', 'totalPages'],
          properties: {
            page: { type: 'integer' },
            limit: { type: 'integer' },
            total: { type: 'integer' },
            totalPages: { type: 'integer' },
          },
        },
      },
    },
  })
  @ApiBadRequestResponse(
    badRequestExample(
      'Invalid village ID or query parameters',
      '/api/v1/villages/not-a-uuid/services',
    ),
  )
  @ApiUnauthorizedResponse(
    unauthorizedExample(
      'Authentication required for PENDING or REJECTED services',
      VILLAGE_SERVICES_PATH,
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'VIEWER role cannot view PENDING or REJECTED services',
      VILLAGE_SERVICES_PATH,
      'FORBIDDEN',
      'Your role is not allowed to view unverified village services',
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village not found',
      VILLAGE_SERVICES_PATH,
      'NOT_FOUND',
      `Village ${EXAMPLE_VILLAGE_ID} not found`,
    ),
  )
  list(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Query() query: QueryVillageServicesDto,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<Paginated<VillageServiceResponseDto>> {
    return this.villageServicesService.list(villageId, query, user);
  }

  @Get(':id')
  @ApiSecurity({})
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get a village service by ID',
    description:
      'VERIFIED village services are public. PENDING and REJECTED village services require an EDITOR, VERIFIER, or ADMIN access token.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Village service UUID' })
  @ApiOkResponse({ type: VillageServiceResponseDto })
  @ApiBadRequestResponse(
    badRequestExample(
      'Invalid village or service ID',
      '/api/v1/villages/not-a-uuid/services/not-a-uuid',
    ),
  )
  @ApiUnauthorizedResponse(
    unauthorizedExample(
      'Authentication required for an unverified village service',
      villageServicePath(),
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'Role cannot access an unverified village service',
      villageServicePath(),
      'FORBIDDEN',
      'Your role is not allowed to view unverified village services',
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village or village service not found',
      villageServicePath(),
      'NOT_FOUND',
      `Village service ${EXAMPLE_SERVICE_ID} not found for village ${EXAMPLE_VILLAGE_ID}`,
    ),
  )
  findOne(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<VillageServiceResponseDto> {
    return this.villageServicesService.findOne(villageId, id, user);
  }

  @Post()
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Create a village service',
    description: 'New village services always start with PENDING status.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiCreatedResponse({ type: VillageServiceResponseDto })
  @ApiBadRequestResponse(
    validationExample(
      'Invalid village ID or village service data',
      VILLAGE_SERVICES_PATH,
    ),
  )
  @ApiUnauthorizedResponse(
    unauthorizedExample(
      'Missing or invalid access token',
      VILLAGE_SERVICES_PATH,
    ),
  )
  @ApiForbiddenResponse(
    forbiddenExample(
      'Role is not permitted to create village services',
      VILLAGE_SERVICES_PATH,
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village not found',
      VILLAGE_SERVICES_PATH,
      'NOT_FOUND',
      `Village ${EXAMPLE_VILLAGE_ID} not found`,
    ),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'Duplicate verified village service identity',
      VILLAGE_SERVICES_PATH,
      'CONFLICT',
      'A verified village service already exists for this village and service type',
    ),
  )
  @ApiUnprocessableEntityResponse(
    apiErrorExample(
      'Source not found',
      VILLAGE_SERVICES_PATH,
      'UNPROCESSABLE_ENTITY',
      `Source ${EXAMPLE_SOURCE_ID} does not exist`,
    ),
  )
  create(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Body() dto: CreateVillageServiceDto,
  ): Promise<VillageServiceResponseDto> {
    return this.villageServicesService.create(villageId, dto);
  }

  @Patch(':id')
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Update a pending village service',
    description: 'Only PENDING village services can be edited.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Village service UUID' })
  @ApiOkResponse({ type: VillageServiceResponseDto })
  @ApiBadRequestResponse(
    validationExample(
      'Invalid IDs or village service data',
      villageServicePath(),
    ),
  )
  @ApiUnauthorizedResponse(
    unauthorizedExample(
      'Missing or invalid access token',
      villageServicePath(),
    ),
  )
  @ApiForbiddenResponse(
    forbiddenExample(
      'Role is not permitted to update village services',
      villageServicePath(),
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village or village service not found',
      villageServicePath(),
      'NOT_FOUND',
      `Village service ${EXAMPLE_SERVICE_ID} not found for village ${EXAMPLE_VILLAGE_ID}`,
    ),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'Only PENDING village services can be edited',
      villageServicePath(),
      'CONFLICT',
      'Only PENDING village services can be updated',
    ),
  )
  update(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateVillageServiceDto,
  ): Promise<VillageServiceResponseDto> {
    return this.villageServicesService.update(villageId, id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a pending or rejected village service',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Village service UUID' })
  @ApiNoContentResponse({ description: 'Village service deleted' })
  @ApiBadRequestResponse(
    badRequestExample(
      'Invalid village or service ID',
      '/api/v1/villages/not-a-uuid/services/not-a-uuid',
    ),
  )
  @ApiUnauthorizedResponse(
    unauthorizedExample(
      'Missing or invalid access token',
      villageServicePath(),
    ),
  )
  @ApiForbiddenResponse(
    forbiddenExample(
      'Only ADMIN can delete village services',
      villageServicePath(),
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village or village service not found',
      villageServicePath(),
      'NOT_FOUND',
      `Village service ${EXAMPLE_SERVICE_ID} not found for village ${EXAMPLE_VILLAGE_ID}`,
    ),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'VERIFIED village services cannot be deleted',
      villageServicePath(),
      'CONFLICT',
      'VERIFIED village services cannot be deleted',
    ),
  )
  remove(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.villageServicesService.remove(villageId, id);
  }

  @Post(':id/verify')
  @Roles(Role.VERIFIER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify a village service',
    description:
      'Requires a VERIFIER or ADMIN access token. The reviewer is the caller.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Village service UUID' })
  @ApiOkResponse({ type: VillageServiceResponseDto })
  @ApiBadRequestResponse(
    validationExample(
      'Invalid IDs or review note',
      `${villageServicePath()}/verify`,
    ),
  )
  @ApiUnauthorizedResponse(
    unauthorizedExample(
      'Missing or invalid access token',
      `${villageServicePath()}/verify`,
    ),
  )
  @ApiForbiddenResponse(
    forbiddenExample(
      'Reviewer role is not permitted',
      `${villageServicePath()}/verify`,
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village or village service not found',
      `${villageServicePath()}/verify`,
      'NOT_FOUND',
      `Village service ${EXAMPLE_SERVICE_ID} not found for village ${EXAMPLE_VILLAGE_ID}`,
    ),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'The village service cannot transition to VERIFIED',
      `${villageServicePath()}/verify`,
      'CONFLICT',
      'A REJECTED record cannot become VERIFIED',
    ),
  )
  verify(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: VerifyVillageServiceDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<VillageServiceResponseDto> {
    return this.villageServicesService.verify(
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
    summary: 'Reject a village service',
    description:
      'Requires a VERIFIER or ADMIN access token. The reviewer is the caller.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Village service UUID' })
  @ApiOkResponse({ type: VillageServiceResponseDto })
  @ApiBadRequestResponse(
    validationExample(
      'Invalid IDs or rejection note',
      `${villageServicePath()}/reject`,
    ),
  )
  @ApiUnauthorizedResponse(
    unauthorizedExample(
      'Missing or invalid access token',
      `${villageServicePath()}/reject`,
    ),
  )
  @ApiForbiddenResponse(
    forbiddenExample(
      'Reviewer role is not permitted',
      `${villageServicePath()}/reject`,
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village or village service not found',
      `${villageServicePath()}/reject`,
      'NOT_FOUND',
      `Village service ${EXAMPLE_SERVICE_ID} not found for village ${EXAMPLE_VILLAGE_ID}`,
    ),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'The village service cannot transition to REJECTED',
      `${villageServicePath()}/reject`,
      'CONFLICT',
      'A REJECTED record cannot become REJECTED',
    ),
  )
  reject(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RejectVillageServiceDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<VillageServiceResponseDto> {
    return this.villageServicesService.reject(
      villageId,
      id,
      { reviewerId: user.id },
      dto,
    );
  }
}
