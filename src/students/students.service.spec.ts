import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CatalogRepository } from '../catalog/catalog.repository';
import { OrgContextService } from '../common/org-context.service';
import {
  Enrollment,
  EnrollmentPayer,
  Installment,
  Payer,
  Student,
} from '../database/entities/people.entities';
import { StudentStatus } from '../database/enums';
import { LogbookEntry } from '../database/entities/scheduling.entities';
import { ExamAttempt } from '../database/entities/theory.entities';
import { Course } from '../database/entities/catalog.entities';
import { StudentsRepository } from './students.repository';
import { StudentsService } from './students.service';

describe('StudentsService tenant isolation', () => {
  function createHarness(initialOrgId = 'org-safeway') {
    let organizationId = initialOrgId;

    const createdStudents: Record<string, any[]> = {
      'org-safeway': [],
      'org-ngara': [],
    };

    const byOrg: Record<string, any> = {
      'org-safeway': {
        students: [
          {
            id: 'safe-stu-1',
            organizationId: 'org-safeway',
            fullName: 'Mary Njeri',
            phone: '0712345678',
            status: StudentStatus.ACTIVE,
            primaryBranchId: 'safe-br-1',
            enrollments: [
              {
                id: 'safe-enr-1',
                organizationId: 'org-safeway',
                courseId: 'safe-crs-1',
                totalFeeKes: '25000.00',
                status: 'ACTIVE',
                installments: [
                  { id: 'safe-inst-1', sequenceNo: 1, dueDate: '2026-01-01', amountDueKes: '25000.00', amountPaidKes: '10000.00', status: 'PARTIALLY_PAID' },
                ],
                enrollmentPayers: [],
              },
            ],
          },
        ],
        course: { id: 'safe-crs-1', name: 'Class B Full', requiredPracticalHours: 18, defaultFeeKes: '25000.00' },
      },
      'org-ngara': {
        students: [
          {
            id: 'ngara-stu-1',
            organizationId: 'org-ngara',
            fullName: 'Brian Kiprop',
            phone: '0723456789',
            status: StudentStatus.ACTIVE,
            primaryBranchId: 'ngara-br-1',
            enrollments: [
              {
                id: 'ngara-enr-1',
                organizationId: 'org-ngara',
                courseId: 'ngara-crs-1',
                totalFeeKes: '27000.00',
                status: 'ACTIVE',
                installments: [],
                enrollmentPayers: [],
              },
            ],
          },
        ],
        course: { id: 'ngara-crs-1', name: 'Class B Full', requiredPracticalHours: 18, defaultFeeKes: '27000.00' },
      },
    };

    let nextStuId = 100;

    const studentRepo = {
      find: jest.fn(async (opts: any) => {
        const org = byOrg[opts.where.organizationId];
        if (!org) return [];
        let results = [...org.students, ...createdStudents[opts.where.organizationId]];
        if (opts.where.status) results = results.filter((s: any) => s.status === opts.where.status);
        if (opts.where.primaryBranchId) results = results.filter((s: any) => s.primaryBranchId === opts.where.primaryBranchId);
        return results;
      }),
      findOne: jest.fn(async (opts: any) => {
        const org = byOrg[opts.where.organizationId];
        if (!org) return null;
        const all = [...org.students, ...createdStudents[opts.where.organizationId]];
        return all.find((s: any) =>
          (opts.where.id ? s.id === opts.where.id : true) &&
          (opts.where.registrationRequestId ? s.registrationRequestId === opts.where.registrationRequestId : true)
        ) ?? null;
      }),
      save: jest.fn(async (data: any) => {
        const id = data.id ?? `new-stu-${nextStuId++}`;
        const record = { ...data, id, enrollments: data.enrollments ?? [] };
        createdStudents[data.organizationId]?.push(record);
        return record;
      }),
      create: jest.fn((data: any) => data),
      findAndCount: jest.fn(async () => [[], 0]),
    };

    const enrollmentRepo = {
      find: jest.fn(async () => []),
      findOne: jest.fn(async () => null),
      save: jest.fn(async (data: any) => ({ ...data, id: 'new-enr' })),
      create: jest.fn((data: any) => data),
    };

    const payerRepo = {
      findOne: jest.fn(async () => null),
      save: jest.fn(async (data: any) => ({ ...data, id: 'new-payer' })),
      create: jest.fn((data: any) => data),
    };

    const enrollmentPayerRepo = {
      save: jest.fn(async (data: any) => ({ ...data, id: 'new-ep' })),
      create: jest.fn((data: any) => data),
    };

    const installmentRepo = {
      save: jest.fn(async (data: any) => ({ ...data, id: 'new-inst' })),
      create: jest.fn((data: any) => data),
    };

    const logbookRepo = {
      createQueryBuilder: jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([]),
      })),
    };

    const examAttemptRepo = {
      createQueryBuilder: jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        groupBy: jest.fn().mockReturnThis(),
        getRawMany: jest.fn().mockResolvedValue([]),
      })),
    };

    const catalogRepo = {
      findCourseById: jest.fn(async (orgId: string, id: string) => {
        const org = byOrg[orgId];
        if (!org) return null;
        return org.course?.id === id ? org.course : null;
      }),
      findBranchById: jest.fn(async (orgId: string, id: string) => {
        const org = byOrg[orgId];
        if (!org) return null;
        const branch = org.students.find((s: any) => s.primaryBranchId === id);
        return branch ? { id, organizationId: orgId } : null;
      }),
    };

    const studentsRepo = new StudentsRepository(
      studentRepo as any,
      enrollmentRepo as any,
      payerRepo as any,
      enrollmentPayerRepo as any,
      installmentRepo as any,
      logbookRepo as any,
      examAttemptRepo as any,
    );

    const dataSource = {
      getRepository: jest.fn((target: any) => target.name === 'Student' ? studentRepo : null),
      transaction: jest.fn(async (cb: any) => {
        const queryRunner = {
          manager: {
            getRepository: jest.fn((target: any) => {
              if (target.name === 'Student') return studentRepo;
              if (target.name === 'Enrollment') return enrollmentRepo;
              if (target.name === 'Installment') return installmentRepo;
              if (target.name === 'Payer') return payerRepo;
              if (target.name === 'EnrollmentPayer') return enrollmentPayerRepo;
              return studentRepo;
            }),
          },
        };
        return cb(queryRunner.manager);
      }),
    };

    const service = new StudentsService(
      { requireOrgId: () => organizationId } as any,
      studentsRepo,
      catalogRepo as any,
      dataSource as any,
    );

    return {
      service,
      studentsRepo,
      catalogRepo,
      studentRepo,
      setOrg: (next: string) => { organizationId = next; },
    };
  }

  it('lists only the current organization students', async () => {
    const harness = createHarness('org-safeway');
    const safeway = await harness.service.list();
    expect(safeway).toHaveLength(1);
    expect(safeway[0].id).toBe('safe-stu-1');

    harness.setOrg('org-ngara');
    const ngara = await harness.service.list();
    expect(ngara).toHaveLength(1);
    expect(ngara[0].id).toBe('ngara-stu-1');
  });

  it('does not find a student from another organization', async () => {
    const harness = createHarness('org-safeway');
    await expect(harness.service.get('ngara-stu-1')).rejects.toThrow(/not found/i);
  });

  it('finds a student within the correct organization', async () => {
    const harness = createHarness('org-safeway');
    const student = await harness.service.get('safe-stu-1');
    expect(student.id).toBe('safe-stu-1');
    expect(student.full_name).toBe('Mary Njeri');
  });

  it('creates a student in the correct organization', async () => {
    const harness = createHarness('org-safeway');
    const student = await harness.service.create({
      full_name: 'New Student',
      phone: '0711111111',
      course_id: 'safe-crs-1',
      branch_id: 'safe-br-1',
    } as any);
    expect(student.id).toBeTruthy();
    expect(harness.catalogRepo.findCourseById).toHaveBeenCalledWith('org-safeway', 'safe-crs-1');
    expect(harness.catalogRepo.findBranchById).toHaveBeenCalledWith('org-safeway', 'safe-br-1');
  });

  it('returns the original student when a registration request is retried', async () => {
    const harness = createHarness('org-safeway');
    const input = {
      registration_request_id: '11111111-1111-4111-8111-111111111111',
      full_name: 'Retry Student', phone: '0711111111', course_id: 'safe-crs-1', branch_id: 'safe-br-1',
    } as any;
    const first = await harness.service.create(input);
    const second = await harness.service.create(input);
    expect(second.id).toBe(first.id);
    expect(harness.studentRepo.save).toHaveBeenCalledTimes(1);
  });

  it('rejects creation when course belongs to another organization', async () => {
    const harness = createHarness('org-safeway');
    await expect(
      harness.service.create({
        full_name: 'New Student',
        phone: '0711111111',
        course_id: 'ngara-crs-1',
        branch_id: 'safe-br-1',
      } as any),
    ).rejects.toThrow(/not found/i);
  });

  it('rejects creation when branch belongs to another organization', async () => {
    const harness = createHarness('org-safeway');
    await expect(
      harness.service.create({
        full_name: 'New Student',
        phone: '0711111111',
        course_id: 'safe-crs-1',
        branch_id: 'ngara-br-1',
      } as any),
    ).rejects.toThrow(/not found/i);
  });
});
