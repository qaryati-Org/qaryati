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
import { EconomicActivityQueryDto } from './dto/economic-activity-query.dto';
import { EconomicActivityResponseDto } from './dto/economic-activity-response.dto';
import { CreateEconomicActivityDto } from './dto/create-economic-activity.dto';
import { UpdateEconomicActivityDto } from './dto/update-economic-activity.dto';
import { VerifyEconomicActivityDto } from './dto/verify-economic-activity.dto';
import { RejectEconomicActivityDto } from './dto/reject-economic-activity.dto';
import { EconomicActivityService } from './economic-activity.service';

const ACTIVITIES_PATH = '/api/v1/economic-activities';
const EXAMPLE_ID = '00000000-0000-4000-8000-000000000001';
const activityPath = (id = EXAMPLE_ID) => `${ACTIVITIES_PATH}/${id}`;
const invalidIdExample = (suffix = '') =>
  apiErrorExample(
    'Invalid activity ID',
    `${activityPath('not-a-uuid')}${suffix}`,
    'BAD_REQUEST',
    'Validation failed (uuid is expected)',
  );
const notFoundExample = (suffix = '') =>
  apiErrorExample(
    'Economic activity not found',
    `${activityPath()}${suffix}`,
    'NOT_FOUND',
    `Economic activity ${EXAMPLE_ID} not found`,
  );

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
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Authentication required for unverified records',
      `${ACTIVITIES_PATH}?status=PENDING`,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'Role cannot view unverified records',
      `${ACTIVITIES_PATH}?status=PENDING`,
      'FORBIDDEN',
      'Your role is not allowed to view unverified economic activities',
    ),
  )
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
  @ApiBadRequestResponse(
    apiErrorExample(
      'Invalid activity ID',
      activityPath('not-a-uuid'),
      'BAD_REQUEST',
      'Validation failed (uuid is expected)',
    ),
  )
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Authentication required for unverified records',
      activityPath(),
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'Role cannot view unverified records',
      activityPath(),
      'FORBIDDEN',
      'Your role is not allowed to view unverified economic activities',
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Economic activity not found',
      activityPath(),
      'NOT_FOUND',
      `Economic activity ${EXAMPLE_ID} not found`,
    ),
  )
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
  @ApiBadRequestResponse(
    apiErrorExample(
      'Invalid activity data',
      ACTIVITIES_PATH,
      'VALIDATION_ERROR',
      'Request validation failed',
    ),
  )
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      ACTIVITIES_PATH,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'Role is not permitted to create activities',
      ACTIVITIES_PATH,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'Duplicate verified activity',
      ACTIVITIES_PATH,
      'CONFLICT',
      'A verified economic activity already exists for this village, category, and name',
    ),
  )
  @ApiUnprocessableEntityResponse(
    apiErrorExample(
      'Village or source not found',
      ACTIVITIES_PATH,
      'UNPROCESSABLE_ENTITY',
      `Source ${EXAMPLE_ID} does not exist`,
    ),
  )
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
  @ApiAuthErrors(activityPath(), 'EDITOR or ADMIN')
  @ApiConflictResponse(
    apiErrorExample(
      'Only PENDING activities can be updated',
      activityPath(),
      'CONFLICT',
      'Only PENDING economic activities can be updated',
    ),
  )
  @ApiBadRequestResponse(
    apiErrorExample(
      'Invalid activity ID',
      activityPath('not-a-uuid'),
      'BAD_REQUEST',
      'Validation failed (uuid is expected)',
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Economic activity not found',
      activityPath(),
      'NOT_FOUND',
      `Economic activity ${EXAMPLE_ID} not found`,
    ),
  )
  @ApiUnprocessableEntityResponse(
    apiErrorExample(
      'Village or source reference does not exist',
      activityPath(),
      'UNPROCESSABLE_ENTITY',
      `Source ${EXAMPLE_ID} does not exist`,
    ),
  )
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
  @ApiBadRequestResponse(invalidIdExample())
  @ApiAuthErrors(activityPath(), 'ADMIN')
  @ApiNotFoundResponse(notFoundExample())
  @ApiConflictResponse(
    apiErrorExample(
      'VERIFIED activities cannot be deleted',
      activityPath(),
      'CONFLICT',
      'VERIFIED economic activities cannot be deleted',
    ),
  )
  remove(@Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    return this.service.remove(id);
  }

  @Post(':id/verify')
  @Roles(Role.VERIFIER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify an economic activity' })
  @ApiParam({ name: 'id', type: String, description: 'Economic activity UUID' })
  @ApiOkResponse({ type: EconomicActivityResponseDto })
  @ApiBadRequestResponse(invalidIdExample('/verify'))
  @ApiAuthErrors(`${activityPath()}/verify`, 'VERIFIER or ADMIN')
  @ApiNotFoundResponse(notFoundExample('/verify'))
  @ApiConflictResponse(
    apiErrorExample(
      'Transition or concurrent update conflict',
      `${activityPath()}/verify`,
      'CONFLICT',
      'A REJECTED record cannot become VERIFIED',
    ),
  )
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
  @ApiBadRequestResponse(
    apiErrorExample(
      'Invalid activity ID or missing rejection note',
      `${activityPath()}/reject`,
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
  @ApiAuthErrors(`${activityPath()}/reject`, 'VERIFIER or ADMIN')
  @ApiNotFoundResponse(notFoundExample('/reject'))
  @ApiConflictResponse(
    apiErrorExample(
      'Transition or concurrent update conflict',
      `${activityPath()}/reject`,
      'CONFLICT',
      'A REJECTED record cannot become REJECTED',
    ),
  )
  reject(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RejectEconomicActivityDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<EconomicActivityResponseDto> {
    return this.service.reject(id, dto, { reviewerId: user.id });
  }
}
