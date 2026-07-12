import { PublicApplicantKind, PublicProductType } from '../database/enums';
import {
  ageInYears,
  ApplicationFacts,
  splitFullName,
  StageEligibility,
  validateApplication,
} from './intake-validation';

const NOW = new Date('2026-07-03T12:00:00.000Z');

function facts(overrides: Partial<ApplicationFacts> = {}): ApplicationFacts {
  return {
    productType: PublicProductType.LEARNER,
    applicantKind: PublicApplicantKind.INDIVIDUAL,
    fullName: 'Jane Wanjiku Kamau',
    nationalId: '12345678',
    gender: 'female',
    dateOfBirth: '2000-01-15',
    nationality: 'Kenyan',
    county: 'Nairobi',
    email: 'jane@example.com',
    phone: '0712345678',
    branchId: 'branch-1',
    drivingCategoryId: 'cat-1',
    drivingStageId: 'stage-1',
    studyModeId: 'mode-1',
    currentStage: null,
    yearsOfExperience: null,
    previousDriving: false,
    previousDrivingDescription: null,
    impaired: false,
    disabilityDescription: null,
    contactCount: 1,
    ...overrides,
  };
}

const stage = (overrides: Partial<StageEligibility> = {}): StageEligibility => ({
  ageLimitYears: null,
  requiredExperienceYears: null,
  prerequisiteStageCode: null,
  ...overrides,
});

describe('splitFullName (R26)', () => {
  it('last word becomes the surname, everything before it the other names', () => {
    expect(splitFullName('Jane Wanjiku Kamau')).toEqual({
      surname: 'Kamau',
      otherNames: 'Jane Wanjiku',
    });
  });

  it('a single word is other names with a blank surname', () => {
    expect(splitFullName('Jane')).toEqual({ surname: '', otherNames: 'Jane' });
  });

  it('collapses irregular whitespace', () => {
    expect(splitFullName('  Jane   Kamau ')).toEqual({ surname: 'Kamau', otherNames: 'Jane' });
  });
});

describe('ageInYears', () => {
  it('counts whole calendar years', () => {
    expect(ageInYears('2008-07-03', NOW)).toBe(18);
    expect(ageInYears('2008-07-04', NOW)).toBe(17);
  });

  it('returns null for garbage input', () => {
    expect(ageInYears('not-a-date', NOW)).toBeNull();
  });
});

describe('validateApplication', () => {
  it('accepts a complete learner application', () => {
    expect(validateApplication(facts(), stage({ ageLimitYears: 18 }), NOW)).toEqual([]);
  });

  it('R19: rejects an applicant younger than the stage age limit', () => {
    const errors = validateApplication(
      facts({ dateOfBirth: '2010-01-01' }),
      stage({ ageLimitYears: 18 }),
      NOW,
    );
    expect(errors).toContain('applicant must be at least 18 years old for the selected stage');
  });

  it('R20: requires current stage when the stage has prerequisites', () => {
    const errors = validateApplication(
      facts(),
      stage({ prerequisiteStageCode: 'B-BEG' }),
      NOW,
    );
    expect(errors).toContain('current_stage is required — the selected stage has prerequisites');
  });

  it('R21: requires years of experience when the stage demands experience', () => {
    const errors = validateApplication(
      facts(),
      stage({ requiredExperienceYears: 1 }),
      NOW,
    );
    expect(errors).toContain('years_of_experience is required for the selected stage');
  });

  it('R22: requires disability description when impaired', () => {
    const errors = validateApplication(facts({ impaired: true }), stage(), NOW);
    expect(errors).toContain('disability_description is required when impaired is yes');
  });

  it('R23: requires previous driving description when previous driving is yes', () => {
    const errors = validateApplication(facts({ previousDriving: true }), stage(), NOW);
    expect(errors).toContain(
      'previous_driving_description is required when previous_driving is yes',
    );
  });

  it('R24/R25: learner needs a first contact and a schedule', () => {
    const errors = validateApplication(
      facts({ contactCount: 0, studyModeId: null }),
      stage(),
      NOW,
    );
    expect(errors).toContain('at least one emergency contact is required');
    expect(errors).toContain('study_mode_id (schedule) is required');
  });

  it('R53: refresher does not demand contacts, schedule, or date of birth', () => {
    const errors = validateApplication(
      facts({
        productType: PublicProductType.REFRESHER,
        contactCount: 0,
        studyModeId: null,
        dateOfBirth: null,
        previousDriving: null,
        impaired: null,
      }),
      stage(),
      NOW,
    );
    expect(errors).toEqual([]);
  });

  it('R59: assessment requires postal address fields', () => {
    const errors = validateApplication(
      facts({
        productType: PublicProductType.ASSESSMENT,
        contactCount: 0,
        studyModeId: null,
      }),
      stage(),
      NOW,
    );
    expect(errors).toContain('address_box is required for assessment');
    expect(errors).toContain('address_town is required for assessment');
  });

  it('corporate applications only need the company name', () => {
    const errors = validateApplication(
      facts({
        applicantKind: PublicApplicantKind.CORPORATE,
        productType: PublicProductType.REFRESHER,
        companyName: 'Uzima Logistics Ltd',
        fullName: null,
        contactCount: 0,
      }),
      null,
      NOW,
    );
    expect(errors).toEqual([]);
  });

  it('identity requires national id or passport', () => {
    const errors = validateApplication(facts({ nationalId: null }), stage(), NOW);
    expect(errors).toContain('national_id or passport_no is required');
    expect(
      validateApplication(facts({ nationalId: null, passportNo: 'A123456' }), stage(), NOW),
    ).toEqual([]);
  });
});
