import { ApiProperty } from '@nestjs/swagger';
import { VerificationStatus } from '../../../source';
import { Facility } from '../entities/facility.entity';
import { FacilityType } from '../enums/facility-type.enum';

export interface FacilitySourceData {
  id: string;
  title: string;
  type: string;
  author: string | null;
  url: string | null;
  year: number | null;
}

export class FacilitySourceDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ description: 'Source type' })
  type!: string;

  @ApiProperty({ nullable: true, type: String })
  author!: string | null;

  @ApiProperty({ nullable: true, type: String })
  url!: string | null;

  @ApiProperty({
    nullable: true,
    type: Number,
    description: 'Publication year',
  })
  year!: number | null;

  static from(source: FacilitySourceData): FacilitySourceDto {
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

export class FacilityResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  villageId!: string;

  @ApiProperty({ format: 'uuid' })
  sourceId!: string;

  @ApiProperty({ type: FacilitySourceDto })
  source!: FacilitySourceDto;

  @ApiProperty({ maxLength: 150 })
  name!: string;

  @ApiProperty({ enum: FacilityType })
  type!: FacilityType;

  @ApiProperty({ nullable: true, type: String })
  description!: string | null;

  @ApiProperty({ nullable: true, type: String })
  address!: string | null;

  @ApiProperty({ nullable: true, type: Number, minimum: -90, maximum: 90 })
  latitude!: number | null;

  @ApiProperty({ nullable: true, type: Number, minimum: -180, maximum: 180 })
  longitude!: number | null;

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
    facility: Facility,
    source: FacilitySourceData,
  ): FacilityResponseDto {
    return {
      id: facility.id,
      villageId: facility.villageId,
      sourceId: facility.sourceId,
      source: FacilitySourceDto.from(source),
      name: facility.name,
      type: facility.type,
      description: facility.description,
      address: facility.address,
      latitude: facility.latitude,
      longitude: facility.longitude,
      status: facility.status,
      reviewedAt: facility.reviewedAt,
      reviewedById: facility.reviewedById,
      reviewNote: facility.reviewNote,
      createdAt: facility.createdAt,
      updatedAt: facility.updatedAt,
    };
  }
}
