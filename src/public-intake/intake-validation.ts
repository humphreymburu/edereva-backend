import { PublicApplicantKind, PublicProductType } from '../database/enums';

// Server-side application rules from docs/Edereva2-requirements.md §3.3/§3.7/§3.8.
// Pure functions: the service resolves the stage row, this module judges the
// payload. Every violation is returned (not just the first) so the frontend
// can render a full error summary.

export interface StageEligibility {
  ageLimitYears: number | null;
  requiredExperienceYears: number | null;
  prerequisiteStageCode: string | null;
}

export interface ApplicationFacts {
  productType: PublicProductType;
  applicantKind: PublicApplicantKind;
  fullName?: string | null;
  nationalId?: string | null;
  passportNo?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  nationality?: string | null;
  county?: string | null;
  email?: string | null;
  phone?: string | null;
  branchId?: string | null;
  drivingCategoryId?: string | null;
  drivingStageId?: string | null;
  studyModeId?: string | null;
  currentStage?: string | null;
  yearsOfExperience?: number | null;
  previousDriving?: boolean | null;
  previousDrivingDescription?: string | null;
  impaired?: boolean | null;
  disabilityDescription?: string | null;
  addressBox?: string | null;
  addressTown?: string | null;
  contactCount: number;
  companyName?: string | null;
}

// R26 — last word is the surname, everything before it the other names; a
// single word is other names with a blank surname.
export function splitFullName(fullName: string): { surname: string; otherNames: string } {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return { surname: '', otherNames: words[0] ?? '' };
  return { surname: words[words.length - 1], otherNames: words.slice(0, -1).join(' ') };
}

// Whole calendar years between dob and `at` (no day-count approximations).
export function ageInYears(dobIso: string, at: Date = new Date()): number | null {
  const dob = new Date(dobIso);
  if (Number.isNaN(dob.getTime())) return null;
  let age = at.getFullYear() - dob.getFullYear();
  const hadBirthday =
    at.getMonth() > dob.getMonth() ||
    (at.getMonth() === dob.getMonth() && at.getDate() >= dob.getDate());
  if (!hadBirthday) age -= 1;
  return age;
}

const has = (v: unknown): boolean =>
  v !== null && v !== undefined && String(v).trim() !== '';

export function validateApplication(
  facts: ApplicationFacts,
  stage: StageEligibility | null,
  now: Date = new Date(),
): string[] {
  const errors: string[] = [];
  const { productType, applicantKind } = facts;
  const individual = applicantKind === PublicApplicantKind.INDIVIDUAL;

  if (!individual) {
    // Corporate batches carry drivers, not one applicant (R55–R57).
    if (!has(facts.companyName)) errors.push('company_name is required for corporate applications');
    return errors;
  }

  // Required fields shared by every individual product (R18, R53, R59).
  const required: Array<[keyof ApplicationFacts, string]> = [
    ['fullName', 'full_name is required'],
    ['gender', 'gender is required'],
    ['nationality', 'nationality is required'],
    ['county', 'county is required'],
    ['email', 'email is required'],
    ['phone', 'phone is required'],
    ['branchId', 'branch_id is required'],
    ['drivingCategoryId', 'driving_category_id is required'],
    ['drivingStageId', 'driving_stage_id is required'],
  ];
  for (const [key, message] of required) {
    if (!has(facts[key])) errors.push(message);
  }
  if (!has(facts.nationalId) && !has(facts.passportNo)) {
    errors.push('national_id or passport_no is required');
  }

  const learnerLike =
    productType === PublicProductType.LEARNER || productType === PublicProductType.PREMIER;

  if (learnerLike) {
    // R18 — date of birth; R24 — first emergency contact; R25 — schedule.
    if (!has(facts.dateOfBirth)) errors.push('date_of_birth is required');
    if (facts.contactCount < 1) errors.push('at least one emergency contact is required');
    if (!has(facts.studyModeId)) errors.push('study_mode_id (schedule) is required');
    if (facts.previousDriving === null || facts.previousDriving === undefined) {
      errors.push('previous_driving is required');
    }
    if (facts.impaired === null || facts.impaired === undefined) {
      errors.push('impaired is required');
    }
  }

  if (productType === PublicProductType.ASSESSMENT) {
    // R59 — assessment additionally collects a postal address.
    if (!has(facts.addressBox)) errors.push('address_box is required for assessment');
    if (!has(facts.addressTown)) errors.push('address_town is required for assessment');
  }

  // Stage-driven eligibility (R19–R21).
  if (stage) {
    if (stage.ageLimitYears != null && has(facts.dateOfBirth)) {
      const age = ageInYears(facts.dateOfBirth as string, now);
      if (age === null) {
        errors.push('date_of_birth is not a valid date');
      } else if (age < stage.ageLimitYears) {
        errors.push(
          `applicant must be at least ${stage.ageLimitYears} years old for the selected stage`,
        );
      }
    }
    if (has(stage.prerequisiteStageCode) && !has(facts.currentStage)) {
      errors.push('current_stage is required — the selected stage has prerequisites');
    }
    if (
      (stage.requiredExperienceYears ?? 0) > 0 &&
      facts.yearsOfExperience === null // undefined normalized by caller
    ) {
      errors.push('years_of_experience is required for the selected stage');
    }
  }

  // Conditional descriptions (R22, R23).
  if (facts.impaired === true && !has(facts.disabilityDescription)) {
    errors.push('disability_description is required when impaired is yes');
  }
  if (facts.previousDriving === true && !has(facts.previousDrivingDescription)) {
    errors.push('previous_driving_description is required when previous_driving is yes');
  }

  return errors;
}
