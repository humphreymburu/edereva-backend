import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { addKes, subtractKes } from '../common/money.util';
import { OrgContextService } from '../common/org-context.service';
import { Enrollment } from '../database/entities/people.entities';
import { EnrollmentStatus, LessonStatus } from '../database/enums';
import { PortalRepository } from './portal.repository';

// Student self-service (R70–R78) mapped onto this platform's domain:
// legacy "student units" become lessons, the ERP ledger becomes payments vs
// enrollment fees, ERP PDF documents become structured data the frontend
// renders as printable pages.

// R71's ten-state ERP lifecycle collapsed onto this platform's enrollment
// states; labels stay human-facing.
const ENROLLMENT_STATUS_LABELS: Record<EnrollmentStatus, string> = {
  [EnrollmentStatus.PENDING_PAYMENT]: 'Not Paid',
  [EnrollmentStatus.ACTIVE]: 'Approved — Training in Progress',
  [EnrollmentStatus.COMPLETED]: 'Completed',
  [EnrollmentStatus.CANCELLED]: 'Cancelled',
  [EnrollmentStatus.TRANSFERRED]: 'Transferred',
};

@Injectable()
export class PortalService {
  constructor(
    private readonly repo: PortalRepository,
    private readonly orgContext: OrgContextService,
  ) {}

  private async getStudent(studentId: string) {
    const student = await this.repo.findStudentById(studentId, this.orgContext.requireOrgId());
    if (!student) throw new NotFoundException('Student not found');
    return student;
  }

  // R70 — dashboard profile.
  async me(studentId: string) {
    const student = await this.getStudent(studentId);
    const organizationId = this.orgContext.requireOrgId();
    const enrollments = await this.repo.findEnrollments(organizationId, studentId);
    const current = enrollments[0] ?? null;
    return {
      id: student.id,
      student_number: student.studentNumber,
      full_name: student.fullName,
      email: student.email,
      phone: student.phone,
      branch: student.primaryBranch?.name ?? null,
      status: student.status,
      current_programme: current?.course?.name ?? null,
    };
  }

  // R71 — application/enrollment status with labels.
  async applicationStatus(studentId: string) {
    const organizationId = this.orgContext.requireOrgId();
    const enrollments = await this.repo.findEnrollments(organizationId, studentId);
    return {
      enrollments: enrollments.map((e) => ({
        id: e.id,
        programme: e.course?.name ?? null,
        enrolled_on: e.enrolledOn,
        status: e.status,
        status_label: ENROLLMENT_STATUS_LABELS[e.status],
      })),
    };
  }

  // R72 — training units (lessons), ordered, with outcome per unit.
  async units(studentId: string) {
    const organizationId = this.orgContext.requireOrgId();
    const lessons = await this.repo.findLessons(organizationId, studentId);
    return {
      units: lessons.map((l) => ({
        id: l.id,
        lesson_type: l.lessonType,
        scheduled_start: l.scheduledStart,
        scheduled_end: l.scheduledEnd,
        instructor: l.instructor?.fullName ?? null,
        status: l.status,
        attendance: this.attendanceState(l.studentConfirmedAt, l.instructorConfirmedAt),
      })),
    };
  }

  // R73 — finances: credits (payments), debits (enrollment fees), balance,
  // receipts. Money stays 2dp strings end-to-end.
  async finances(studentId: string) {
    const organizationId = this.orgContext.requireOrgId();
    const enrollments = await this.repo.findEnrollments(organizationId, studentId);
    const payments = await this.repo.findCompletedPaymentsForEnrollments(
      organizationId,
      enrollments.map((e) => e.id),
    );
    let credits = '0.00';
    for (const p of payments) credits = addKes(credits, p.amountKes);
    let debits = '0.00';
    for (const e of enrollments) debits = addKes(debits, netFee(e));
    const balance = subtractKes(debits, credits);
    return {
      total_paid_kes: credits,
      total_charged_kes: debits,
      balance_kes: balance,
      receipts: payments.map((p) => ({
        id: p.id,
        amount_kes: p.amountKes,
        method: p.method,
        reference: p.externalReference,
        received_at: p.receivedAt,
      })),
    };
  }

  // R74 — fee statement data; the frontend renders the printable document.
  async statement(studentId: string) {
    const student = await this.getStudent(studentId);
    const finances = await this.finances(studentId);
    return {
      student_number: student.studentNumber,
      full_name: student.fullName,
      generated_at: new Date().toISOString(),
      ...finances,
    };
  }

  // R76 — the next lesson awaiting the student's attendance confirmation.
  async pendingAttendance(studentId: string) {
    const organizationId = this.orgContext.requireOrgId();
    const lesson = await this.repo.findFirstUnconfirmedLesson(organizationId, studentId);
    if (!lesson) return { pending: null };
    return {
      pending: {
        id: lesson.id,
        lesson_type: lesson.lessonType,
        scheduled_start: lesson.scheduledStart,
        instructor: lesson.instructor?.fullName ?? null,
      },
    };
  }

  // R76/R77 — student confirms attendance; instructor approval happens in the
  // instructor flow. State becomes "Awaiting Instructor Approval".
  async confirmAttendance(studentId: string, lessonId: string) {
    const organizationId = this.orgContext.requireOrgId();
    const lesson = await this.repo.findLessonForStudent(organizationId, lessonId, studentId);
    if (!lesson) throw new NotFoundException('Lesson not found');
    if (lesson.status !== LessonStatus.COMPLETED) {
      throw new BadRequestException('Only completed lessons can be confirmed');
    }
    if (lesson.studentConfirmedAt) {
      throw new BadRequestException('Attendance already confirmed');
    }
    lesson.studentConfirmedAt = new Date();
    await this.repo.saveLesson(lesson);
    return {
      confirmed: true,
      attendance: this.attendanceState(lesson.studentConfirmedAt, lesson.instructorConfirmedAt),
    };
  }

  // R78 — admission letter as per-student data (legacy served a static PDF).
  async admissionLetter(studentId: string) {
    const student = await this.getStudent(studentId);
    const organizationId = this.orgContext.requireOrgId();
    const enrollments = await this.repo.findEnrollments(organizationId, studentId);
    const current = enrollments[0] ?? null;
    return {
      student_number: student.studentNumber,
      full_name: student.fullName,
      branch: student.primaryBranch?.name ?? null,
      programme: current?.course?.name ?? null,
      enrolled_on: current?.enrolledOn ?? null,
      generated_at: new Date().toISOString(),
    };
  }

  private attendanceState(
    studentConfirmedAt: Date | null,
    instructorConfirmedAt: Date | null,
  ): string {
    if (instructorConfirmedAt) return 'Confirmed';
    if (studentConfirmedAt) return 'Awaiting Instructor Approval';
    return 'Not Confirmed';
  }
}

function netFee(e: Enrollment): string {
  return subtractKes(e.totalFeeKes, e.discountKes ?? '0.00');
}
