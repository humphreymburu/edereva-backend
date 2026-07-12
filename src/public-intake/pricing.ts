import { addKes } from '../common/money.util';
import { PublicProductType } from '../database/enums';

// Fee resolution for a public application. Product-aware, mirroring the
// legacy rules:
//   R30 learner/premier — stage fee (BreakDown) + stage extra charges
//   R32 refresher       — stage fee only, extra charges NOT included
//   R33 assessment      — no fee at all
//
// OPEN PRODUCT QUESTION (do not resolve in code): Edereva2 supported minimum
// deposits per programme stage; the deposit rule for this platform is
// undecided. Until it is, minimumRequired == full fee (conservative path).
// pricing.spec.ts pins this; changing it is a product decision.

export interface StagePricing {
  defaultFeeKes: string | null;
  extraChargesKes: string;
}

export interface CoursePricing {
  defaultFeeKes: string;
}

export function resolveApplicationFee(
  productType: PublicProductType,
  stage: StagePricing | null,
  course: CoursePricing | null,
): { feeKes: string | null; minimumRequiredKes: string | null } {
  if (productType === PublicProductType.ASSESSMENT) {
    return { feeKes: null, minimumRequiredKes: null };
  }
  const includeExtraCharges = productType !== PublicProductType.REFRESHER;

  let feeKes: string | null = null;
  if (stage?.defaultFeeKes != null) {
    feeKes = includeExtraCharges
      ? addKes(stage.defaultFeeKes, stage.extraChargesKes ?? '0.00')
      : stage.defaultFeeKes;
  } else if (course?.defaultFeeKes != null) {
    feeKes = course.defaultFeeKes;
  }
  return { feeKes, minimumRequiredKes: feeKes };
}
