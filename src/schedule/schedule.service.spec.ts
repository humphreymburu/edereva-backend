import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { LessonStatus, VehicleStatus } from '../database/enums';
import { Enrollment, Instructor, Vehicle } from '../database/entities/people.entities';
import { Lesson } from '../database/entities/scheduling.entities';
import { OrgContextService } from '../common/org-context.service';
import { LessonsRepository } from './lessons.repository';
import { ScheduleService } from './schedule.service';

describe('ScheduleService hard locks (REQ-SCH-002, REQ-NTSA-003)', () => {
  let service: ScheduleService;
  let lessonRepo: any;
  let instructor: any;
  let vehicle: any;

  const baseInput = {
    enrollmentId: 'en-1',
    instructorId: 'in-1',
    vehicleId: 've-1',
    scheduledStart: '2026-07-06T08:00:00.000Z',
    scheduledEnd: '2026-07-06T09:00:00.000Z',
  };

  beforeEach(async () => {
    instructor = {
      id: 'in-1',
      isActive: true,
      ntsaBadgeExpiry: '2026-12-31',
      fullName: 'Peter Kamau',
      primaryBranchId: 'br-1',
    };
    vehicle = {
      id: 've-1',
      status: VehicleStatus.ACTIVE,
      inspectionExpiry: '2026-12-31',
      registrationNumber: 'KDA 123A',
      primaryBranchId: 'br-1',
    };

    lessonRepo = {
      count: jest.fn(async () => 0),
      create: jest.fn((e: any) => e),
      save: jest.fn(async (e: any) => ({ ...e, id: 'le-new' })),
      find: jest.fn(async () => []),
    };
    const enrollmentRepo = {
      findOne: jest.fn(async () => ({
        id: 'en-1',
        organizationId: 'org-1',
        branchId: 'br-1',
        studentId: 'st-1',
      })),
    };
    const instructorRepo = { findOne: jest.fn(async () => instructor) };
    const vehicleRepo = { findOne: jest.fn(async () => vehicle) };

    const module = await Test.createTestingModule({
      providers: [
        ScheduleService,
        // The service depends on the repository seam; the seam wraps the raw
        // entity-repo mocks below.
        LessonsRepository,
        { provide: getRepositoryToken(Lesson), useValue: lessonRepo },
        { provide: getRepositoryToken(Enrollment), useValue: enrollmentRepo },
        { provide: getRepositoryToken(Instructor), useValue: instructorRepo },
        { provide: getRepositoryToken(Vehicle), useValue: vehicleRepo },
        { provide: OrgContextService, useValue: { requireOrgId: () => 'org-1', getCurrentOrgIdOrDevFallback: () => 'org-1' } },
      ],
    }).compile();

    service = module.get(ScheduleService);
  });

  it('creates a lesson when instructor and vehicle are fit and free', async () => {
    const lesson = await service.createLesson(baseInput);
    expect(lesson.id).toBe('le-new');
    expect(lessonRepo.save).toHaveBeenCalledTimes(1);
    const overlapCall = lessonRepo.count.mock.calls[0][0];
    expect(overlapCall.where.organizationId).toBe('org-1');
  });

  it('blocks an instructor whose NTSA badge expired before the lesson', async () => {
    instructor.ntsaBadgeExpiry = '2026-05-20'; // mock.js in-3 scenario
    await expect(service.createLesson(baseInput)).rejects.toThrow(ConflictException);
    await expect(service.createLesson(baseInput)).rejects.toThrow(/badge/i);
    expect(lessonRepo.save).not.toHaveBeenCalled();
  });

  it('blocks a vehicle whose inspection sticker lapsed', async () => {
    vehicle.inspectionExpiry = '2026-04-10';
    await expect(service.createLesson(baseInput)).rejects.toThrow(/inspection/i);
    expect(lessonRepo.save).not.toHaveBeenCalled();
  });

  it('blocks an instructor assigned to another branch', async () => {
    instructor.primaryBranchId = 'br-2';
    await expect(service.createLesson(baseInput)).rejects.toThrow(/different branch/i);
  });

  it('blocks a vehicle assigned to another branch', async () => {
    vehicle.primaryBranchId = 'br-2';
    await expect(service.createLesson(baseInput)).rejects.toThrow(/different branch/i);
  });

  it('blocks a vehicle that is not active (maintenance/accident/retired)', async () => {
    vehicle.status = VehicleStatus.MAINTENANCE;
    await expect(service.createLesson(baseInput)).rejects.toThrow(/not active/i);
  });

  it('blocks a double-booked instructor (overlapping live lesson)', async () => {
    lessonRepo.count = jest.fn(async (opts: any) => {
      const where = Array.isArray(opts.where) ? opts.where[0] : opts.where;
      return where.instructorId ? 1 : 0;
    });
    await expect(service.createLesson(baseInput)).rejects.toThrow(/double-book/i);
    expect(lessonRepo.save).not.toHaveBeenCalled();
  });

  it('blocks a double-booked vehicle', async () => {
    lessonRepo.count = jest.fn(async (opts: any) => {
      const where = Array.isArray(opts.where) ? opts.where[0] : opts.where;
      return where.vehicleId ? 1 : 0;
    });
    await expect(service.createLesson(baseInput)).rejects.toThrow(/double-book/i);
  });

  it('rejects an end time not after the start time (schema CHECK parity)', async () => {
    await expect(
      service.createLesson({ ...baseInput, scheduledEnd: baseInput.scheduledStart }),
    ).rejects.toThrow();
  });

  it('ignores cancelled/no-show lessons when checking overlaps', async () => {
    // The overlap query itself must exclude cancelled/no_show; assert the
    // service passes that filter down.
    await service.createLesson(baseInput);
    const overlapCall = lessonRepo.count.mock.calls[0][0];
    const where = Array.isArray(overlapCall.where) ? overlapCall.where[0] : overlapCall.where;
    expect(JSON.stringify(where.status)).toContain(LessonStatus.CANCELLED);
    expect(JSON.stringify(where.status)).toContain(LessonStatus.NO_SHOW);
  });
});
