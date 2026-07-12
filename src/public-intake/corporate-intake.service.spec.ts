import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { OrgContextService } from '../common/org-context.service';
import {
  CorporateDriverStatus,
  PublicApplicantKind,
  PublicProductType,
  PublicRecordStatus,
} from '../database/enums';
import { CorporateIntakeService, validateDriverRow } from './corporate-intake.service';
import {
  CorporateDriversRepository,
  PublicApplicationsRepository,
} from './public-intake.repositories';

describe('validateDriverRow (R56)', () => {
  it('accepts a complete row', () => {
    expect(
      validateDriverRow({ name: 'John Doe', phone: '0712345678', email: 'john@x.co.ke' }),
    ).toEqual([]);
  });

  it('flags missing name and phone', () => {
    const errors = validateDriverRow({});
    expect(errors).toContain('name is required');
    expect(errors).toContain('phone is required');
  });

  it('flags an unparseable phone and a bad email', () => {
    const errors = validateDriverRow({ name: 'X', phone: '12', email: 'nope' });
    expect(errors).toContain('phone is not a valid Kenyan phone number');
    expect(errors).toContain('email is not a valid email address');
  });
});

describe('CorporateIntakeService', () => {
  let service: CorporateIntakeService;
  let application: any;
  let appRepo: any;
  let driversRepo: any;

  beforeEach(async () => {
    application = {
      id: 'app-1',
      organizationId: 'org-1',
      applicantKind: PublicApplicantKind.CORPORATE,
      productType: PublicProductType.REFRESHER,
      applicationNumber: 'APP-2026-123456',
      companyName: 'Uzima Logistics Ltd',
      status: PublicRecordStatus.DRAFT,
    };
    appRepo = {
      findById: jest.fn(async () => application),
      save: jest.fn(async (a: any) => a),
    };
    driversRepo = {
      saveUpload: jest.fn(async (u: any) => ({ ...u, id: 'up-1' })),
      saveDrivers: jest.fn(async (rows: any[]) =>
        rows.map((r, i) => ({ ...r, id: `dr-${i + 1}` })),
      ),
      findDriversByApplication: jest.fn(async () => []),
    };

    const module = await Test.createTestingModule({
      providers: [
        CorporateIntakeService,
        { provide: OrgContextService, useValue: { requireOrgId: () => 'org-1' } },
        { provide: PublicApplicationsRepository, useValue: appRepo },
        { provide: CorporateDriversRepository, useValue: driversRepo },
      ],
    }).compile();
    service = module.get(CorporateIntakeService);
  });

  it('rejects driver uploads on individual applications', async () => {
    application.applicantKind = PublicApplicantKind.INDIVIDUAL;
    await expect(
      service.uploadDrivers('app-1', { drivers: [{ name: 'A', phone: '0712345678' }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('persists the batch with per-row validity and normalized phones', async () => {
    const result = await service.uploadDrivers('app-1', {
      original_filename: 'drivers.csv',
      drivers: [
        { name: 'John Doe', phone: '0712345678', email: 'john@x.co.ke', classes: '15' },
        { name: '', phone: 'bad' },
      ],
    });
    expect(result.total_rows).toBe(2);
    expect(result.valid_rows).toBe(1);
    expect(result.invalid_rows).toBe(1);
    expect(result.drivers[0].phone).toBe('254712345678');
    expect(result.drivers[0].status).toBe(CorporateDriverStatus.PARSED);
    expect(result.drivers[1].status).toBe(CorporateDriverStatus.INVALID);
    expect(result.drivers[1].validation_errors).toContain('name is required');
    // A draft corporate application becomes submitted once drivers land.
    expect(appRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: PublicRecordStatus.SUBMITTED }),
    );
  });

  it('proforma includes only non-invalid drivers and never invents an amount', async () => {
    driversRepo.findDriversByApplication.mockResolvedValue([
      { id: 'dr-1', rowNumber: 1, studentName: 'A', status: CorporateDriverStatus.PARSED, validationErrors: [] },
      { id: 'dr-2', rowNumber: 2, studentName: 'B', status: CorporateDriverStatus.INVALID, validationErrors: ['name is required'] },
    ]);
    const proforma = await service.getProforma('app-1');
    expect(proforma.total_drivers).toBe(1);
    expect(proforma.company_name).toBe('Uzima Logistics Ltd');
    expect(proforma.proforma_number).toBe('PF-2026-123456');
    expect(proforma.amount_kes).toBeNull();
  });
});
