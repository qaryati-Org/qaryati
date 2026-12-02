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
} from '@nestjs/swagger';
import { Paginated } from '../../common/pagination/paginated';
import type { AuthenticatedUser } from '../auth';
import { CurrentUser, Role, Roles } from '../auth';
import { EconomicActivityQueryDto } from './dto/economic-activity-query.dto';
import { EconomicActivityResponseDto } from './dto/economic-activity-response.dto';
import { CreateEconomicActivityDto } from './dto/create-economic-activity.dto';
import { UpdateEconomicActivityDto } from './dto/update-economic-activity.dto';
import { VerifyEconomicActivityDto } from './dto/verify-economic-activity.dto';
import { RejectEconomicActivityDto } from './dto/reject-economic-activity.dto';
import { EconomicActivityService } from './economic-activity.service';

@ApiTags('economic activities')
@Controller('economic-activities')
export class EconomicActivityController {
  constructor(private readonly service: EconomicActivityService) {}

  @Get()
  @ApiSecurity({})
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List economic activities',
    description:
      'Defaults to VERIFIED records. PENDING and REJECTED records require an EDITOR, VERIFIER, or ADMIN token.',
  })
  @ApiOkResponse({ description: 'Paginated economic activities returned' })
  @ApiUnauthorizedResponse({
    description: 'Authentication required for unverified records',
  })
  @ApiForbiddenResponse({ description: 'Role cannot view unverified records' })
  list(
    @Query() query: EconomicActivityQueryDto,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<Paginated<EconomicActivityResponseDto>> {
    return this.service.list(query, user);
  }

  @Get(':id')
  @ApiSecurity({})
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get an economic activity by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Economic activity UUID' })
  @ApiOkResponse({ type: EconomicActivityResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid activity ID' })
  @ApiUnauthorizedResponse({
    description: 'Authentication required for unverified records',
  })
  @ApiForbiddenResponse({ description: 'Role cannot view unverified records' })
  @ApiNotFoundResponse({ description: 'Economic activity not found' })
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<EconomicActivityResponseDto> {
    return this.service.findOne(id, user);
  }

  @Post()
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({ summary: 'Create an economic activity' })
  @ApiCreatedResponse({ type: EconomicActivityResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid activity data' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({
    description: 'Role is not permitted to create activities',
  })
  @ApiConflictResponse({ description: 'Duplicate verified activity' })
  @ApiUnprocessableEntityResponse({
    description: 'Village or source not found',
  })
  create(
    @Body() dto: CreateEconomicActivityDto,
  ): Promise<EconomicActivityResponseDto> {
    return this.service.create(dto);
  }

  @Patch(':id')
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({ summary: 'Update a pending economic activity' })
  @ApiParam({ name: 'id', type: String, description: 'Economic activity UUID' })
  @ApiOkResponse({ type: EconomicActivityResponseDto })
  @ApiConflictResponse({
    description: 'Only PENDING activities can be updated',
  })
  @ApiBadRequestResponse({ description: 'Invalid activity ID' })
  @ApiNotFoundResponse({ description: 'Economic activity not found' })
  @ApiUnprocessableEntityResponse({
    description: 'Village or source reference does not exist',
  })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateEconomicActivityDto,
  ): Promise<EconomicActivityResponseDto> {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a pending or rejected economic activity' })
  @ApiParam({ name: 'id', type: String, description: 'Economic activity UUID' })
  @ApiNoContentResponse({ description: 'Economic activity deleted' })
  @ApiConflictResponse({ description: 'VERIFIED activities cannot be deleted' })
  remove(@Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.remove(id);
  }

  @Post(':id/verify')
  @Roles(Role.VERIFIER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify an economic activity' })
  @ApiParam({ name: 'id', type: String, description: 'Economic activity UUID' })
  @ApiOkResponse({ type: EconomicActivityResponseDto })
  @ApiConflictResponse({
    description: 'Transition or concurrent update conflict',
  })
  verify(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: VerifyEconomicActivityDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<EconomicActivityResponseDto> {
    return this.service.verify(id, dto, { reviewerId: user.id });
  }

  @Post(':id/reject')
  @Roles(Role.VERIFIER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject an economic activity' })
  @ApiParam({ name: 'id', type: String, description: 'Economic activity UUID' })
  @ApiOkResponse({ type: EconomicActivityResponseDto })
  @ApiConflictResponse({
    description: 'Transition or concurrent update conflict',
  })
  reject(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RejectEconomicActivityDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<EconomicActivityResponseDto> {
    return this.service.reject(id, dto, { reviewerId: user.id });
  }
}
