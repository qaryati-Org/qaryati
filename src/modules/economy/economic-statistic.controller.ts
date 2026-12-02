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
import { EconomicStatisticQueryDto } from './dto/economic-statistic-query.dto';
import { EconomicStatisticResponseDto } from './dto/economic-statistic-response.dto';
import { CreateEconomicStatisticDto } from './dto/create-economic-statistic.dto';
import { UpdateEconomicStatisticDto } from './dto/update-economic-statistic.dto';
import { VerifyEconomicStatisticDto } from './dto/verify-economic-statistic.dto';
import { RejectEconomicStatisticDto } from './dto/reject-economic-statistic.dto';
import { EconomicStatisticService } from './economic-statistic.service';

@ApiTags('economic statistics')
@Controller('economic-statistics')
export class EconomicStatisticController {
  constructor(private readonly service: EconomicStatisticService) {}

  @Get()
  @ApiSecurity({})
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List economic statistics',
    description:
      'Defaults to VERIFIED records. PENDING and REJECTED records require an EDITOR, VERIFIER, or ADMIN token.',
  })
  @ApiOkResponse({ description: 'Paginated economic statistics returned' })
  @ApiUnauthorizedResponse({
    description: 'Authentication required for unverified records',
  })
  @ApiForbiddenResponse({ description: 'Role cannot view unverified records' })
  list(
    @Query() query: EconomicStatisticQueryDto,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<Paginated<EconomicStatisticResponseDto>> {
    return this.service.list(query, user);
  }

  @Get(':id')
  @ApiSecurity({})
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get an economic statistic by ID' })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Economic statistic UUID',
  })
  @ApiOkResponse({ type: EconomicStatisticResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid statistic ID' })
  @ApiUnauthorizedResponse({
    description: 'Authentication required for unverified records',
  })
  @ApiForbiddenResponse({ description: 'Role cannot view unverified records' })
  @ApiNotFoundResponse({ description: 'Economic statistic not found' })
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<EconomicStatisticResponseDto> {
    return this.service.findOne(id, user);
  }

  @Post()
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({ summary: 'Create an economic statistic' })
  @ApiCreatedResponse({ type: EconomicStatisticResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid statistic data' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid access token' })
  @ApiForbiddenResponse({
    description: 'Role is not permitted to create statistics',
  })
  @ApiConflictResponse({ description: 'Duplicate verified statistic' })
  @ApiUnprocessableEntityResponse({
    description: 'Village or source not found',
  })
  create(
    @Body() dto: CreateEconomicStatisticDto,
  ): Promise<EconomicStatisticResponseDto> {
    return this.service.create(dto);
  }

  @Patch(':id')
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({ summary: 'Update a pending economic statistic' })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Economic statistic UUID',
  })
  @ApiOkResponse({ type: EconomicStatisticResponseDto })
  @ApiConflictResponse({
    description: 'Only PENDING statistics can be updated',
  })
  @ApiBadRequestResponse({ description: 'Invalid statistic ID' })
  @ApiNotFoundResponse({ description: 'Economic statistic not found' })
  @ApiUnprocessableEntityResponse({
    description: 'Invalid reference or period combination',
  })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateEconomicStatisticDto,
  ): Promise<EconomicStatisticResponseDto> {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a pending or rejected economic statistic' })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Economic statistic UUID',
  })
  @ApiNoContentResponse({ description: 'Economic statistic deleted' })
  @ApiConflictResponse({ description: 'VERIFIED statistics cannot be deleted' })
  remove(@Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.remove(id);
  }

  @Post(':id/verify')
  @Roles(Role.VERIFIER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify an economic statistic' })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Economic statistic UUID',
  })
  @ApiOkResponse({ type: EconomicStatisticResponseDto })
  @ApiConflictResponse({
    description: 'Transition or concurrent update conflict',
  })
  verify(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: VerifyEconomicStatisticDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<EconomicStatisticResponseDto> {
    return this.service.verify(id, dto, { reviewerId: user.id });
  }

  @Post(':id/reject')
  @Roles(Role.VERIFIER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject an economic statistic' })
  @ApiParam({
    name: 'id',
    type: String,
    description: 'Economic statistic UUID',
  })
  @ApiOkResponse({ type: EconomicStatisticResponseDto })
  @ApiConflictResponse({
    description: 'Transition or concurrent update conflict',
  })
  reject(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RejectEconomicStatisticDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<EconomicStatisticResponseDto> {
    return this.service.reject(id, dto, { reviewerId: user.id });
  }
}
