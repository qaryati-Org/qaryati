import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { ApiAuthErrors, apiErrorExample, Role, Roles } from '../auth';
import { VillageResponseDto } from '../village/dto/village-response.dto';
import { NearbyVillagesQueryDto } from './dto/nearby-villages-query.dto';
import { NearbyVillagesResponseDto } from './dto/nearby-village-response.dto';
import { GeographyService } from './geography.service';

const EXAMPLE_VILLAGE_ID = '00000000-0000-4000-8000-000000000001';
const GEOCODE_PATH = `/api/v1/geography/villages/${EXAMPLE_VILLAGE_ID}/geocode`;
const NEARBY_PATH = `/api/v1/geography/villages/${EXAMPLE_VILLAGE_ID}/nearby`;

@ApiTags('geography')
@Controller('geography')
export class GeographyController {
  constructor(private readonly geographyService: GeographyService) {}

  @Post('villages/:id/geocode')
  @Roles(Role.EDITOR, Role.ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Geocode a village and save its coordinates' })
  @ApiParam({ name: 'id', type: String, description: 'Village UUID' })
  @ApiOkResponse({ type: VillageResponseDto })
  @ApiAuthErrors(GEOCODE_PATH, 'EDITOR or ADMIN')
  @ApiBadRequestResponse(
    apiErrorExample(
      'Invalid village ID',
      '/api/v1/geography/villages/not-a-uuid/geocode',
      'BAD_REQUEST',
      'Validation failed (uuid is expected)',
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Village not found',
      GEOCODE_PATH,
      'NOT_FOUND',
      `Village ${EXAMPLE_VILLAGE_ID} not found`,
    ),
  )
  @ApiConflictResponse(
    apiErrorExample(
      'Village already has coordinates',
      GEOCODE_PATH,
      'CONFLICT',
      `Village ${EXAMPLE_VILLAGE_ID} already has coordinates`,
    ),
  )
  @ApiUnprocessableEntityResponse(
    apiErrorExample(
      'No location could be resolved for the village',
      GEOCODE_PATH,
      'UNPROCESSABLE_ENTITY',
      `No location could be resolved for village ${EXAMPLE_VILLAGE_ID}`,
    ),
  )
  geocodeVillage(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<VillageResponseDto> {
    return this.geographyService.geocodeVillage(id);
  }

  @Get('villages/:id/nearby')
  @ApiOperation({
    summary: 'Find villages within a radius of a reference village',
  })
  @ApiParam({ name: 'id', type: String, description: 'Reference village UUID' })
  @ApiQuery({
    name: 'radius',
    required: false,
    type: Number,
    default: 10,
    minimum: 0,
    exclusiveMinimum: true,
    maximum: 100,
    description: 'Search radius in kilometers; must be greater than zero',
  })
  @ApiOkResponse({ type: NearbyVillagesResponseDto })
  @ApiBadRequestResponse(
    apiErrorExample(
      'Invalid reference village ID or radius',
      '/api/v1/geography/villages/not-a-uuid/nearby',
      'BAD_REQUEST',
      'Validation failed (uuid is expected)',
    ),
  )
  @ApiNotFoundResponse(
    apiErrorExample(
      'Reference village not found',
      NEARBY_PATH,
      'NOT_FOUND',
      `Village ${EXAMPLE_VILLAGE_ID} not found`,
    ),
  )
  @ApiUnprocessableEntityResponse(
    apiErrorExample(
      'Reference village does not have stored coordinates',
      NEARBY_PATH,
      'UNPROCESSABLE_ENTITY',
      `Village ${EXAMPLE_VILLAGE_ID} does not have stored coordinates`,
    ),
  )
  findNearbyVillages(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: NearbyVillagesQueryDto,
  ): Promise<NearbyVillagesResponseDto> {
    return this.geographyService.findNearbyVillages(id, query);
  }
}
