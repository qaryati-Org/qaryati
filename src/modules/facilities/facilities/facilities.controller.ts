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
import { CreateFacilityDto } from './dto/create-facility.dto';
import { QueryFacilitiesDto } from './dto/query-facilities.dto';
import { FacilityResponseDto } from './dto/facility-response.dto';
import { RejectFacilityDto } from './dto/reject-facility.dto';
import { UpdateFacilityDto } from './dto/update-facility.dto';
import { VerifyFacilityDto } from './dto/verify-facility.dto';
import { FacilitiesService } from './facilities.service';

const EXAMPLE_VILLAGE_ID = '00000000-0000-4000-8000-000000000001';
const EXAMPLE_FACILITY_ID = '00000000-0000-4000-8000-000000000002';
const EXAMPLE_SOURCE_ID = '00000000-0000-4000-8000-000000000003';
const FACILITIES_PATH = `/api/v1/villages/${EXAMPLE_VILLAGE_ID}/facilities`;
const facilityPath = (id = EXAMPLE_FACILITY_ID) => `${FACILITIES_PATH}/${id}`;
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

@ApiTags('facilities')
@ApiExtraModels(FacilityResponseDto)
@Controller('villages/:villageId/facilities')
export class FacilitiesController {
  constructor(private readonly facilitiesService: FacilitiesService) {}

  @Get()
  @ApiSecurity({})
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List facilities for a village',
    description:
      'Defaults to VERIFIED facilities. PENDING and REJECTED filters require an EDITOR, VERIFIER, or ADMIN access token.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiOkResponse({
    description: 'Paginated facilities returned',
    schema: {
      type: 'object',
      required: ['data', 'meta'],
      properties: {
        data: {
          type: 'array',
          items: { $ref: getSchemaPath(FacilityResponseDto) },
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
      '/api/v1/villages/not-a-uuid/facilities',
    ),
  )
  @ApiUnauthorizedResponse(
    unauthorizedExample(
      'Authentication required for PENDING or REJECTED facilities',
      FACILITIES_PATH,
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'VIEWER role cannot view PENDING or REJECTED facilities',
      FACILITIES_PATH,
      'FORBIDDEN',
      'Your role is not allowed to view unverified facilities',
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village not found',
      FACILITIES_PATH,
      'NOT_FOUND',
      `Village ${EXAMPLE_VILLAGE_ID} not found`,
    ),
  )
  list(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Query() query: QueryFacilitiesDto,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<Paginated<FacilityResponseDto>> {
    return this.facilitiesService.list(villageId, query, user);
  }

  @Get(':id')
  @ApiSecurity({})
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get a facility by ID',
    description:
      'VERIFIED facilities are public. PENDING and REJECTED facilities require an EDITOR, VERIFIER, or ADMIN access token.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Facility UUID' })
  @ApiOkResponse({ type: FacilityResponseDto })
  @ApiBadRequestResponse(
    badRequestExample(
      'Invalid village or facility ID',
      '/api/v1/villages/not-a-uuid/facilities/not-a-uuid',
    ),
  )
  @ApiUnauthorizedResponse(
    unauthorizedExample(
      'Authentication required for an unverified facility',
      facilityPath(),
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'Role cannot access an unverified facility',
      facilityPath(),
      'FORBIDDEN',
      'Your role is not allowed to view unverified facilities',
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village or facility not found',
      facilityPath(),
      'NOT_FOUND',
      `Facility ${EXAMPLE_FACILITY_ID} not found for village ${EXAMPLE_VILLAGE_ID}`,
    ),
  )
  findOne(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<FacilityResponseDto> {
    return this.facilitiesService.findOne(villageId, id, user);
  }

  @Post()
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Create a facility',
    description: 'New facilities always start with PENDING status.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiCreatedResponse({ type: FacilityResponseDto })
  @ApiBadRequestResponse(
    validationExample('Invalid village ID or facility data', FACILITIES_PATH),
  )
  @ApiUnauthorizedResponse(
    unauthorizedExample('Missing or invalid access token', FACILITIES_PATH),
  )
  @ApiForbiddenResponse(
    forbiddenExample(
      'Role is not permitted to create facilities',
      FACILITIES_PATH,
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village not found',
      FACILITIES_PATH,
      'NOT_FOUND',
      `Village ${EXAMPLE_VILLAGE_ID} not found`,
    ),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'Duplicate verified facility identity',
      FACILITIES_PATH,
      'CONFLICT',
      'A verified facility already exists for this village, type, and name',
    ),
  )
  @ApiUnprocessableEntityResponse(
    apiErrorExample(
      'Source not found',
      FACILITIES_PATH,
      'UNPROCESSABLE_ENTITY',
      `Source ${EXAMPLE_SOURCE_ID} does not exist`,
    ),
  )
  create(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Body() dto: CreateFacilityDto,
  ): Promise<FacilityResponseDto> {
    return this.facilitiesService.create(villageId, dto);
  }

  @Patch(':id')
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Update a pending facility',
    description: 'Only PENDING facilities can be edited.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Facility UUID' })
  @ApiOkResponse({ type: FacilityResponseDto })
  @ApiBadRequestResponse(
    validationExample('Invalid IDs or facility data', facilityPath()),
  )
  @ApiUnauthorizedResponse(
    unauthorizedExample('Missing or invalid access token', facilityPath()),
  )
  @ApiForbiddenResponse(
    forbiddenExample(
      'Role is not permitted to update facilities',
      facilityPath(),
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village or facility not found',
      facilityPath(),
      'NOT_FOUND',
      `Facility ${EXAMPLE_FACILITY_ID} not found for village ${EXAMPLE_VILLAGE_ID}`,
    ),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'Only PENDING facilities can be edited',
      facilityPath(),
      'CONFLICT',
      'Only PENDING facilities can be updated',
    ),
  )
  update(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateFacilityDto,
  ): Promise<FacilityResponseDto> {
    return this.facilitiesService.update(villageId, id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a pending or rejected facility',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Facility UUID' })
  @ApiNoContentResponse({ description: 'Facility deleted' })
  @ApiBadRequestResponse(
    badRequestExample(
      'Invalid village or facility ID',
      '/api/v1/villages/not-a-uuid/facilities/not-a-uuid',
    ),
  )
  @ApiUnauthorizedResponse(
    unauthorizedExample('Missing or invalid access token', facilityPath()),
  )
  @ApiForbiddenResponse(
    forbiddenExample('Only ADMIN can delete facilities', facilityPath()),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village or facility not found',
      facilityPath(),
      'NOT_FOUND',
      `Facility ${EXAMPLE_FACILITY_ID} not found for village ${EXAMPLE_VILLAGE_ID}`,
    ),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'VERIFIED facilities cannot be deleted',
      facilityPath(),
      'CONFLICT',
      'VERIFIED facilities cannot be deleted',
    ),
  )
  remove(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.facilitiesService.remove(villageId, id);
  }

  @Post(':id/verify')
  @Roles(Role.VERIFIER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify a facility',
    description:
      'Requires a VERIFIER or ADMIN access token. The reviewer is the caller.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Facility UUID' })
  @ApiOkResponse({ type: FacilityResponseDto })
  @ApiBadRequestResponse(
    validationExample('Invalid IDs or review note', `${facilityPath()}/verify`),
  )
  @ApiUnauthorizedResponse(
    unauthorizedExample(
      'Missing or invalid access token',
      `${facilityPath()}/verify`,
    ),
  )
  @ApiForbiddenResponse(
    forbiddenExample(
      'Reviewer role is not permitted',
      `${facilityPath()}/verify`,
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village or facility not found',
      `${facilityPath()}/verify`,
      'NOT_FOUND',
      `Facility ${EXAMPLE_FACILITY_ID} not found for village ${EXAMPLE_VILLAGE_ID}`,
    ),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'The facility cannot transition to VERIFIED',
      `${facilityPath()}/verify`,
      'CONFLICT',
      'A REJECTED record cannot become VERIFIED',
    ),
  )
  verify(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: VerifyFacilityDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<FacilityResponseDto> {
    return this.facilitiesService.verify(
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
    summary: 'Reject a facility',
    description:
      'Requires a VERIFIER or ADMIN access token. The reviewer is the caller.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Facility UUID' })
  @ApiOkResponse({ type: FacilityResponseDto })
  @ApiBadRequestResponse(
    validationExample(
      'Invalid IDs or rejection note',
      `${facilityPath()}/reject`,
    ),
  )
  @ApiUnauthorizedResponse(
    unauthorizedExample(
      'Missing or invalid access token',
      `${facilityPath()}/reject`,
    ),
  )
  @ApiForbiddenResponse(
    forbiddenExample(
      'Reviewer role is not permitted',
      `${facilityPath()}/reject`,
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village or facility not found',
      `${facilityPath()}/reject`,
      'NOT_FOUND',
      `Facility ${EXAMPLE_FACILITY_ID} not found for village ${EXAMPLE_VILLAGE_ID}`,
    ),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'The facility cannot transition to REJECTED',
      `${facilityPath()}/reject`,
      'CONFLICT',
      'A REJECTED record cannot become REJECTED',
    ),
  )
  reject(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RejectFacilityDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<FacilityResponseDto> {
    return this.facilitiesService.reject(
      villageId,
      id,
      { reviewerId: user.id },
      dto,
    );
  }
}
