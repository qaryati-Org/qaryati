import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SourceModule } from '../source';
import { VillageModule } from '../village/village.module';
import { EconomicActivity } from './entities/economic-activity.entity';
import { EconomicStatistic } from './entities/economic-statistic.entity';
import { EconomicActivityService } from './economic-activity.service';
import { EconomicStatisticService } from './economic-statistic.service';
import { EconomicActivityController } from './economic-activity.controller';
import { EconomicStatisticController } from './economic-statistic.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([EconomicActivity, EconomicStatistic]),
    VillageModule,
    SourceModule,
  ],
  controllers: [EconomicActivityController, EconomicStatisticController],
  providers: [EconomicActivityService, EconomicStatisticService],
  exports: [EconomicActivityService, EconomicStatisticService],
})
export class EconomyModule {}
