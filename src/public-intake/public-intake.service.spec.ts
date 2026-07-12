import { NotFoundException } from '@nestjs/common';
import {
  PublicApplicantKind,
  PublicEmailStatus,
  PublicProductType,
  PublicRecordStatus,
} from '../database/enums';
import { PublicIntakeService } from './public-intake.service';

describe('PublicIntakeService tenant context', () => {
  function makeApplication(overrides: any = {}) {
    return {
      id: `app-${Math.random().toString(16).slice(2)}`,
      applicationNumber: 'APP-2026-123456',
      productType: PublicProductType.REFRESHER,
      applicantKind: PublicApplicantKind.INDIVIDUAL,
      status: PublicRecordStatus.SUBMITTED,
      feeKes: null,
      minimumRequiredKes: null,
      amountPaidKes: '0.00',
      emailStatus: PublicEmailStatus.NOT_REQUIRED,
      submittedAt: new Date('2026-07-09T08:00:00.000Z'),
      ...overrides,
    };
  }

  function createHarness(initialOrgId = 'org-a') {
    let organizationId = initialOrgId;
    const applications: any[] = [];
    const enquiriesRepo = {
      saveNew: jest.fn(),
      save: jest.fn(),
      findById: jest.fn(),
      findByReference: jest.fn(),
    };
    const applicationsRepo = {
      saveNew: jest.fn(async (data: any) => {
        const saved = makeApplication({ ...data, id: `app-${applications.length + 1}` });
        applications.push(saved);
        return saved;
      }),
      save: jest.fn(async (application: any) => application),
      saveContact: jest.fn(),
      findById: jest.fn(async (id: string, orgId: string) =>
        applications.find((app) => app.id === id && app.organizationId === orgId) ?? null,
      ),
      findByReference: jest.fn(async (reference: string, orgId: string) =>
        applications.find(
          (app) =>
            (app.id === reference || app.applicationNumber === reference) &&
            app.organizationId === orgId,
        ) ?? null,
      ),
    };
    const organizations = {
      findTenantProfile: jest.fn(async () => ({
        branding: { publicApplyEnabled: true, publicProfileEnabled: true },
        settings: { allowOnlineBooking: true },
      })),
    };
    const catalog = {
      findBranchById: jest.fn(async (_orgId: string, id: string) => ({ id })),
      findStageById: jest.fn(async (_orgId: string, id: string) => ({
        id,
        defaultFeeKes: null,
        extraChargesKes: '0.00',
        ageLimitYears: null,
        requiredExperienceYears: null,
        prerequisiteStageCode: null,
      })),
      findCourseById: jest.fn(),
    };
    const dataSource = { transaction: jest.fn() } as any;
    const service = new PublicIntakeService(
      { requireOrgId: () => organizationId } as any,
      enquiriesRepo as any,
      applicationsRepo as any,
      catalog as any,
      {
        sendApplicationConfirmation: jest.fn(async () => true),
        sendEnquiryConfirmation: jest.fn(async () => true),
      } as any,
      organizations as any,
      dataSource,
    );
    return {
      service,
      applications,
      applicationsRepo,
      organizations,
      catalog,
      dataSource,
      setOrg: (next: string) => {
        organizationId = next;
      },
    };
  }

  const refresherDto = {
    product_type: PublicProductType.REFRESHER,
    applicant_kind: PublicApplicantKind.INDIVIDUAL,
    full_name: 'Jane Wanjiku',
    email: 'jane@example.com',
    phone: '0712345678',
    national_id: '12345678',
    gender: 'female',
    nationality: 'Kenyan',
    county: 'Nairobi',
    branch_id: 'branch-1',
    driving_category_id: 'cat-1',
    driving_stage_id: 'stage-1',
    previous_driving: false,
    impaired: false,
  };

  it('rejects public enquiry submit when no tenant has been resolved', async () => {
    const service = new PublicIntakeService(
      {
        requireOrgId: () => {
          throw new NotFoundException('No organization context resolved for this request');
        },
      } as any,
      { saveNew: jest.fn() } as any,
      { saveNew: jest.fn() } as any,
      {} as any,
      { sendEnquiryConfirmation: jest.fn() } as any,
      {
        findTenantProfile: jest.fn(async () => ({
          branding: { publicApplyEnabled: true, publicProfileEnabled: true },
          settings: { allowOnlineBooking: true },
        })),
      } as any,
      { transaction: jest.fn() } as any,
    );

    await expect(
      service.createEnquiry({
        product_type: PublicProductType.LEARNER,
        full_name: 'Jane Wanjiku',
        email: 'jane@example.com',
        phone: '0712345678',
        location: 'Nairobi',
        query_text: 'I want to apply',
      } as any),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('submits the same public application form to independent organizations', async () => {
    const harness = createHarness('org-safeway');

    const safeway = await harness.service.createApplication(refresherDto as any);
    harness.setOrg('org-ngara');
    const ngara = await harness.service.createApplication(refresherDto as any);

    expect(safeway.id).not.toBe(ngara.id);
    expect(harness.applications.map((app) => app.organizationId)).toEqual([
      'org-safeway',
      'org-ngara',
    ]);
  });

  it('does not return a public application status across tenant context', async () => {
    const harness = createHarness('org-safeway');
    const safeway = await harness.service.createApplication(refresherDto as any);

    harness.setOrg('org-ngara');

    await expect(harness.service.getApplication(safeway.id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(harness.applicationsRepo.findByReference).toHaveBeenLastCalledWith(
      safeway.id,
      'org-ngara',
    );
  });

  it('can look up public application status by applicant-facing reference inside the tenant', async () => {
    const harness = createHarness('org-safeway');
    const created = await harness.service.createApplication(refresherDto as any);
    expect(created.application_number).toBeTruthy();

    const status = await harness.service.getApplication(created.application_number as string);

    expect(status.application_number).toBe(created.application_number);
    expect(harness.applicationsRepo.findByReference).toHaveBeenLastCalledWith(
      created.application_number,
      'org-safeway',
    );
  });

  it('rejects new public applications when tenant public apply is disabled', async () => {
    const harness = createHarness('org-safeway');
    harness.organizations.findTenantProfile.mockResolvedValueOnce({
      branding: { publicApplyEnabled: false, publicProfileEnabled: true },
      settings: { allowOnlineBooking: true },
    });

    await expect(harness.service.createApplication(refresherDto as any)).rejects.toThrow(
      'Public applications are not enabled for this school',
    );
  });

  it('does not allow paid status before the required payment is recorded', async () => {
    const harness = createHarness('org-safeway');
    const app = makeApplication({ id: 'app-paid-check', organizationId: 'org-safeway', feeKes: '10000.00', minimumRequiredKes: '3000.00', amountPaidKes: '0.00' });
    harness.applications.push(app);
    await expect(harness.service.updateApplicationStatus(app.id, PublicRecordStatus.PAID)).rejects.toThrow(/required payment/i);
  });

  it('marks the application converted inside the student transaction', async () => {
    const harness = createHarness('org-safeway');
    const app = makeApplication({
      id: 'app-convert', organizationId: 'org-safeway', branchId: 'branch-1', courseId: 'course-1',
      fullName: 'Jane Wanjiku', phone: '0712345678', amountPaidKes: '0.00',
    });
    harness.applications.push(app);
    harness.catalog.findCourseById.mockResolvedValue({ id: 'course-1', defaultFeeKes: '9000.00' });
    let sequence = 0;
    const applicationTxRepo = {
      findOne: jest.fn(async () => app),
      save: jest.fn(async (value: any) => Object.assign(app, value)),
    };
    const genericRepo = {
      save: jest.fn(async (value: any) => ({ id: value.id ?? `row-${++sequence}`, createdAt: new Date(), ...value })),
    };
    harness.dataSource.transaction.mockImplementation(async (work: any) => work({
      getRepository: (entity: any) => entity.name === 'PublicApplication' ? applicationTxRepo : genericRepo,
    }));

    const result = await harness.service.convertApplicationToStudent(app.id);
    expect(result.status).toBe(PublicRecordStatus.CONVERTED);
    expect(applicationTxRepo.save).toHaveBeenCalledWith(expect.objectContaining({
      status: PublicRecordStatus.CONVERTED,
      convertedStudentId: expect.any(String),
      convertedEnrollmentId: expect.any(String),
    }));
    expect(harness.applicationsRepo.save).not.toHaveBeenCalled();
  });
});
