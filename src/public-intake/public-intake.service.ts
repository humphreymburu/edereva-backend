import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { DataSource } from 'typeorm';
import { CatalogRepository } from '../catalog/catalog.repository';
import { OrgContextService } from '../common/org-context.service';
import { OrganizationsRepository } from '../common/organizations.repository';
import { normalizeKenyanPhone } from '../common/phone.util';
import { Enrollment, EnrollmentPayer, Installment, Payer, Student } from '../database/entities/people.entities';
import { PublicApplication } from '../database/entities/public-intake.entities';
import { StaffUser } from '../database/entities/identity.entities';
import { Payment, PaymentAllocation } from '../database/entities/finance.entities';
import {
  EnrollmentStatus,
  InstallmentStatus,
  PaymentMethod,
  PaymentStatus,
  PayerRelationship,
  PublicEmailStatus,
  PublicEnquiryStatus,
  PublicProductType,
  PublicRecordStatus,
  StudentStatus,
  StaffStatus,
} from '../database/enums';
import { addKes, compareKes, subtractKes } from '../common/money.util';
import { hashPassword } from '../portal/password.util';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateApplicationDto, CreateEnquiryDto } from './dto/public-intake.dto';
import { splitFullName, validateApplication } from './intake-validation';
import { resolveApplicationFee } from './pricing';
import {
  PublicApplicationsRepository,
  PublicEnquiriesRepository,
} from './public-intake.repositories';

// ERP SEAM: Edereva2 forwarded enquiries/applications to the NAV ERP, which
// returned the reference numbers. There is no ERP here yet, so references are
// generated locally and erp fields stay null. When an ERP integration lands,
// it replaces generateReference() behind this service — callers are untouched.
function generateReference(prefix: 'ENQ' | 'APP'): string {
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${randomInt(100000, 999999)}`;
}

// Applicant-supplied phones become 400s, not 500s.
function normalizePhoneOr400(input: string, field: string): string {
  try {
    return normalizeKenyanPhone(input);
  } catch {
    throw new BadRequestException(`${field} is not a valid Kenyan phone number`);
  }
}

@Injectable()
export class PublicIntakeService {
  constructor(
    private readonly orgContext: OrgContextService,
    private readonly enquiriesRepo: PublicEnquiriesRepository,
    private readonly applicationsRepo: PublicApplicationsRepository,
    private readonly catalogRepo: CatalogRepository,
    private readonly notifications: NotificationsService,
    private readonly organizations: OrganizationsRepository,
    private readonly dataSource: DataSource,
  ) {}

  async createEnquiry(dto: CreateEnquiryDto) {
    const organizationId = this.orgContext.requireOrgId();
    await this.assertPublicApplicationsEnabled(organizationId);
    const branchId = await this.resolveBranchId(
      organizationId,
      dto.branch_id,
      dto.branch_prefill_id,
    );
    const enquiry = await this.enquiriesRepo.saveNew({
      organizationId,
      branchId,
      productType: dto.product_type,
      productCategoryId: dto.product_category_id ?? null,
      enquiryNumber: generateReference('ENQ'),
      source: dto.source ?? null,
      campaign: dto.campaign ?? null,
      referralCode: dto.referral_code ?? null,
      landingUrl: dto.landing_url ?? null,
      branchPrefillId: dto.branch_prefill_id ?? null,
      fullName: dto.full_name,
      email: dto.email,
      phone: normalizePhoneOr400(dto.phone, 'phone'),
      location: dto.location,
      queryText: dto.query_text,
      status: PublicEnquiryStatus.SUBMITTED,
      emailStatus: PublicEmailStatus.QUEUED,
    });

    // R14/R46 — category-specific confirmation email; the recorded status is
    // what actually happened, never an optimistic "sent".
    const sent = await this.notifications.sendEnquiryConfirmation({
      to: enquiry.email,
      productType: dto.product_type,
      fullName: enquiry.fullName,
      enquiryNumber: enquiry.enquiryNumber ?? '',
    });
    enquiry.emailStatus = sent ? PublicEmailStatus.SENT : PublicEmailStatus.FAILED;
    enquiry.emailSentAt = sent ? new Date() : null;
    await this.enquiriesRepo.save(enquiry);

    return {
      id: enquiry.id,
      enquiry_number: enquiry.enquiryNumber,
      status: enquiry.status,
      email_status: enquiry.emailStatus,
    };
  }

  async createApplication(dto: CreateApplicationDto) {
    const organizationId = this.orgContext.requireOrgId();
    await this.assertPublicApplicationsEnabled(organizationId);
    const branchId = await this.resolveBranchId(
      organizationId,
      dto.branch_id,
      dto.branch_prefill_id,
    );

    const stage = dto.driving_stage_id
      ? await this.catalogRepo.findStageById(organizationId, dto.driving_stage_id)
      : null;
    const course = dto.course_id
      ? await this.catalogRepo.findCourseById(organizationId, dto.course_id)
      : null;

    // Server-side business rules (R18–R25, R53, R59) — the frontend validates
    // too, but this is the enforcement point.
    const violations = validateApplication(
      {
        productType: dto.product_type,
        applicantKind: dto.applicant_kind,
        fullName: dto.full_name,
        nationalId: dto.national_id,
        passportNo: dto.passport_no,
        gender: dto.gender,
        dateOfBirth: dto.date_of_birth,
        nationality: dto.nationality,
        county: dto.county,
        email: dto.email,
        phone: dto.phone,
        branchId,
        drivingCategoryId: dto.driving_category_id,
        drivingStageId: dto.driving_stage_id,
        studyModeId: dto.study_mode_id,
        currentStage: dto.current_stage,
        yearsOfExperience: dto.years_of_experience ?? null,
        previousDriving: dto.previous_driving,
        previousDrivingDescription: dto.previous_driving_description,
        impaired: dto.impaired,
        disabilityDescription: dto.disability_description,
        addressBox: dto.address_box,
        addressTown: dto.address_town,
        companyName: dto.company_name,
        contactCount: dto.contacts?.length ?? 0,
      },
      stage,
    );
    if (violations.length > 0) {
      throw new BadRequestException({ message: violations, error: 'Bad Request' });
    }

    const pricing = resolveApplicationFee(dto.product_type, stage, course);

    // R26 — surname/other names derived from the full name unless supplied.
    const nameParts = splitFullName(dto.full_name);

    const application = await this.applicationsRepo.saveNew({
      organizationId,
      branchId,
      productType: dto.product_type,
      applicantKind: dto.applicant_kind,
      drivingCategoryId: dto.driving_category_id ?? null,
      drivingStageId: dto.driving_stage_id ?? null,
      studyModeId: dto.study_mode_id ?? null,
      courseId: dto.course_id ?? null,
      applicationNumber: generateReference('APP'),
      source: dto.source ?? null,
      campaign: dto.campaign ?? null,
      referralCode: dto.referral_code ?? null,
      landingUrl: dto.landing_url ?? null,
      branchPrefillId: dto.branch_prefill_id ?? null,
      status:
        pricing.feeKes !== null
          ? PublicRecordStatus.PAYMENT_PENDING
          : PublicRecordStatus.SUBMITTED,
      fullName: dto.full_name,
      surname: dto.surname ?? nameParts.surname,
      otherNames: dto.other_names ?? nameParts.otherNames,
      nationalId: dto.national_id ?? null,
      passportNo: dto.passport_no ?? null,
      kraPin: dto.kra_pin ?? null,
      gender: dto.gender ?? null,
      dateOfBirth: dto.date_of_birth ?? null,
      nationality: dto.nationality ?? null,
      county: dto.county ?? null,
      email: dto.email ?? null,
      phone: dto.phone ? normalizePhoneOr400(dto.phone, 'phone') : null,
      normalizedPaymentPhone: dto.payment_phone
        ? normalizePhoneOr400(dto.payment_phone, 'payment_phone')
        : dto.phone
          ? normalizePhoneOr400(dto.phone, 'phone')
          : null,
      currentStage: dto.current_stage ?? null,
      yearsOfExperience: dto.years_of_experience ?? null,
      previousDriving: dto.previous_driving ?? null,
      previousDrivingDescription: dto.previous_driving_description ?? null,
      impaired: dto.impaired ?? null,
      disabilityDescription: dto.disability_description ?? null,
      addressBox: dto.address_box ?? null,
      addressCode: dto.address_code ?? null,
      addressTown: dto.address_town ?? null,
      companyName: dto.company_name ?? null,
      feeKes: pricing.feeKes,
      minimumRequiredKes: pricing.minimumRequiredKes,
      amountPaidKes: '0.00',
      submittedAt: new Date(),
      // R62 — assessment applications send no email in the source system.
      emailStatus:
        dto.email && dto.product_type !== PublicProductType.ASSESSMENT
          ? PublicEmailStatus.QUEUED
          : PublicEmailStatus.NOT_REQUIRED,
    });

    for (const [index, contact] of (dto.contacts ?? []).entries()) {
      await this.applicationsRepo.saveContact({
        publicApplicationId: application.id,
        sequenceNo: index + 1,
        fullName: contact.full_name,
        relationship: contact.relationship,
        phone: normalizePhoneOr400(contact.phone, `contacts[${index}].phone`),
        email: contact.email ?? null,
        town: contact.town,
      });
    }

    // R44/R45 — application confirmation email.
    if (application.emailStatus === PublicEmailStatus.QUEUED && application.email) {
      const sent = await this.notifications.sendApplicationConfirmation({
        to: application.email,
        productType: application.productType,
        fullName: application.fullName ?? '',
        applicationNumber: application.applicationNumber ?? '',
        feeKes: application.feeKes,
      });
      application.emailStatus = sent ? PublicEmailStatus.SENT : PublicEmailStatus.FAILED;
      application.emailSentAt = sent ? new Date() : null;
      await this.applicationsRepo.save(application);
    }

    return this.toApplicationView(application);
  }

  private async resolveBranchId(
    organizationId: string,
    branchId?: string,
    branchPrefillId?: string,
  ): Promise<string | null> {
    if (branchId && branchPrefillId && branchId !== branchPrefillId) {
      throw new BadRequestException('Branch selection does not match the application link');
    }
    const selected = branchId ?? branchPrefillId ?? null;
    if (!selected) return null;
    const branch = await this.catalogRepo.findBranchById(organizationId, selected);
    if (!branch) throw new BadRequestException('Selected branch is not available for this school');
    return selected;
  }

  async getApplication(reference: string) {
    const organizationId = this.orgContext.requireOrgId();
    const application = await this.applicationsRepo.findByReference(reference, organizationId);
    if (!application) throw new NotFoundException(`Application ${reference} not found`);
    return this.toApplicationView(application);
  }

  async listApplicationsForAdmin() {
    const organizationId = this.orgContext.requireOrgId();
    const applications = await this.applicationsRepo.findRecent(organizationId);
    return applications.map((a) => ({
      id: a.id,
      application_number: a.applicationNumber,
      full_name: a.fullName,
      phone: a.phone,
      product_type: a.productType,
      applicant_kind: a.applicantKind,
      status: a.status,
      fee_kes: a.feeKes,
      amount_paid_kes: a.amountPaidKes,
      source: a.source,
      campaign: a.campaign,
      referral_code: a.referralCode,
      landing_url: a.landingUrl,
      branch_prefill_id: a.branchPrefillId,
      branch_id: a.branchId,
      course_id: a.courseId,
      assigned_to: a.assignedTo,
      assigned_at: a.assignedAt,
      admin_notes: a.adminNotes,
      submitted_at: a.submittedAt,
    }));
  }

  async updateApplicationStatus(id: string, newStatus: string) {
    const organizationId = this.orgContext.requireOrgId();
    const app = await this.applicationsRepo.findById(id, organizationId);
    if (!app) throw new NotFoundException(`Application ${id} not found`);

    const allowed = [
      PublicRecordStatus.SUBMITTED,
      PublicRecordStatus.PAYMENT_PENDING,
      PublicRecordStatus.PAID,
      PublicRecordStatus.REJECTED,
      PublicRecordStatus.CANCELLED,
    ];
    if (!allowed.includes(newStatus as PublicRecordStatus)) {
      throw new BadRequestException(`Cannot transition to status "${newStatus}"`);
    }
    if (newStatus === PublicRecordStatus.PAID) {
      const required = app.minimumRequiredKes ?? app.feeKes;
      if (!required || compareKes(app.amountPaidKes, required) < 0) {
        throw new BadRequestException('Application cannot be marked paid before the required payment is recorded');
      }
    }

    app.status = newStatus as PublicRecordStatus;
    await this.applicationsRepo.save(app);
    return { id: app.id, status: app.status };
  }

  async assignApplication(id: string, assignedTo: string | null, adminNotes: string | null) {
    const organizationId = this.orgContext.requireOrgId();
    const app = await this.applicationsRepo.findById(id, organizationId);
    if (!app) throw new NotFoundException(`Application ${id} not found`);

    if (assignedTo) {
      const staff = await this.dataSource.getRepository(StaffUser).findOne({
        where: { id: assignedTo, organizationId, status: StaffStatus.ACTIVE },
      });
      if (!staff) throw new BadRequestException('Assignee is not an active staff user in this school');
    }
    app.assignedTo = assignedTo;
    app.adminNotes = adminNotes;
    app.assignedAt = assignedTo ? new Date() : null;
    await this.applicationsRepo.save(app);
    return { id: app.id, assigned_to: app.assignedTo, admin_notes: app.adminNotes };
  }

  async applicationAssignees() {
    const organizationId = this.orgContext.requireOrgId();
    const rows = await this.dataSource.getRepository(StaffUser).find({
      where: { organizationId, status: StaffStatus.ACTIVE },
      order: { fullName: 'ASC' },
    });
    return rows.map((user) => ({
      id: user.id,
      organization_id: user.organizationId,
      full_name: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      status: user.status,
    }));
  }

  async convertApplicationToStudent(
    id: string,
    overrideBranchId?: string,
    overrideCourseId?: string,
  ) {
    const organizationId = this.orgContext.requireOrgId();
    const app = await this.applicationsRepo.findById(id, organizationId);
    if (!app) throw new NotFoundException(`Application ${id} not found`);

    const convertible = [
      PublicRecordStatus.SUBMITTED,
      PublicRecordStatus.PAYMENT_PENDING,
      PublicRecordStatus.PAID,
    ];
    if (!convertible.includes(app.status)) {
      throw new BadRequestException(
        `Cannot convert application with status "${app.status}"`,
      );
    }

    const branchId = overrideBranchId ?? app.branchId;
    const courseId = overrideCourseId ?? app.courseId;
    if (!branchId) throw new BadRequestException('No branch_id on application — specify one');
    if (!courseId) throw new BadRequestException('No course_id on application — specify one');

    const branch = await this.catalogRepo.findBranchById(organizationId, branchId);
    if (!branch) throw new BadRequestException(`Branch ${branchId} not found`);

    const course = await this.catalogRepo.findCourseById(organizationId, courseId);
    if (!course) throw new BadRequestException(`Course ${courseId} not found`);

    const fullName = app.fullName;
    const phone = app.phone;
    if (!fullName || !phone) {
      throw new BadRequestException('Application is missing required full_name or phone');
    }

    const result = await this.dataSource.transaction(async (em) => {
      const applicationRepo = em.getRepository(PublicApplication);
      const lockedApp = await applicationRepo.findOne({
        where: { id, organizationId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lockedApp) throw new NotFoundException(`Application ${id} not found`);
      if (!convertible.includes(lockedApp.status)) {
        throw new BadRequestException(`Cannot convert application with status "${lockedApp.status}"`);
      }

      const studentRepo = em.getRepository(Student);
      const student: Student = await studentRepo.save({
        organizationId,
        primaryBranchId: branchId,
        studentNumber: `STU-${new Date().getFullYear()}-${randomInt(100000, 999999)}`,
        fullName,
        phone: normalizeKenyanPhone(phone),
        nationalId: lockedApp.nationalId ?? null,
        kraPin: lockedApp.kraPin ?? null,
        email: lockedApp.email ?? null,
        gender: lockedApp.gender ?? null,
        dateOfBirth: lockedApp.dateOfBirth ?? null,
        emergencyName: null,
        emergencyPhone: null,
        status: StudentStatus.ENROLLED,
        portalPinHash: hashPassword(initialPortalPin(phone)),
      });

      const enrollmentRepo = em.getRepository(Enrollment);
      const enrollment: Enrollment = await enrollmentRepo.save({
        organizationId,
        branchId,
        studentId: student.id,
        courseId: course.id,
        totalFeeKes: course.defaultFeeKes,
        status: EnrollmentStatus.PENDING_PAYMENT,
      });

      const installmentRepo = em.getRepository(Installment);
      const amount = Number(course.defaultFeeKes);
      const base = Math.floor((amount / 3) / 100) * 100;
      const last = amount - base * 2;
      const today = new Date().toISOString().slice(0, 10);
      const installments: Installment[] = [];
      for (let i = 0; i < 3; i++) {
        const due = new Date();
        due.setDate(due.getDate() + 30 * i);
        installments.push(await installmentRepo.save({
          enrollmentId: enrollment.id,
          sequenceNo: i + 1,
          dueDate: i === 0 ? today : due.toISOString().slice(0, 10),
          amountDueKes: (i === 2 ? last : base).toFixed(2),
          amountPaidKes: '0.00',
          status: InstallmentStatus.SCHEDULED,
        }));
      }

      const payer = await em.getRepository(Payer).save({
        organizationId,
        fullName,
        phone: normalizeKenyanPhone(phone),
      });
      await em.getRepository(EnrollmentPayer).save({
        enrollmentId: enrollment.id,
        payerId: payer.id,
        relationship: PayerRelationship.SELF,
      });

      if (compareKes(lockedApp.amountPaidKes, '0.00') > 0) {
        const payment = await em.getRepository(Payment).save({
          organizationId,
          branchId,
          publicApplicationId: lockedApp.id,
          enrollmentId: enrollment.id,
          payerId: payer.id,
          method: PaymentMethod.MPESA_STK,
          amountKes: lockedApp.amountPaidKes,
          status: PaymentStatus.COMPLETED,
          externalReference: lockedApp.applicationNumber,
          notes: 'Carried over from paid public application',
          receivedAt: new Date(),
        });
        let remaining = lockedApp.amountPaidKes;
        for (const installment of installments) {
          if (compareKes(remaining, '0.00') <= 0) break;
          const unpaid = subtractKes(installment.amountDueKes, installment.amountPaidKes);
          const apply = compareKes(remaining, unpaid) >= 0 ? unpaid : remaining;
          installment.amountPaidKes = addKes(installment.amountPaidKes, apply);
          installment.status = compareKes(installment.amountPaidKes, installment.amountDueKes) >= 0
            ? InstallmentStatus.PAID
            : InstallmentStatus.PARTIALLY_PAID;
          await installmentRepo.save(installment);
          await em.getRepository(PaymentAllocation).save({
            paymentId: payment.id,
            installmentId: installment.id,
            amountKes: apply,
          });
          remaining = subtractKes(remaining, apply);
        }
        if (compareKes(lockedApp.amountPaidKes, installments[0]?.amountDueKes ?? course.defaultFeeKes) >= 0) {
          enrollment.status = EnrollmentStatus.ACTIVE;
          student.status = StudentStatus.ACTIVE;
          await enrollmentRepo.save(enrollment);
          await studentRepo.save(student);
        }
      }

      lockedApp.status = PublicRecordStatus.CONVERTED;
      lockedApp.convertedStudentId = student.id;
      lockedApp.convertedEnrollmentId = enrollment.id;
      await applicationRepo.save(lockedApp);
      return { studentId: student.id, enrollmentId: enrollment.id };
    });

    return {
      id: app.id,
      status: PublicRecordStatus.CONVERTED,
      converted_student_id: result.studentId,
      converted_enrollment_id: result.enrollmentId,
    };
  }

  // Same PII posture as the application view: reference + statuses only.
  async getEnquiry(reference: string) {
    const organizationId = this.orgContext.requireOrgId();
    const enquiry = await this.enquiriesRepo.findByReference(reference, organizationId);
    if (!enquiry) throw new NotFoundException(`Enquiry ${reference} not found`);
    return {
      id: enquiry.id,
      enquiry_number: enquiry.enquiryNumber,
      product_type: enquiry.productType,
      status: enquiry.status,
      email_status: enquiry.emailStatus,
      created_at: enquiry.createdAt,
    };
  }

  async assertPublicApplicationsEnabled(organizationId: string): Promise<void> {
    const profile = await this.organizations.findTenantProfile(organizationId);
    if (!profile?.branding?.publicApplyEnabled || profile.branding.publicProfileEnabled === false) {
      throw new ForbiddenException('Public applications are not enabled for this school');
    }
    if (profile.settings?.allowOnlineBooking === false) {
      throw new ForbiddenException('Public applications are not enabled for this school');
    }
  }

  // Public payment screen shape: fee, paid so far, status. Applicant PII
  // stays out of this response on purpose — the applicant already knows who
  // they are, and the id may live in a shared URL.
  private toApplicationView(a: PublicApplication) {
    return {
      id: a.id,
      application_number: a.applicationNumber,
      product_type: a.productType,
      applicant_kind: a.applicantKind,
      status: a.status,
      fee_kes: a.feeKes,
      minimum_required_kes: a.minimumRequiredKes,
      amount_paid_kes: a.amountPaidKes,
      email_status: a.emailStatus,
      submitted_at: a.submittedAt,
    };
  }
}

function initialPortalPin(phone: string): string {
  return normalizeKenyanPhone(phone).slice(-6);
}
