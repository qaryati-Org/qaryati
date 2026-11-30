import {
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { EconomicStatisticPeriodType } from '../enums/economic-statistic-period-type.enum';

@ValidatorConstraint({ name: 'economicStatisticPeriodNumber', async: false })
export class EconomicStatisticPeriodNumberConstraint implements ValidatorConstraintInterface {
  validate(
    periodType: EconomicStatisticPeriodType,
    args: ValidationArguments,
  ): boolean {
    const periodNumber = (args.object as { periodNumber?: number | null })
      .periodNumber;
    const requirePeriodNumber =
      !args.constraints || args.constraints[0] !== false;

    if (periodType === EconomicStatisticPeriodType.ANNUAL) {
      return periodNumber === undefined || periodNumber === null;
    }
    if (periodNumber === undefined) {
      return !requirePeriodNumber;
    }
    if (periodNumber === null) {
      return false;
    }
    if (periodType === EconomicStatisticPeriodType.QUARTERLY) {
      return (
        Number.isInteger(periodNumber) && periodNumber >= 1 && periodNumber <= 4
      );
    }
    if (periodType === EconomicStatisticPeriodType.MONTHLY) {
      return (
        Number.isInteger(periodNumber) &&
        periodNumber >= 1 &&
        periodNumber <= 12
      );
    }
    return false;
  }

  defaultMessage(): string {
    return 'periodNumber must be null for ANNUAL, 1-4 for QUARTERLY, or 1-12 for MONTHLY';
  }
}
