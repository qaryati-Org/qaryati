import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SourceModule } from '../source';
import { VillageModule } from '../village/village.module';
import { Facility } from './facilities/entities/facility.entity';
import { FacilitiesService } from './facilities/facilities.service';
import { VillageService } from './village-services/entities/village-service.entity';
import { VillageServicesService } from './village-services/village-services.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Facility, VillageService]),
    SourceModule,
    VillageModule,
  ],
  providers: [FacilitiesService, VillageServicesService],
})
export class FacilitiesModule {}
