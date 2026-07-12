import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { OrgContextService } from '../common/org-context.service';
import { normalizeKenyanPhone } from '../common/phone.util';
import { CorporateApplicationDriver } from '../database/entities/public-intake.entities';
import {
  CorporateDriverStatus,
  PublicApplicantKind,
  PublicRecordStatus,
} from '../database/enums';
import { CorporateDriverRowDto, UploadCorporateDriversDto } from './dto/public-intake.dto';
import {
  CorporateDriversRepository,
  PublicApplicationsRepository,
} from './public-intake.repositories';

// Corporate refresher/assessment driver batches (R55–R58, R61). The CSV is
// parsed client-side; this service validates each structured row, persists
// the batch, and produces the proforma data the frontend renders.
//
// Per-row validation mirrors the legacy CSV contract: a bad row is kept and
// marked invalid (with reasons) instead of rejecting the whole upload, so the
// corporate user can review exactly which drivers need fixing.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateDriverRow(row: CorporateDriverRowDto): string[] {
  const errors: string[] = [];
  if (!row.name?.trim()) errors.push('name is required');
  if (!row.phone?.trim()) {
    errors.push('phone is required');
  } else {
    try {
      normalizeKenyanPhone(row.phone);
    } catch {
      errors.push('phone is not a valid Kenyan phone number');
    }
  }
  if (row.email?.trim() && !EMAIL_RE.test(row.email.trim())) {
    errors.push('email is not a valid email address');
  }
  return errors;
}

@Injectable()
export class CorporateIntakeService {
  constructor(
    private readonly orgContext: OrgContextService,
    private readonly applicationsRepo: PublicApplicationsRepository,
    private readonly driversRepo: CorporateDriversRepository,
  ) {}

  private async getCorporateApplication(applicationId: string) {
    const organizationId = this.orgContext.requireOrgId();
    const application = await this.applicationsRepo.findById(applicationId, organizationId);
    if (!application) throw new NotFoundException(`Application ${applicationId} not found`);
    if (application.applicantKind !== PublicApplicantKind.CORPORATE) {
      throw new BadRequestException('Driver uploads only apply to corporate applications');
    }
    return application;
  }

  async uploadDrivers(applicationId: string, dto: UploadCorporateDriversDto) {
    const application = await this.getCorporateApplication(applicationId);

    const validated = dto.drivers.map((row, index) => {
      const errors = validateDriverRow(row);
      return {
        rowNumber: index + 1,
        studentName: row.name?.trim() || null,
        phone: (() => {
          try {
            return row.phone?.trim() ? normalizeKenyanPhone(row.phone) : null;
          } catch {
            return row.phone?.trim() ?? null; // keep raw value for review
          }
        })(),
        email: row.email?.trim() || null,
        branchCode: row.branch?.trim() || null,
        drivingCategoryCode: row.category?.trim() || null,
        classes: row.classes?.trim() || null,
        status: errors.length === 0 ? CorporateDriverStatus.PARSED : CorporateDriverStatus.INVALID,
        validationErrors: errors,
      };
    });

    const validRows = validated.filter((r) => r.status === CorporateDriverStatus.PARSED).length;
    const upload = await this.driversRepo.saveUpload({
      publicApplicationId: application.id,
      originalFilename: dto.original_filename ?? null,
      totalRows: validated.length,
      validRows,
      invalidRows: validated.length - validRows,
    });
    const drivers = await this.driversRepo.saveDrivers(
      validated.map((r) => ({ ...r, uploadId: upload.id, publicApplicationId: application.id })),
    );

    if (application.status === PublicRecordStatus.DRAFT) {
      application.status = PublicRecordStatus.SUBMITTED;
      await this.applicationsRepo.save(application);
    }

    return {
      upload_id: upload.id,
      total_rows: upload.totalRows,
      valid_rows: upload.validRows,
      invalid_rows: upload.invalidRows,
      drivers: drivers.map(toDriverView),
    };
  }

  async listDrivers(applicationId: string) {
    const application = await this.getCorporateApplication(applicationId);
    const drivers = await this.driversRepo.findDriversByApplication(application.id);
    return { application_id: application.id, drivers: drivers.map(toDriverView) };
  }

  // R58 — the legacy portal fetched a proforma PDF from the ERP. There is no
  // ERP here; this returns the structured invoice data and the frontend
  // renders a printable page. Per-driver pricing is an OPEN PRODUCT QUESTION
  // (the legacy code priced corporate drivers only inside a marketing email),
  // so amounts stay null rather than guessed.
  async getProforma(applicationId: string) {
    const application = await this.getCorporateApplication(applicationId);
    const drivers = await this.driversRepo.findDriversByApplication(application.id);
    const included = drivers.filter((d) => d.status !== CorporateDriverStatus.INVALID);
    return {
      proforma_number: `PF-${(application.applicationNumber ?? application.id).replace(/^APP-/, '')}`,
      application_id: application.id,
      application_number: application.applicationNumber,
      company_name: application.companyName,
      product_type: application.productType,
      generated_at: new Date().toISOString(),
      total_drivers: included.length,
      amount_kes: null as string | null,
      drivers: included.map(toDriverView),
    };
  }
}

function toDriverView(d: CorporateApplicationDriver) {
  return {
    id: d.id,
    row_number: d.rowNumber,
    name: d.studentName,
    phone: d.phone,
    email: d.email,
    branch: d.branchCode,
    category: d.drivingCategoryCode,
    classes: d.classes,
    status: d.status,
    validation_errors: d.validationErrors,
  };
}
