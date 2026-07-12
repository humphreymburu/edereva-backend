import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Enrollment,
  EnrollmentPayer,
  Installment,
  Payer,
  Student,
} from '../database/entities/people.entities';
import { LogbookEntry } from '../database/entities/scheduling.entities';
import { ExamAttempt } from '../database/entities/theory.entities';
import { StudentStatus } from '../database/enums';

const LEDGER_RELATIONS = {
  enrollments: { installments: true, enrollmentPayers: { payer: true } },
} as const;

// Custom repository for the student aggregate: students + enrollments +
// payers + installments + the grouped logbook/exam rollups. The service owns
// the business rules; every query lives here.
@Injectable()
export class StudentsRepository {
  constructor(
    @InjectRepository(Student) private readonly studentRepo: Repository<Student>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(Payer) private readonly payerRepo: Repository<Payer>,
    @InjectRepository(EnrollmentPayer) private readonly enrollmentPayerRepo: Repository<EnrollmentPayer>,
    @InjectRepository(Installment) private readonly installmentRepo: Repository<Installment>,
    @InjectRepository(LogbookEntry) private readonly logbookRepo: Repository<LogbookEntry>,
    @InjectRepository(ExamAttempt) private readonly examAttemptRepo: Repository<ExamAttempt>,
  ) {}

  findManyWithLedger(
    organizationId: string,
    filter: { branchId?: string; status?: StudentStatus } = {},
  ): Promise<Student[]> {
    return this.studentRepo.find({
      where: {
        organizationId,
        ...(filter.branchId ? { primaryBranchId: filter.branchId } : {}),
        ...(filter.status ? { status: filter.status } : {}),
      },
      relations: LEDGER_RELATIONS,
      order: { fullName: 'ASC' },
    });
  }

  findOneWithLedger(organizationId: string, id: string): Promise<Student | null> {
    return this.studentRepo.findOne({
      where: { id, organizationId },
      relations: LEDGER_RELATIONS,
    });
  }

  saveStudent(data: Partial<Student>): Promise<Student> {
    return this.studentRepo.save(this.studentRepo.create(data));
  }

  saveEnrollment(data: Partial<Enrollment>): Promise<Enrollment> {
    return this.enrollmentRepo.save(this.enrollmentRepo.create(data));
  }

  saveInstallment(data: Partial<Installment>): Promise<Installment> {
    return this.installmentRepo.save(this.installmentRepo.create(data));
  }

  findPayerByPhone(organizationId: string, phone: string): Promise<Payer | null> {
    return this.payerRepo.findOne({ where: { organizationId, phone } });
  }

  savePayer(data: Partial<Payer>): Promise<Payer> {
    return this.payerRepo.save(this.payerRepo.create(data));
  }

  saveEnrollmentPayer(data: Partial<EnrollmentPayer>): Promise<EnrollmentPayer> {
    return this.enrollmentPayerRepo.save(this.enrollmentPayerRepo.create(data));
  }

  // Grouped rollups — one query each regardless of page size (no N+1).
  async sumLogbookHoursByEnrollment(enrollmentIds: string[]): Promise<Map<string, number>> {
    if (enrollmentIds.length === 0) return new Map();
    const rows: Array<{ enrollment_id: string; hours: string }> = await this.logbookRepo
      .createQueryBuilder('lb')
      .select('lb.enrollmentId', 'enrollment_id')
      .addSelect('COALESCE(SUM(lb.hoursLogged), 0)', 'hours')
      .where('lb.enrollmentId IN (:...ids)', { ids: enrollmentIds })
      .groupBy('lb.enrollmentId')
      .getRawMany();
    return new Map(rows.map((r) => [r.enrollment_id, Number(r.hours)]));
  }

  async avgExamScoreByStudent(studentIds: string[]): Promise<Map<string, number>> {
    if (studentIds.length === 0) return new Map();
    const rows: Array<{ student_id: string; avg: string }> = await this.examAttemptRepo
      .createQueryBuilder('ea')
      .select('ea.studentId', 'student_id')
      .addSelect('AVG(ea.score)', 'avg')
      .where('ea.studentId IN (:...ids)', { ids: studentIds })
      .andWhere('ea.score IS NOT NULL')
      .groupBy('ea.studentId')
      .getRawMany();
    return new Map(rows.map((r) => [r.student_id, Math.round(Number(r.avg))]));
  }
}
