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
import { CurrentUser, Role, Roles } from '../../auth';
import { CreateFacilityDto } from './dto/create-facility.dto';
import { QueryFacilitiesDto } from './dto/query-facilities.dto';
import { FacilityResponseDto } from './dto/facility-response.dto';
import { RejectFacilityDto } from './dto/reject-facility.dto';
import { UpdateFacilityDto } from './dto/update-facility.dto';
import { VerifyFacilityDto } from './dto/verify-facility.dto';
import { FacilitiesService } from './facilities.service';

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
  @ApiBadRequestResponse({
    description: 'Invalid village ID or query parameters',
  })
  @ApiUnauthorizedResponse({
    description: 'Authentication required for PENDING or REJECTED facilities',
  })
  @ApiForbiddenResponse({
    description: 'VIEWER role cannot view PENDING or REJECTED facilities',
  })
  @ApiNotFoundResponse({ description: 'Village not found' })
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
  @ApiBadRequestResponse({ description: 'Invalid village or facility ID' })
  @ApiUnauthorizedResponse({
    description: 'Authentication required for an unverified facility',
  })
  @ApiForbiddenResponse({
    description: 'Role cannot access an unverified facility',
  })
  @ApiNotFoundResponse({
    description: 'Village or facility not found',
  })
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
  @ApiBadRequestResponse({
    description: 'Invalid village ID or facility data',
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({
    description: 'Role is not permitted to create facilities',
  })
  @ApiNotFoundResponse({ description: 'Village not found' })
  @ApiConflictResponse({ description: 'Duplicate verified facility identity' })
  @ApiUnprocessableEntityResponse({ description: 'Source not found' })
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
  @ApiBadRequestResponse({ description: 'Invalid IDs or facility data' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({
    description: 'Role is not permitted to update facilities',
  })
  @ApiNotFoundResponse({ description: 'Village or facility not found' })
  @ApiConflictResponse({ description: 'Only PENDING facilities can be edited' })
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
  @ApiBadRequestResponse({ description: 'Invalid village or facility ID' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({
    description: 'Only ADMIN can delete facilities',
  })
  @ApiNotFoundResponse({ description: 'Village or facility not found' })
  @ApiConflictResponse({
    description: 'VERIFIED facilities cannot be deleted',
  })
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
  @ApiBadRequestResponse({ description: 'Invalid IDs or review note' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Reviewer role is not permitted' })
  @ApiNotFoundResponse({ description: 'Village or facility not found' })
  @ApiConflictResponse({
    description: 'The facility cannot transition to VERIFIED',
  })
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
  @ApiBadRequestResponse({ description: 'Invalid IDs or rejection note' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Reviewer role is not permitted' })
  @ApiNotFoundResponse({ description: 'Village or facility not found' })
  @ApiConflictResponse({
    description: 'The facility cannot transition to REJECTED',
  })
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
