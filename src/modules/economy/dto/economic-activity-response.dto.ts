import { ApiProperty } from '@nestjs/swagger';
import { VerificationStatus } from '../../source';
import { EconomicActivity } from '../entities/economic-activity.entity';
import { EconomicActivityCategory } from '../enums/economic-activity-category.enum';

export class EconomicActivityResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  villageId!: string;

  @ApiProperty({ format: 'uuid' })
  sourceId!: string;

  @ApiProperty({ maxLength: 150 })
  name!: string;

  @ApiProperty({ enum: EconomicActivityCategory })
  category!: EconomicActivityCategory;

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

  static from(activity: EconomicActivity): EconomicActivityResponseDto {
    return {
      id: activity.id,
      villageId: activity.villageId,
      sourceId: activity.sourceId,
      name: activity.name,
      category: activity.category,
      description: activity.description,
      status: activity.status,
      reviewedAt: activity.reviewedAt,
      reviewedById: activity.reviewedById,
      reviewNote: activity.reviewNote,
      createdAt: activity.createdAt,
      updatedAt: activity.updatedAt,
    };
  }
}
