import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomInt } from 'crypto';
import { DataSource } from 'typeorm';
import { CatalogRepository } from '../catalog/catalog.repository';
import { subtractKes } from '../common/money.util';
import { OrgContextService } from '../common/org-context.service';
import { normalizeKenyanPhone } from '../common/phone.util';
import {
  Enrollment,
  EnrollmentPayer,
  Installment,
  Payer,
  Student,
} from '../database/entities/people.entities';
import {
  EnrollmentStatus,
  InstallmentStatus,
  PayerRelationship,
  StudentStatus,
} from '../database/enums';
import { CreateStudentDto } from './dto/create-student.dto';
import { hashPassword } from '../portal/password.util';
import { StudentSummary, toStudentSummary } from './students.mapper';
import { StudentsRepository } from './students.repository';

function nairobiDate(daysFromToday = 0): string {
  const now = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysFromToday));
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class StudentsService {
  constructor(
    private readonly orgContext: OrgContextService,
    private readonly studentsRepo: StudentsRepository,
    private readonly catalogRepo: CatalogRepository,
    private readonly dataSource: DataSource,
  ) {}

  async list(filter: { branchId?: string; status?: StudentStatus } = {}): Promise<StudentSummary[]> {
    const organizationId = this.orgContext.requireOrgId();
    const students = await this.studentsRepo.findManyWithLedger(organizationId, filter);
    return this.summarize(students);
  }

  async get(id: string): Promise<StudentSummary> {
    const organizationId = this.orgContext.requireOrgId();
    const student = await this.studentsRepo.findOneWithLedger(organizationId, id);
    if (!student) throw new NotFoundException(`Student ${id} not found`);
    const [summary] = await this.summarize([student]);
    return summary;
  }

  // Clerk fast registration (PRD: student + payment + instructor in <60s).
  // Creates student + enrollment + installment schedule + payer links.
  async create(dto: CreateStudentDto): Promise<StudentSummary> {
    const organizationId = this.orgContext.requireOrgId();
    if (dto.registration_request_id) {
      const existing = await this.dataSource.getRepository(Student).findOne({
        where: { organizationId, registrationRequestId: dto.registration_request_id },
      });
      if (existing) return this.get(existing.id);
    }
    const course = await this.catalogRepo.findCourseById(organizationId, dto.course_id);
    if (!course) throw new NotFoundException(`Course ${dto.course_id} not found`);

    const branch = await this.catalogRepo.findBranchById(organizationId, dto.branch_id);
    if (!branch) throw new NotFoundException(`Branch ${dto.branch_id} not found`);

    const studentId = await this.dataSource.transaction(async (em) => {
      const studentRepo = em.getRepository(Student);

      const student = await studentRepo.save({
        organizationId,
        registrationRequestId: dto.registration_request_id ?? null,
        primaryBranchId: dto.branch_id,
        studentNumber: `STU-${new Date().getFullYear()}-${randomInt(100000, 999999)}`,
        fullName: dto.full_name,
        phone: normalizeKenyanPhone(dto.phone),
        nationalId: dto.national_id ?? null,
        kraPin: dto.kra_pin ?? null,
        emergencyName: dto.emergency_name ?? null,
        emergencyPhone: dto.emergency_phone ? normalizeKenyanPhone(dto.emergency_phone) : null,
        status: StudentStatus.ENROLLED,
        portalPinHash: hashPassword(initialPortalPin(dto.phone)),
      });

      const enrollmentRepo = em.getRepository(Enrollment);
      const discountKes = dto.discount_kes ?? '0.00';
      if (subtractKes(course.defaultFeeKes, discountKes).startsWith('-')) {
        throw new BadRequestException('Discount cannot exceed the course fee');
      }
      const netFee = subtractKes(course.defaultFeeKes, discountKes);
      const installmentCount = dto.installment_count ?? 3;

      const enrollment = await enrollmentRepo.save({
        organizationId,
        branchId: dto.branch_id,
        studentId: student.id,
        courseId: course.id,
        totalFeeKes: course.defaultFeeKes,
        discountKes,
        status: EnrollmentStatus.PENDING_PAYMENT,
      });

      const installmentRepo = em.getRepository(Installment);
      const base = Math.floor((Number(netFee) / installmentCount) / 100) * 100;
      const last = Number(netFee) - base * (installmentCount - 1);
      const today = nairobiDate();
      const dueDates = [today];
      for (let i = 1; i < installmentCount; i++) {
        dueDates.push(nairobiDate(30 * i));
      }

      for (let i = 0; i < installmentCount; i++) {
        const amount = i === installmentCount - 1 ? last.toFixed(2) : base.toFixed(2);
        await installmentRepo.save({
          enrollmentId: enrollment.id,
          sequenceNo: i + 1,
          dueDate: dueDates[i],
          amountDueKes: amount,
          amountPaidKes: '0.00',
          status: InstallmentStatus.SCHEDULED,
        });
      }

      const payerRepo = em.getRepository(Payer);
      const enrollmentPayerRepo = em.getRepository(EnrollmentPayer);

      const payerInputs = dto.payers?.length
        ? dto.payers
        : [{ full_name: dto.full_name, phone: dto.phone, relationship: PayerRelationship.SELF }];
      for (const p of payerInputs) {
        const phone = p.phone ? normalizeKenyanPhone(p.phone) : null;
        let payer = phone
          ? await payerRepo.findOne({ where: { organizationId, phone } })
          : null;
        if (!payer) {
          payer = await payerRepo.save({
            organizationId,
            fullName: p.full_name,
            phone,
          });
        }
        await enrollmentPayerRepo.save({
          enrollmentId: enrollment.id,
          payerId: payer.id,
          relationship: p.relationship ?? PayerRelationship.OTHER,
        });
      }

      return student.id;
    });

    return this.get(studentId);
  }

  private async summarize(students: Student[]): Promise<StudentSummary[]> {
    if (students.length === 0) return [];
    const enrollmentIds = students.flatMap((s) => (s.enrollments ?? []).map((e) => e.id));
    const studentIds = students.map((s) => s.id);

    const [hoursByEnrollment, mockAvgByStudent] = await Promise.all([
      this.studentsRepo.sumLogbookHoursByEnrollment(enrollmentIds),
      this.studentsRepo.avgExamScoreByStudent(studentIds),
    ]);

    return students.map((s) => {
      // Latest enrollment drives the ledger view.
      const enrollment =
        (s.enrollments ?? [])
          .slice()
          .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0] ?? null;
      return toStudentSummary(
        s,
        enrollment,
        enrollment ? hoursByEnrollment.get(enrollment.id) ?? 0 : 0,
        mockAvgByStudent.get(s.id) ?? null,
      );
    });
  }
}

function initialPortalPin(phone: string): string {
  const normalized = normalizeKenyanPhone(phone);
  return normalized.slice(-6);
}
