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
import { CreateCulturalTraitDto } from './dto/create-cultural-trait.dto';
import { CulturalTraitQueryDto } from './dto/cultural-trait-query.dto';
import { CulturalTraitResponseDto } from './dto/cultural-trait-response.dto';
import { RejectCulturalTraitDto } from './dto/reject-cultural-trait.dto';
import { UpdateCulturalTraitDto } from './dto/update-cultural-trait.dto';
import { VerifyCulturalTraitDto } from './dto/verify-cultural-trait.dto';
import { CulturalTraitService } from './cultural-trait.service';

const VILLAGE_ID = 'dcb3e6f5-5918-4f90-a821-452873eb79ff';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000001';
const VILLAGE_PATH = `/api/v1/villages/${VILLAGE_ID}`;
const CULTURAL_TRAITS_PATH = `${VILLAGE_PATH}/cultural-traits`;
const CULTURAL_TRAIT_PATH = `${CULTURAL_TRAITS_PATH}/${UNKNOWN_ID}`;
const validationError = (path: string, description: string) =>
  apiErrorExample(
    description,
    path,
    'VALIDATION_ERROR',
    'Request validation failed',
  );
const invalidIdError = (path: string) =>
  apiErrorExample(
    'Invalid village or cultural trait ID',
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
const culturalTraitNotFoundError = (path: string) =>
  apiErrorExample(
    'Cultural trait not found',
    path,
    'NOT_FOUND',
    `Cultural trait ${UNKNOWN_ID} not found for village ${VILLAGE_ID}`,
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
    'Authentication required for PENDING or REJECTED cultural traits',
    path,
    'UNAUTHORIZED',
    'Authentication required',
  );
const forbiddenViewError = (path: string) =>
  apiErrorExample(
    'VIEWER role cannot view PENDING or REJECTED cultural traits',
    path,
    'FORBIDDEN',
    'Your role is not allowed to view unverified cultural traits',
  );

@ApiTags('cultural-traits')
@Controller('villages/:villageId/cultural-traits')
export class CulturalTraitController {
  constructor(private readonly culturalTraitService: CulturalTraitService) {}

  @Get()
  @ApiSecurity({})
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'List cultural traits for a village',
    description:
      'Defaults to VERIFIED cultural traits, which are public. ' +
      'PENDING and REJECTED filters require an EDITOR, VERIFIER, or ADMIN access token.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiExtraModels(CulturalTraitResponseDto)
  @ApiOkResponse({
    description: 'Paginated cultural traits returned',
    schema: {
      type: 'object',
      required: ['data', 'meta'],
      properties: {
        data: {
          type: 'array',
          items: { $ref: getSchemaPath(CulturalTraitResponseDto) },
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
    validationError(
      `${CULTURAL_TRAITS_PATH}?page=0`,
      'Invalid query parameters',
    ),
  )
  @ApiUnauthorizedResponse(unauthorizedError(CULTURAL_TRAITS_PATH))
  @ApiForbiddenResponse(forbiddenViewError(CULTURAL_TRAITS_PATH))
  @ApiNotFoundResponse(
    villageNotFoundError(`/api/v1/villages/${UNKNOWN_ID}/cultural-traits`),
  )
  list(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Query() query: CulturalTraitQueryDto,
    @CurrentUser() user?: AuthenticatedUser,
  ): Promise<Paginated<CulturalTraitResponseDto>> {
    return this.culturalTraitService.list(villageId, query, user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a verified cultural trait' })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Cultural Trait UUID' })
  @ApiOkResponse({ type: CulturalTraitResponseDto })
  @ApiBadRequestResponse(invalidIdError(`${CULTURAL_TRAITS_PATH}/abc`))
  @ApiNotFoundResponse(culturalTraitNotFoundError(CULTURAL_TRAIT_PATH))
  findOne(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<CulturalTraitResponseDto> {
    return this.culturalTraitService.findOne(villageId, id);
  }

  @Post()
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Create a cultural trait',
    description: 'New cultural traits always start with PENDING status.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiCreatedResponse({ type: CulturalTraitResponseDto })
  @ApiBadRequestResponse(
    validationError(CULTURAL_TRAITS_PATH, 'Invalid cultural trait data'),
  )
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      CULTURAL_TRAITS_PATH,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'EDITOR or ADMIN role required',
      CULTURAL_TRAITS_PATH,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(
    villageNotFoundError(`/api/v1/villages/${UNKNOWN_ID}/cultural-traits`),
  )
  @ApiUnprocessableEntityResponse(sourceNotFoundError(CULTURAL_TRAITS_PATH))
  create(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Body() dto: CreateCulturalTraitDto,
  ): Promise<CulturalTraitResponseDto> {
    return this.culturalTraitService.create(villageId, dto);
  }

  @Patch(':id')
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({
    summary: 'Update a pending cultural trait',
    description: 'Only PENDING cultural traits can be edited.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Cultural Trait UUID' })
  @ApiOkResponse({ type: CulturalTraitResponseDto })
  @ApiBadRequestResponse(
    validationError(CULTURAL_TRAIT_PATH, 'Invalid cultural trait data'),
  )
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      CULTURAL_TRAIT_PATH,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'EDITOR or ADMIN role required',
      CULTURAL_TRAIT_PATH,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(culturalTraitNotFoundError(CULTURAL_TRAIT_PATH))
  @ApiConflictResponse(
    apiErrorExample(
      'Only PENDING cultural traits can be edited',
      CULTURAL_TRAIT_PATH,
      'CONFLICT',
      'Only PENDING cultural traits can be updated',
    ),
  )
  @ApiUnprocessableEntityResponse(sourceNotFoundError(CULTURAL_TRAIT_PATH))
  update(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateCulturalTraitDto,
  ): Promise<CulturalTraitResponseDto> {
    return this.culturalTraitService.update(villageId, id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a pending or rejected cultural trait',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Cultural Trait UUID' })
  @ApiNoContentResponse({ description: 'Cultural trait deleted' })
  @ApiBadRequestResponse(invalidIdError(`${CULTURAL_TRAITS_PATH}/abc`))
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      CULTURAL_TRAIT_PATH,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'ADMIN role required',
      CULTURAL_TRAIT_PATH,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(culturalTraitNotFoundError(CULTURAL_TRAIT_PATH))
  @ApiConflictResponse(
    apiErrorExample(
      'VERIFIED cultural traits cannot be deleted',
      CULTURAL_TRAIT_PATH,
      'CONFLICT',
      'VERIFIED cultural traits cannot be deleted',
    ),
  )
  remove(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.culturalTraitService.remove(villageId, id);
  }

  @Post(':id/verify')
  @Roles(Role.VERIFIER, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify a cultural trait',
    description:
      'Requires a VERIFIER or ADMIN access token. The reviewer is the caller.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Cultural Trait UUID' })
  @ApiOkResponse({ type: CulturalTraitResponseDto })
  @ApiBadRequestResponse(
    validationError(`${CULTURAL_TRAIT_PATH}/verify`, 'Invalid review note'),
  )
  @ApiUnauthorizedResponse(unauthorizedError(`${CULTURAL_TRAIT_PATH}/verify`))
  @ApiForbiddenResponse(
    apiErrorExample(
      'Reviewer role is not permitted',
      `${CULTURAL_TRAIT_PATH}/verify`,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(
    culturalTraitNotFoundError(`${CULTURAL_TRAIT_PATH}/verify`),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'The cultural trait cannot transition to VERIFIED',
      `${CULTURAL_TRAIT_PATH}/verify`,
      'CONFLICT',
      'A REJECTED record cannot become VERIFIED',
    ),
  )
  verify(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: VerifyCulturalTraitDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<CulturalTraitResponseDto> {
    return this.culturalTraitService.verify(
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
    summary: 'Reject a cultural trait',
    description:
      'Requires a VERIFIER or ADMIN access token. The reviewer is the caller.',
  })
  @ApiParam({ name: 'villageId', type: String, description: 'Village UUID' })
  @ApiParam({ name: 'id', type: String, description: 'Cultural Trait UUID' })
  @ApiOkResponse({ type: CulturalTraitResponseDto })
  @ApiBadRequestResponse(
    validationError(`${CULTURAL_TRAIT_PATH}/reject`, 'Invalid rejection note'),
  )
  @ApiUnauthorizedResponse(unauthorizedError(`${CULTURAL_TRAIT_PATH}/reject`))
  @ApiForbiddenResponse(
    apiErrorExample(
      'Reviewer role is not permitted',
      `${CULTURAL_TRAIT_PATH}/reject`,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(
    culturalTraitNotFoundError(`${CULTURAL_TRAIT_PATH}/reject`),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'The cultural trait cannot transition to REJECTED',
      `${CULTURAL_TRAIT_PATH}/reject`,
      'CONFLICT',
      'A REJECTED record cannot become REJECTED',
    ),
  )
  reject(
    @Param('villageId', new ParseUUIDPipe()) villageId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RejectCulturalTraitDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<CulturalTraitResponseDto> {
    return this.culturalTraitService.reject(
      villageId,
      id,
      { reviewerId: user.id },
      dto,
    );
  }
}
