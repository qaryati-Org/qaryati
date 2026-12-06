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
import {
  ApiAuthErrors,
  apiErrorExample,
  CurrentUser,
  Role,
  Roles,
} from '../auth';
import { EconomicStatisticQueryDto } from './dto/economic-statistic-query.dto';
import { EconomicStatisticResponseDto } from './dto/economic-statistic-response.dto';
import { CreateEconomicStatisticDto } from './dto/create-economic-statistic.dto';
import { UpdateEconomicStatisticDto } from './dto/update-economic-statistic.dto';
import { VerifyEconomicStatisticDto } from './dto/verify-economic-statistic.dto';
import { RejectEconomicStatisticDto } from './dto/reject-economic-statistic.dto';
import { EconomicStatisticService } from './economic-statistic.service';

const STATISTICS_PATH = '/api/v1/economic-statistics';
const EXAMPLE_ID = '00000000-0000-4000-8000-000000000001';
const statisticPath = (id = EXAMPLE_ID) => `${STATISTICS_PATH}/${id}`;
const invalidIdExample = (suffix = '') =>
  apiErrorExample(
    'Invalid statistic ID',
    `${statisticPath('not-a-uuid')}${suffix}`,
    'BAD_REQUEST',
    'Validation failed (uuid is expected)',
  );
const notFoundExample = (suffix = '') =>
  apiErrorExample(
    'Economic statistic not found',
    `${statisticPath()}${suffix}`,
    'NOT_FOUND',
    `Economic statistic ${EXAMPLE_ID} not found`,
  );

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
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Authentication required for unverified records',
      `${STATISTICS_PATH}?status=PENDING`,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'Role cannot view unverified records',
      `${STATISTICS_PATH}?status=PENDING`,
      'FORBIDDEN',
      'Your role is not allowed to view unverified economic statistics',
    ),
  )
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
  @ApiBadRequestResponse(
    apiErrorExample(
      'Invalid statistic ID',
      statisticPath('not-a-uuid'),
      'BAD_REQUEST',
      'Validation failed (uuid is expected)',
    ),
  )
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Authentication required for unverified records',
      statisticPath(),
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'Role cannot view unverified records',
      statisticPath(),
      'FORBIDDEN',
      'Your role is not allowed to view unverified economic statistics',
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Economic statistic not found',
      statisticPath(),
      'NOT_FOUND',
      `Economic statistic ${EXAMPLE_ID} not found`,
    ),
  )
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
  @ApiBadRequestResponse(
    apiErrorExample(
      'Invalid statistic data',
      STATISTICS_PATH,
      'VALIDATION_ERROR',
      'Request validation failed',
    ),
  )
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      STATISTICS_PATH,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'Role is not permitted to create statistics',
      STATISTICS_PATH,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'Duplicate verified statistic',
      STATISTICS_PATH,
      'CONFLICT',
      'A verified economic statistic already exists for this village, indicator, and period',
    ),
  )
  @ApiUnprocessableEntityResponse(
    apiErrorExample(
      'Village or source not found',
      STATISTICS_PATH,
      'UNPROCESSABLE_ENTITY',
      `Source ${EXAMPLE_ID} does not exist`,
    ),
  )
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
  @ApiAuthErrors(statisticPath(), 'EDITOR or ADMIN')
  @ApiConflictResponse(
    apiErrorExample(
      'Only PENDING statistics can be updated',
      statisticPath(),
      'CONFLICT',
      'Only PENDING economic statistics can be updated',
    ),
  )
  @ApiBadRequestResponse(
    apiErrorExample(
      'Invalid statistic ID',
      statisticPath('not-a-uuid'),
      'BAD_REQUEST',
      'Validation failed (uuid is expected)',
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Economic statistic not found',
      statisticPath(),
      'NOT_FOUND',
      `Economic statistic ${EXAMPLE_ID} not found`,
    ),
  )
  @ApiUnprocessableEntityResponse(
    apiErrorExample(
      'Invalid reference or period combination',
      statisticPath(),
      'UNPROCESSABLE_ENTITY',
      `Source ${EXAMPLE_ID} does not exist`,
    ),
  )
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
  @ApiBadRequestResponse(invalidIdExample())
  @ApiAuthErrors(statisticPath(), 'ADMIN')
  @ApiNotFoundResponse(notFoundExample())
  @ApiConflictResponse(
    apiErrorExample(
      'VERIFIED statistics cannot be deleted',
      statisticPath(),
      'CONFLICT',
      'VERIFIED economic statistics cannot be deleted',
    ),
  )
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
  @ApiBadRequestResponse(invalidIdExample('/verify'))
  @ApiAuthErrors(`${statisticPath()}/verify`, 'VERIFIER or ADMIN')
  @ApiNotFoundResponse(notFoundExample('/verify'))
  @ApiConflictResponse(
    apiErrorExample(
      'Transition or concurrent update conflict',
      `${statisticPath()}/verify`,
      'CONFLICT',
      'A REJECTED record cannot become VERIFIED',
    ),
  )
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
  @ApiBadRequestResponse(
    apiErrorExample(
      'Invalid statistic ID or missing rejection note',
      `${statisticPath()}/reject`,
      'VALIDATION_ERROR',
      'Request validation failed',
      [
        {
          field: 'reviewNote',
          messages: ['reviewNote must contain a non-whitespace character'],
        },
      ],
    ),
  )
  @ApiAuthErrors(`${statisticPath()}/reject`, 'VERIFIER or ADMIN')
  @ApiNotFoundResponse(notFoundExample('/reject'))
  @ApiConflictResponse(
    apiErrorExample(
      'Transition or concurrent update conflict',
      `${statisticPath()}/reject`,
      'CONFLICT',
      'A REJECTED record cannot become REJECTED',
    ),
  )
  reject(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RejectEconomicStatisticDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<EconomicStatisticResponseDto> {
    return this.service.reject(id, dto, { reviewerId: user.id });
  }
}
