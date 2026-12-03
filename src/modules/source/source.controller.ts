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
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Paginated } from '../../common/pagination/paginated';
import { apiErrorExample, Role, Roles } from '../auth';
import { CreateSourceDto } from './dto/create-source.dto';
import { SourceQueryDto } from './dto/source-query.dto';
import { SourceResponseDto } from './dto/source-response.dto';
import { UpdateSourceDto } from './dto/update-source.dto';
import { SourceService } from './source.service';

const SOURCES = '/api/v1/sources';
const EXAMPLE_SOURCE_ID = '00000000-0000-4000-8000-000000000001';
const sourcePath = (id = EXAMPLE_SOURCE_ID) => `${SOURCES}/${id}`;

const validationError = (path: string) =>
  apiErrorExample(
    'Invalid source data or query parameters',
    path,
    'VALIDATION_ERROR',
    'Request validation failed',
  );
const invalidIdError = (path: string) =>
  apiErrorExample(
    'Invalid source ID',
    path,
    'BAD_REQUEST',
    'Validation failed (uuid is expected)',
  );
const sourceNotFoundError = (path: string) =>
  apiErrorExample(
    'Source not found',
    path,
    'NOT_FOUND',
    `Source ${EXAMPLE_SOURCE_ID} not found`,
  );

// Write endpoints declare permitted roles with @Roles; the global auth guards enforce them.
@ApiTags('sources')
@Controller('sources')
export class SourceController {
  constructor(private readonly sources: SourceService) {}

  @Get()
  @ApiOperation({
    summary: 'List sources with optional filters and pagination',
  })
  @ApiOkResponse({ description: 'Sources returned' })
  @ApiBadRequestResponse(validationError(`${SOURCES}?page=0`))
  findAll(
    @Query() query: SourceQueryDto,
  ): Promise<Paginated<SourceResponseDto>> {
    return this.sources.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a source by ID' })
  @ApiOkResponse({ type: SourceResponseDto })
  @ApiBadRequestResponse(invalidIdError(`${SOURCES}/abc`))
  @ApiNotFoundResponse(sourceNotFoundError(sourcePath()))
  findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<SourceResponseDto> {
    return this.sources.findOne(id);
  }

  @Post()
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({ summary: 'Create a source' })
  @ApiCreatedResponse({ type: SourceResponseDto })
  @ApiBadRequestResponse(validationError(SOURCES))
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      SOURCES,
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'EDITOR or ADMIN role required',
      SOURCES,
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  create(@Body() dto: CreateSourceDto): Promise<SourceResponseDto> {
    return this.sources.create(dto);
  }

  @Patch(':id')
  @Roles(Role.EDITOR, Role.ADMIN)
  @ApiOperation({ summary: 'Update a source' })
  @ApiOkResponse({ type: SourceResponseDto })
  @ApiBadRequestResponse(validationError(sourcePath()))
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      sourcePath(),
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'EDITOR or ADMIN role required',
      sourcePath(),
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(sourceNotFoundError(sourcePath()))
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSourceDto,
  ): Promise<SourceResponseDto> {
    return this.sources.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an unreferenced source' })
  @ApiNoContentResponse({ description: 'Source deleted' })
  @ApiBadRequestResponse(invalidIdError(`${SOURCES}/abc`))
  @ApiUnauthorizedResponse(
    apiErrorExample(
      'Missing or invalid access token',
      sourcePath(),
      'UNAUTHORIZED',
      'Authentication required',
    ),
  )
  @ApiForbiddenResponse(
    apiErrorExample(
      'ADMIN role required',
      sourcePath(),
      'FORBIDDEN',
      'Your role is not allowed to perform this action',
    ),
  )
  @ApiNotFoundResponse(sourceNotFoundError(sourcePath()))
  @ApiConflictResponse(
    apiErrorExample(
      'Source is still referenced',
      sourcePath(),
      'CONFLICT',
      `Source ${EXAMPLE_SOURCE_ID} is still referenced by other records and cannot be deleted`,
    ),
  )
  remove(@Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    return this.sources.remove(id);
  }
}
