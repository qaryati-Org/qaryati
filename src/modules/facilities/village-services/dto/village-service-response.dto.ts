import { ApiProperty } from '@nestjs/swagger';
import { VerificationStatus } from '../../../source';
import { VillageService as VillageServiceEntity } from '../entities/village-service.entity';
import { ServiceAvailability } from '../enums/service-availability.enum';
import { VillageServiceType } from '../enums/village-service-type.enum';

export interface VillageServiceSourceData {
  id: string;
  title: string;
  type: string;
  author: string | null;
  url: string | null;
  year: number | null;
}

export class VillageServiceSourceDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  type!: string;

  @ApiProperty({ nullable: true, type: String })
  author!: string | null;

  @ApiProperty({ nullable: true, type: String })
  url!: string | null;

  @ApiProperty({ nullable: true, type: Number })
  year!: number | null;

  static from(source: VillageServiceSourceData): VillageServiceSourceDto {
    return {
      id: source.id,
      title: source.title,
      type: source.type,
      author: source.author,
      url: source.url,
      year: source.year,
    };
  }
}

export class VillageServiceResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  villageId!: string;

  @ApiProperty({ format: 'uuid' })
  sourceId!: string;

  @ApiProperty({ type: VillageServiceSourceDto })
  source!: VillageServiceSourceDto;

  @ApiProperty({ enum: VillageServiceType })
  serviceType!: VillageServiceType;

  @ApiProperty({ enum: ServiceAvailability })
  availability!: ServiceAvailability;

  @ApiProperty({ nullable: true, type: String, maxLength: 100 })
  coverage!: string | null;

  @ApiProperty({ nullable: true, type: String, maxLength: 100 })
  quality!: string | null;

  @ApiProperty({ nullable: true, type: String })
  description!: string | null;

  @ApiProperty({ enum: VerificationStatus })
  status!: VerificationStatus;

  @ApiProperty({ nullable: true, type: Date })
  reviewedAt!: Date | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  reviewedById!: string | null;

  @ApiProperty({ nullable: true, type: String })
  reviewNote!: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  static from(
    villageService: VillageServiceEntity,
    source: VillageServiceSourceData,
  ): VillageServiceResponseDto {
    return {
      id: villageService.id,
      villageId: villageService.villageId,
      sourceId: villageService.sourceId,
      source: VillageServiceSourceDto.from(source),
      serviceType: villageService.serviceType,
      availability: villageService.availability,
      coverage: villageService.coverage,
      quality: villageService.quality,
      description: villageService.description,
      status: villageService.status,
      reviewedAt: villageService.reviewedAt,
      reviewedById: villageService.reviewedById,
      reviewNote: villageService.reviewNote,
      createdAt: villageService.createdAt,
      updatedAt: villageService.updatedAt,
    };
  }
}
