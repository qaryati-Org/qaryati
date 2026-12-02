import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Facility } from './facilities/entities/facility.entity';
import { VillageService } from './village-services/entities/village-service.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Facility, VillageService])],
})
export class FacilitiesModule {}
