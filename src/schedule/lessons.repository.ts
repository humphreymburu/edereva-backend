import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, FindOptionsWhere, In, LessThan, MoreThan, Not, Repository } from 'typeorm';
import { Enrollment, Instructor, Vehicle } from '../database/entities/people.entities';
import { Lesson } from '../database/entities/scheduling.entities';
import { LessonStatus } from '../database/enums';

// Statuses that do NOT hold a slot (mirrors the schema.sql §12 EXCLUDE WHERE
// clause). Exported so the filter itself stays testable without a database.
export const NON_BLOCKING_STATUSES = [LessonStatus.CANCELLED, LessonStatus.NO_SHOW];

export function overlapWhere(
  resource: { instructorId?: string; vehicleId?: string },
  start: Date,
  end: Date,
): FindOptionsWhere<Lesson> {
  return {
    ...resource,
    status: Not(In(NON_BLOCKING_STATUSES)),
    scheduledStart: LessThan(end),
    scheduledEnd: MoreThan(start),
  };
}

// Scheduling persistence: lessons plus the fitness lookups (enrollment,
// instructor, vehicle) the hard-block rules need.
@Injectable()
export class LessonsRepository {
  constructor(
    @InjectRepository(Lesson) private readonly lessonRepo: Repository<Lesson>,
    @InjectRepository(Enrollment) private readonly enrollmentRepo: Repository<Enrollment>,
    @InjectRepository(Instructor) private readonly instructorRepo: Repository<Instructor>,
    @InjectRepository(Vehicle) private readonly vehicleRepo: Repository<Vehicle>,
  ) {}

  findEnrollmentById(organizationId: string, id: string): Promise<Enrollment | null> {
    return this.enrollmentRepo.findOne({ where: { id, organizationId } });
  }

  findInstructorById(organizationId: string, id: string): Promise<Instructor | null> {
    return this.instructorRepo.findOne({ where: { id, organizationId } });
  }

  findInstructorForStaff(
    organizationId: string,
    staff: { id?: string | null; email?: string | null; phone?: string | null },
  ): Promise<Instructor | null> {
    const where: any[] = [];
    if (staff.id) where.push({ organizationId, staffUserId: staff.id });
    if (staff.email) where.push({ organizationId, email: staff.email });
    if (staff.phone) where.push({ organizationId, phone: staff.phone });
    if (where.length === 0) return Promise.resolve(null);
    return this.instructorRepo.findOne({ where });
  }

  findVehicleById(organizationId: string, id: string): Promise<Vehicle | null> {
    return this.vehicleRepo.findOne({ where: { id, organizationId } });
  }

  countOverlapping(
    organizationId: string,
    resource: { instructorId?: string; vehicleId?: string; studentId?: string },
    start: Date,
    end: Date,
  ): Promise<number> {
    return this.lessonRepo.count({ where: { organizationId, ...overlapWhere(resource, start, end) } });
  }

  findLessonById(organizationId: string, id: string): Promise<Lesson | null> {
    return this.lessonRepo.findOne({ where: { id, organizationId } });
  }

  saveNew(data: Partial<Lesson>): Promise<Lesson> {
    return this.lessonRepo.save(this.lessonRepo.create(data));
  }

  save(lesson: Lesson): Promise<Lesson> {
    return this.lessonRepo.save(lesson);
  }

  findForDay(
    organizationId: string,
    dayStart: Date,
    dayEnd: Date,
    branchId?: string,
    instructorId?: string,
  ): Promise<Lesson[]> {
    return this.lessonRepo.find({
      where: {
        organizationId,
        scheduledStart: Between(dayStart, new Date(dayEnd.getTime() - 1)),
        ...(branchId ? { branchId } : {}),
        ...(instructorId ? { instructorId } : {}),
      },
      relations: { student: true, instructor: true, vehicle: true },
      order: { scheduledStart: 'ASC' },
    });
  }
}
