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
import { CreateVillageServiceDto } from './dto/create-village-service.dto';
import { QueryVillageServicesDto } from './dto/query-village-services.dto';
import { RejectVillageServiceDto } from './dto/reject-village-service.dto';
import { UpdateVillageServiceDto } from './dto/update-village-service.dto';
import { VerifyVillageServiceDto } from './dto/verify-village-service.dto';
import { VillageServiceResponseDto } from './dto/village-service-response.dto';
import { VillageServicesService } from './village-services.service';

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
  @ApiBadRequestResponse({
    description: 'Invalid village ID or query parameters',
  })
  @ApiUnauthorizedResponse({
    description: 'Authentication required for PENDING or REJECTED services',
  })
  @ApiForbiddenResponse({
    description: 'VIEWER role cannot view PENDING or REJECTED services',
  })
  @ApiNotFoundResponse({ description: 'Village not found' })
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
  @ApiBadRequestResponse({ description: 'Invalid village or service ID' })
  @ApiUnauthorizedResponse({
    description: 'Authentication required for an unverified village service',
  })
  @ApiForbiddenResponse({
    description: 'Role cannot access an unverified village service',
  })
  @ApiNotFoundResponse({
    description: 'Village or village service not found',
  })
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
  @ApiBadRequestResponse({
    description: 'Invalid village ID or village service data',
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({
    description: 'Role is not permitted to create village services',
  })
  @ApiNotFoundResponse({ description: 'Village not found' })
  @ApiConflictResponse({
    description: 'Duplicate verified village service identity',
  })
  @ApiUnprocessableEntityResponse({ description: 'Source not found' })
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
  @ApiBadRequestResponse({
    description: 'Invalid IDs or village service data',
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({
    description: 'Role is not permitted to update village services',
  })
  @ApiNotFoundResponse({
    description: 'Village or village service not found',
  })
  @ApiConflictResponse({
    description: 'Only PENDING village services can be edited',
  })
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
  @ApiBadRequestResponse({ description: 'Invalid village or service ID' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({
    description: 'Only ADMIN can delete village services',
  })
  @ApiNotFoundResponse({
    description: 'Village or village service not found',
  })
  @ApiConflictResponse({
    description: 'VERIFIED village services cannot be deleted',
  })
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
  @ApiBadRequestResponse({ description: 'Invalid IDs or review note' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Reviewer role is not permitted' })
  @ApiNotFoundResponse({
    description: 'Village or village service not found',
  })
  @ApiConflictResponse({
    description: 'The village service cannot transition to VERIFIED',
  })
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
  @ApiBadRequestResponse({ description: 'Invalid IDs or rejection note' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({ description: 'Reviewer role is not permitted' })
  @ApiNotFoundResponse({
    description: 'Village or village service not found',
  })
  @ApiConflictResponse({
    description: 'The village service cannot transition to REJECTED',
  })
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
