import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrgContextService } from '../common/org-context.service';
import { StaffUser } from '../database/entities/identity.entities';
import { Lesson } from '../database/entities/scheduling.entities';
import { LessonStatus, LessonType, VehicleStatus } from '../database/enums';
import { LessonsRepository } from './lessons.repository';

export interface CreateLessonInput {
  enrollmentId: string;
  instructorId?: string | null;
  vehicleId?: string | null;
  lessonType?: LessonType;
  scheduledStart: string;
  scheduledEnd: string;
  createdBy?: string | null;
}

const NAIROBI_TIME = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Nairobi',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

// Hard locks (REQ-SCH-002 / REQ-NTSA-003) enforced here; the DB-level GiST
// constraints from schema.sql §12 remain the production backstop.
@Injectable()
export class ScheduleService {
  constructor(
    private readonly lessonsRepo: LessonsRepository,
    private readonly orgContext: OrgContextService,
  ) {}

  async createLesson(input: CreateLessonInput): Promise<Lesson> {
    const organizationId = this.orgContext.requireOrgId();
    const start = new Date(input.scheduledStart);
    const end = new Date(input.scheduledEnd);
    if (!(end.getTime() > start.getTime())) {
      throw new BadRequestException('scheduledEnd must be after scheduledStart');
    }

    const enrollment = await this.lessonsRepo.findEnrollmentById(organizationId, input.enrollmentId);
    if (!enrollment) {
      throw new NotFoundException(`Enrollment ${input.enrollmentId} not found`);
    }

    const lessonDate = start.toISOString().slice(0, 10);

    if (input.instructorId) {
      const instructor = await this.lessonsRepo.findInstructorById(organizationId, input.instructorId);
      if (!instructor) throw new NotFoundException('Instructor not found');
      if (!instructor.isActive) {
        throw new ConflictException('Instructor is not active — cannot schedule lesson');
      }
      if (instructor.primaryBranchId && instructor.primaryBranchId !== enrollment.branchId) {
        throw new ConflictException('Instructor belongs to a different branch');
      }
      // REQ-NTSA-003 hard block, same rule as fn_block_unfit_scheduling().
      if (instructor.ntsaBadgeExpiry && instructor.ntsaBadgeExpiry < lessonDate) {
        throw new ConflictException(
          `Instructor NTSA badge expired (${instructor.ntsaBadgeExpiry}) — cannot schedule lesson`,
        );
      }
      await this.assertNoOverlap(organizationId, { instructorId: input.instructorId }, start, end, 'Instructor');
    }

    if (input.vehicleId) {
      const vehicle = await this.lessonsRepo.findVehicleById(organizationId, input.vehicleId);
      if (!vehicle) throw new NotFoundException('Vehicle not found');
      if (vehicle.status !== VehicleStatus.ACTIVE) {
        throw new ConflictException(
          `Vehicle is not active (status=${vehicle.status}) — cannot schedule lesson`,
        );
      }
      if (vehicle.primaryBranchId && vehicle.primaryBranchId !== enrollment.branchId) {
        throw new ConflictException('Vehicle belongs to a different branch');
      }
      if (vehicle.inspectionExpiry && vehicle.inspectionExpiry < lessonDate) {
        throw new ConflictException(
          `Vehicle inspection sticker expired (${vehicle.inspectionExpiry}) — cannot schedule lesson`,
        );
      }
      await this.assertNoOverlap(organizationId, { vehicleId: input.vehicleId }, start, end, 'Vehicle');
    }

    // Student must not have another lesson in the same slot
    await this.assertNoOverlap(organizationId, { studentId: enrollment.studentId }, start, end, 'Student');

    return this.lessonsRepo.saveNew({
      organizationId: enrollment.organizationId,
      branchId: enrollment.branchId,
      enrollmentId: enrollment.id,
      studentId: enrollment.studentId,
      instructorId: input.instructorId ?? null,
      vehicleId: input.vehicleId ?? null,
      lessonType: input.lessonType ?? LessonType.PRACTICAL,
      scheduledStart: start,
      scheduledEnd: end,
      status: LessonStatus.SCHEDULED,
      createdBy: input.createdBy ?? null,
    });
  }

  // Today's grid for the clerk view, shaped like frontend mock.js LESSONS.
  async listToday(branchId?: string, instructorId?: string) {
    const organizationId = this.orgContext.requireOrgId();
    const nairobiDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date());
    const dayStart = new Date(`${nairobiDate}T00:00:00+03:00`);
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

    const lessons = await this.lessonsRepo.findForDay(organizationId, dayStart, dayEnd, branchId, instructorId);

    return lessons.map((l) => ({
      id: l.id,
      student: l.student?.fullName ?? null,
      instructor_id: l.instructorId,
      instructor: l.instructor?.fullName ?? null,
      vehicle_id: l.vehicleId,
      vehicle: l.vehicle?.registrationNumber ?? null,
      start: NAIROBI_TIME.format(l.scheduledStart),
      end: NAIROBI_TIME.format(l.scheduledEnd),
      type: l.lessonType,
      status: l.status,
      attendance: this.attendanceState(l.studentConfirmedAt, l.instructorConfirmedAt),
    }));
  }

  async instructorIdForStaff(user: StaffUser): Promise<string | null> {
    const instructor = await this.lessonsRepo.findInstructorForStaff(this.orgContext.requireOrgId(), {
      id: user.id,
      email: user.email,
      phone: user.phone,
    });
    return instructor?.id ?? null;
  }

  private attendanceState(
    studentConfirmedAt: Date | null,
    instructorConfirmedAt: Date | null,
  ): string {
    if (instructorConfirmedAt) return 'Confirmed';
    if (studentConfirmedAt) return 'Awaiting Instructor Approval';
    return 'Not Confirmed';
  }

  async startLesson(id: string, actorInstructorId?: string | null): Promise<Lesson> {
    const lesson = await this.findLessonOrFail(id);
    this.assertInstructorOwnsLesson(lesson, actorInstructorId);
    if (lesson.status !== LessonStatus.SCHEDULED) {
      throw new BadRequestException(`Cannot start lesson in status ${lesson.status}`);
    }
    lesson.status = LessonStatus.IN_PROGRESS;
    lesson.actualStart = new Date();
    return this.lessonsRepo.save(lesson);
  }

  async completeLesson(id: string, logbookEntry?: string, actorInstructorId?: string | null): Promise<Lesson> {
    const lesson = await this.findLessonOrFail(id);
    this.assertInstructorOwnsLesson(lesson, actorInstructorId);
    if (lesson.status !== LessonStatus.IN_PROGRESS) {
      throw new BadRequestException(`Cannot complete lesson in status ${lesson.status}`);
    }
    lesson.status = LessonStatus.COMPLETED;
    lesson.actualEnd = new Date();
    lesson.notes = logbookEntry ?? null;
    return this.lessonsRepo.save(lesson);
  }

  async cancelLesson(id: string, reason?: string, actorInstructorId?: string | null): Promise<Lesson> {
    const lesson = await this.findLessonOrFail(id);
    this.assertInstructorOwnsLesson(lesson, actorInstructorId);
    if ([LessonStatus.COMPLETED, LessonStatus.CANCELLED].includes(lesson.status)) {
      throw new BadRequestException(`Cannot cancel lesson in status ${lesson.status}`);
    }
    lesson.status = LessonStatus.CANCELLED;
    lesson.cancellationReason = reason ?? null;
    return this.lessonsRepo.save(lesson);
  }

  async markNoShow(id: string, reason?: string, actorInstructorId?: string | null): Promise<Lesson> {
    const lesson = await this.findLessonOrFail(id);
    this.assertInstructorOwnsLesson(lesson, actorInstructorId);
    if (lesson.status !== LessonStatus.SCHEDULED) {
      throw new BadRequestException(`Cannot mark no-show in status ${lesson.status}`);
    }
    lesson.status = LessonStatus.NO_SHOW;
    lesson.cancellationReason = reason ?? null;
    return this.lessonsRepo.save(lesson);
  }

  async confirmAttendanceByInstructor(id: string, actorInstructorId?: string | null): Promise<Lesson> {
    const lesson = await this.findLessonOrFail(id);
    this.assertInstructorOwnsLesson(lesson, actorInstructorId);
    if (lesson.status !== LessonStatus.COMPLETED) {
      throw new BadRequestException('Only completed lessons can be confirmed');
    }
    if (!lesson.studentConfirmedAt) {
      throw new BadRequestException('Student has not yet confirmed attendance');
    }
    if (lesson.instructorConfirmedAt) {
      throw new BadRequestException('Attendance already confirmed by instructor');
    }
    lesson.instructorConfirmedAt = new Date();
    return this.lessonsRepo.save(lesson);
  }

  async rescheduleLesson(
    id: string,
    scheduledStart: string,
    scheduledEnd: string,
    actorInstructorId?: string | null,
  ): Promise<Lesson> {
    const lesson = await this.findLessonOrFail(id);
    this.assertInstructorOwnsLesson(lesson, actorInstructorId);
    if (lesson.status !== LessonStatus.SCHEDULED) {
      throw new BadRequestException(`Cannot reschedule lesson in status ${lesson.status}`);
    }

    const start = new Date(scheduledStart);
    const end = new Date(scheduledEnd);
    if (!(end.getTime() > start.getTime())) {
      throw new BadRequestException('scheduledEnd must be after scheduledStart');
    }

    const organizationId = this.orgContext.requireOrgId();
    const lessonDate = start.toISOString().slice(0, 10);

    if (lesson.instructorId) {
      const instructor = await this.lessonsRepo.findInstructorById(organizationId, lesson.instructorId);
      if (instructor && instructor.ntsaBadgeExpiry && instructor.ntsaBadgeExpiry < lessonDate) {
        throw new ConflictException(
          `Instructor NTSA badge expired (${instructor.ntsaBadgeExpiry}) — cannot reschedule lesson`,
        );
      }
      await this.assertNoOverlap(organizationId, { instructorId: lesson.instructorId }, start, end, 'Instructor', id);
    }

    if (lesson.vehicleId) {
      const vehicle = await this.lessonsRepo.findVehicleById(organizationId, lesson.vehicleId);
      if (vehicle && vehicle.inspectionExpiry && vehicle.inspectionExpiry < lessonDate) {
        throw new ConflictException(
          `Vehicle inspection sticker expired (${vehicle.inspectionExpiry}) — cannot reschedule lesson`,
        );
      }
      await this.assertNoOverlap(organizationId, { vehicleId: lesson.vehicleId }, start, end, 'Vehicle', id);
    }

    await this.assertNoOverlap(organizationId, { studentId: lesson.studentId }, start, end, 'Student', id);

    lesson.scheduledStart = start;
    lesson.scheduledEnd = end;
    return this.lessonsRepo.save(lesson);
  }

  private async findLessonOrFail(id: string): Promise<Lesson> {
    const organizationId = this.orgContext.requireOrgId();
    const lesson = await this.lessonsRepo.findLessonById(organizationId, id);
    if (!lesson) throw new NotFoundException(`Lesson ${id} not found`);
    return lesson;
  }

  private assertInstructorOwnsLesson(lesson: Lesson, actorInstructorId?: string | null) {
    if (actorInstructorId === undefined) return;
    if (!actorInstructorId || lesson.instructorId !== actorInstructorId) {
      throw new ForbiddenException('Lesson is not assigned to this instructor');
    }
  }

  private async assertNoOverlap(
    organizationId: string,
    resource: { instructorId?: string; vehicleId?: string; studentId?: string },
    start: Date,
    end: Date,
    label: string,
    excludeLessonId?: string,
  ) {
    const clashes = await this.lessonsRepo.countOverlapping(organizationId, resource, start, end);
    const count = excludeLessonId ? clashes - (await this.isSelf(excludeLessonId, resource, start, end) ? 1 : 0) : clashes;
    if (count > 0) {
      throw new ConflictException(`${label} is double-booked for that slot`);
    }
  }

  // Check if the overlap count includes the lesson being rescheduled
  private async isSelf(
    lessonId: string,
    resource: { instructorId?: string; vehicleId?: string; studentId?: string },
    start: Date,
    end: Date,
  ): Promise<boolean> {
    const lesson = await this.lessonsRepo.findLessonById(this.orgContext.requireOrgId(), lessonId);
    if (!lesson) return false;
    return (
      lesson.scheduledStart.getTime() === start.getTime() &&
      lesson.scheduledEnd.getTime() === end.getTime()
    );
  }
}
