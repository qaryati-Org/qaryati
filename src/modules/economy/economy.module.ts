import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EconomicActivity } from './entities/economic-activity.entity';
import { EconomicStatistic } from './entities/economic-statistic.entity';

@Module({
  imports: [TypeOrmModule.forFeature([EconomicActivity, EconomicStatistic])],
})
export class EconomyModule {}
