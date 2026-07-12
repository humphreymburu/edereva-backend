import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { Payment } from '../database/entities/finance.entities';
import { Enrollment, Student } from '../database/entities/people.entities';
import { PortalResetToken } from '../database/entities/portal.entities';
import { Lesson } from '../database/entities/scheduling.entities';
import { LessonStatus, PaymentStatus } from '../database/enums';

// All student-portal persistence behind one seam.
@Injectable()
export class PortalRepository {
  constructor(
    @InjectRepository(Student) private readonly studentRepo: Repository<Student>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(Lesson) private readonly lessonRepo: Repository<Lesson>,
    @InjectRepository(Payment) private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(PortalResetToken)
    private readonly resetTokenRepo: Repository<PortalResetToken>,
  ) {}

  findStudentsByIdentifier(phone?: string, studentNumber?: string): Promise<Student[]> {
    const clauses: any[] = [];
    if (phone) clauses.push({ phone });
    if (studentNumber) clauses.push({ studentNumber });
    if (clauses.length === 0) return Promise.resolve([]);
    return this.studentRepo.find({ where: clauses });
  }

  findStudentByNumber(organizationId: string, studentNumber: string): Promise<Student | null> {
    return this.studentRepo.findOne({
      where: { organizationId, studentNumber },
      relations: { primaryBranch: true },
    });
  }

  findStudentById(id: string, organizationId: string): Promise<Student | null> {
    return this.studentRepo.findOne({
      where: { id, organizationId },
      relations: { primaryBranch: true },
    });
  }

  saveStudent(student: Student): Promise<Student> {
    return this.studentRepo.save(student);
  }

  findEnrollments(organizationId: string, studentId: string): Promise<Enrollment[]> {
    return this.enrollmentRepo.find({
      where: { organizationId, studentId },
      relations: { course: true, installments: true },
      order: { createdAt: 'DESC' },
    });
  }

  findLessons(organizationId: string, studentId: string): Promise<Lesson[]> {
    return this.lessonRepo.find({
      where: { organizationId, studentId },
      relations: { instructor: true },
      order: { scheduledStart: 'ASC' },
    });
  }

  // R76 — the first completed lesson the student has not yet confirmed.
  findFirstUnconfirmedLesson(organizationId: string, studentId: string): Promise<Lesson | null> {
    return this.lessonRepo.findOne({
      where: {
        organizationId,
        studentId,
        status: LessonStatus.COMPLETED,
        studentConfirmedAt: IsNull(),
      },
      relations: { instructor: true },
      order: { scheduledStart: 'ASC' },
    });
  }

  findLessonForStudent(organizationId: string, lessonId: string, studentId: string): Promise<Lesson | null> {
    return this.lessonRepo.findOne({ where: { id: lessonId, organizationId, studentId } });
  }

  saveLesson(lesson: Lesson): Promise<Lesson> {
    return this.lessonRepo.save(lesson);
  }

  findCompletedPaymentsForEnrollments(organizationId: string, enrollmentIds: string[]): Promise<Payment[]> {
    if (enrollmentIds.length === 0) return Promise.resolve([]);
    return this.paymentRepo
      .createQueryBuilder('p')
      .where('p.organizationId = :organizationId', { organizationId })
      .andWhere('p.enrollmentId IN (:...enrollmentIds)', { enrollmentIds })
      .andWhere('p.status = :status', { status: PaymentStatus.COMPLETED })
      .orderBy('p.receivedAt', 'DESC')
      .getMany();
  }

  saveResetToken(data: Partial<PortalResetToken>): Promise<PortalResetToken> {
    return this.resetTokenRepo.save(this.resetTokenRepo.create(data));
  }

  findLatestUnusedToken(organizationId: string, studentId: string): Promise<PortalResetToken | null> {
    return this.resetTokenRepo.findOne({
      where: { organizationId, studentId, used: false },
      order: { createdAt: 'DESC' },
    });
  }

  saveToken(token: PortalResetToken): Promise<PortalResetToken> {
    return this.resetTokenRepo.save(token);
  }
}
