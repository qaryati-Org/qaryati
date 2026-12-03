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
import { CreateLandmarkDto } from './dto/create-landmark.dto';
import { LandmarkQueryDto } from './dto/landmark-query.dto';
import { LandmarkResponseDto } from './dto/landmark-response.dto';
import { RejectLandmarkDto } from './dto/reject-landmark.dto';
import { UpdateLandmarkDto } from './dto/update-landmark.dto';
import { VerifyLandmarkDto } from './dto/verify-landmark.dto';
import { LandmarkService } from './landmark.service';

const VILLAGE_ID = 'dcb3e6f5-5918-4f90-a821-452873eb79ff';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000001';
const VILLAGE_PATH = `/api/v1/villages/${VILLAGE_ID}`;
const LANDMARKS_PATH = `${VILLAGE_PATH}/landmarks`;
const LANDMARK_PATH = `${LANDMARKS_PATH}/${UNKNOWN_ID}`;
const validationError = (path: string, description: string) =>
  apiErrorExample(
    description,
    path,
    'VALIDATION_ERROR',
    'Request validation failed',
  );
const invalidIdError = (path: string) =>
  apiErrorExample(
    'Invalid village or landmark ID',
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
const landmarkNotFoundError = (path: string) =>
  apiErrorExample(
    'Landmark not found',
    path,
    'NOT_FOUND',
    `Landmark ${UNKNOWN_ID} not found for village ${VILLAGE_ID}`,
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
    'Authentication required for PENDING or REJECTED landmarks',
    path,
    'UNAUTHORIZED',
    'Authentication required',
  );
const forbiddenViewError = (path: string) =>
  apiErrorExample(
    'VIEWER role cannot view PENDING or REJECTED landmarks',
    path,
    'FORBIDDEN',
    'Your role is not allowed to view unverified landmarks',
  );

@ApiTags('landmarks')
@Controller('villages/:villageId/landmarks')
export class LandmarkController {
  constructor(private readonly landmarkService: LandmarkService) {}

  @Get()
  @ApiSecurity({})
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List landmarks for a village',
    description:
      'Defaults to VERIFIED landmarks, which are public. ' +
      'PENDING and REJECTED filters require an EDITOR, VERIFIER, or ADMIN access token.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiExtraModels(LandmarkResponseDto)
  @ApiOkResponse({
    description: 'Paginated landmarks returned',
    schema: {
      type: 'object',
      required: ['data', 'meta'],
      properties: {
        data: {
          type: 'array',
          items: { $ref: getSchemaPath(LandmarkResponseDto) },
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
    validationError(`${LANDMARKS_PATH}?page=0`, 'Invalid query parameters'),
  )
  @ApiUnauthorizedResponse(unauthorizedError(LANDMARKS_PATH))
  @ApiForbiddenResponse(forbiddenViewError(LANDMARKS_PATH))
  @ApiNotFoundResponse(
    villageNotFoundError(`/api/v1/villages/${UNKNOWN_ID}/landmarks`),
  )
  list(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Query() query: LandmarkQueryDto,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<Paginated<LandmarkResponseDto>> {
    return this.landmarkService.list(villageId, query, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a verified landmark' })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Landmark UUID' })
  @ApiOkResponse({ type: LandmarkResponseDto })
  @ApiBadRequestResponse(invalidIdError(`${LANDMARKS_PATH}/abc`))
  @ApiNotFoundResponse(landmarkNotFoundError(LANDMARK_PATH))
  findOne(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<LandmarkResponseDto> {
    return this.landmarkService.findOne(villageId, id);
  }

  @Post()
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Create a landmark',
    description: 'New landmarks always start with PENDING status.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiCreatedResponse({ type: LandmarkResponseDto })
  @ApiBadRequestResponse(
    validationError(LANDMARKS_PATH, 'Invalid landmark data'),
  )
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      LANDMARKS_PATH,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'EDITOR or ADMIN role required',
      LANDMARKS_PATH,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(
    villageNotFoundError(`/api/v1/villages/${UNKNOWN_ID}/landmarks`),
  )
  @ApiUnprocessableEntityResponse(sourceNotFoundError(LANDMARKS_PATH))
  create(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Body() dto: CreateLandmarkDto,
  ): Promise<LandmarkResponseDto> {
    return this.landmarkService.create(villageId, dto);
  }

  @Patch(':id')
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Update a pending landmark',
    description: 'Only PENDING landmarks can be edited.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Landmark UUID' })
  @ApiOkResponse({ type: LandmarkResponseDto })
  @ApiBadRequestResponse(
    validationError(LANDMARK_PATH, 'Invalid landmark data'),
  )
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      LANDMARK_PATH,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'EDITOR or ADMIN role required',
      LANDMARK_PATH,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(landmarkNotFoundError(LANDMARK_PATH))
  @ApiConflictResponse(
    apiErrorExample(
      'Only PENDING landmarks can be edited',
      LANDMARK_PATH,
      'CONFLICT',
      'Only PENDING landmarks can be updated',
    ),
  )
  @ApiUnprocessableEntityResponse(sourceNotFoundError(LANDMARK_PATH))
  update(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateLandmarkDto,
  ): Promise<LandmarkResponseDto> {
    return this.landmarkService.update(villageId, id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a pending or rejected landmark' })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Landmark UUID' })
  @ApiNoContentResponse({ description: 'Landmark deleted' })
  @ApiBadRequestResponse(invalidIdError(`${LANDMARKS_PATH}/abc`))
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      LANDMARK_PATH,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'ADMIN role required',
      LANDMARK_PATH,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(landmarkNotFoundError(LANDMARK_PATH))
  @ApiConflictResponse(
    apiErrorExample(
      'VERIFIED landmarks cannot be deleted',
      LANDMARK_PATH,
      'CONFLICT',
      'VERIFIED landmarks cannot be deleted',
    ),
  )
  remove(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.landmarkService.remove(villageId, id);
  }

  @Post(':id/verify')
  @Roles(Role.VERIFIER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify a landmark',
    description:
      'Requires a VERIFIER or ADMIN access token. The reviewer is the caller.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Landmark UUID' })
  @ApiOkResponse({ type: LandmarkResponseDto })
  @ApiBadRequestResponse(
    validationError(`${LANDMARK_PATH}/verify`, 'Invalid review note'),
  )
  @ApiUnauthorizedResponse(unauthorizedError(`${LANDMARK_PATH}/verify`))
  @ApiForbiddenResponse(
    apiErrorExample(
      'Reviewer role is not permitted',
      `${LANDMARK_PATH}/verify`,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(landmarkNotFoundError(`${LANDMARK_PATH}/verify`))
  @ApiConflictResponse(
    apiErrorExample(
      'The landmark cannot transition to VERIFIED',
      `${LANDMARK_PATH}/verify`,
      'CONFLICT',
      'A REJECTED record cannot become VERIFIED',
    ),
  )
  verify(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: VerifyLandmarkDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<LandmarkResponseDto> {
    return this.landmarkService.verify(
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
    summary: 'Reject a landmark',
    description:
      'Requires a VERIFIER or ADMIN access token. The reviewer is the caller.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Landmark UUID' })
  @ApiOkResponse({ type: LandmarkResponseDto })
  @ApiBadRequestResponse(
    validationError(`${LANDMARK_PATH}/reject`, 'Invalid rejection note'),
  )
  @ApiUnauthorizedResponse(unauthorizedError(`${LANDMARK_PATH}/reject`))
  @ApiForbiddenResponse(
    apiErrorExample(
      'Reviewer role is not permitted',
      `${LANDMARK_PATH}/reject`,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(landmarkNotFoundError(`${LANDMARK_PATH}/reject`))
  @ApiConflictResponse(
    apiErrorExample(
      'The landmark cannot transition to REJECTED',
      `${LANDMARK_PATH}/reject`,
      'CONFLICT',
      'A REJECTED record cannot become REJECTED',
    ),
  )
  reject(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RejectLandmarkDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<LandmarkResponseDto> {
    return this.landmarkService.reject(
      villageId,
      id,
      { reviewerId: user.id },
      dto,
    );
  }
}
