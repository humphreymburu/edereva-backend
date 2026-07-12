// Development seed for local API smoke tests. By default it refuses to run
// if an organization already exists. Set RESET_SEED=true to intentionally
// drop and recreate the local dev schema before seeding.
//
//   createdb edereva && npm run seed
//   RESET_SEED=true npm run seed

import 'reflect-metadata';
import * as fs from 'fs';
import { randomBytes } from 'crypto';
import { DataSource, EntityManager } from 'typeorm';
import {
  CorporateCompany,
  Course,
  DrivingCategory,
  DrivingStage,
  ProductCategory,
  StudyMode,
} from './entities/catalog.entities';
import { ExpenseCategory } from './entities/finance.entities';
import { PlatformUser } from './entities/platform.entities';
import {
  Branch,
  Organization,
  OrganizationBranding,
  OrganizationSettings,
  SaasUsageRecord,
  StaffUser,
  Subscription,
  SubscriptionPlan,
} from './entities/identity.entities';
import {
  Enrollment,
  EnrollmentPayer,
  Installment,
  Instructor,
  Lead,
  Payer,
  Student,
  Vehicle,
} from './entities/people.entities';
import { PublicApplication, PublicEnquiry } from './entities/public-intake.entities';
import { Lesson, LogbookEntry } from './entities/scheduling.entities';
import { hashPassword } from '../portal/password.util';
import {
  ExamAttempt,
  TheoryCategory,
  TheoryQuestion,
  TheoryQuestionOption,
} from './entities/theory.entities';
import {
  EnrollmentStatus,
  InstallmentStatus,
  LeadChannel,
  LeadStatus,
  PayerRelationship,
  PlatformRole,
  PlatformUserStatus,
  PublicApplicantKind,
  PublicEmailStatus,
  PublicEnquiryStatus,
  PublicProductType,
  PublicRecordStatus,
  StaffRole,
  StaffStatus,
  StudentStatus,
  SubscriptionStatus,
  SubscriptionTier,
  UsageMetric,
  VehicleStatus,
} from './enums';

function env(name: string, fallback: string): string {
  const fromFile = (() => {
    try {
      const raw = fs.readFileSync(`${__dirname}/../../.env`, 'utf8');
      const line = raw.split('\n').find((l) => l.startsWith(`${name}=`));
      return line?.slice(name.length + 1).trim();
    } catch {
      return undefined;
    }
  })();
  return process.env[name] ?? fromFile ?? fallback;
}

function envOptional(name: string): string | undefined {
  const fromFile = (() => {
    try {
      const raw = fs.readFileSync(`${__dirname}/../../.env`, 'utf8');
      const line = raw.split('\n').find((l) => l.startsWith(`${name}=`));
      return line?.slice(name.length + 1).trim();
    } catch {
      return undefined;
    }
  })();
  return process.env[name] ?? fromFile;
}

function envFlag(name: string): boolean {
  return ['1', 'true', 'yes', 'on'].includes((process.env[name] ?? '').trim().toLowerCase());
}

function staffAdminSeed() {
  const email = env('STAFF_ADMIN_EMAIL', 'admin@edereva.local').trim().toLowerCase();
  const configuredPassword = envOptional('STAFF_ADMIN_PASSWORD');
  const password = configuredPassword ?? randomBytes(18).toString('base64url');
  return { email, password, generated: !configuredPassword };
}

async function ensureStaffAdmin(em: EntityManager, organizationId: string) {
  const { email, password, generated } = staffAdminSeed();
  const existing = await em.findOne(StaffUser, { where: { email } });
  if (existing) return;
  await em.save(
    em.create(StaffUser, {
      organizationId,
      fullName: 'Edereva Admin',
      email,
      phone: '254700000000',
      passwordHash: hashPassword(password),
      role: StaffRole.ADMIN,
      status: StaffStatus.ACTIVE,
    }),
  );
  if (generated) {
    console.log(`Generated STAFF_ADMIN_PASSWORD for ${email}: ${password}`);
  }
}

function platformOwnerSeed() {
  const email = env('PLATFORM_OWNER_EMAIL', 'platform@edereva.local').trim().toLowerCase();
  const configuredPassword = envOptional('PLATFORM_OWNER_PASSWORD');
  const password = configuredPassword ?? randomBytes(18).toString('base64url');
  return { email, password, generated: !configuredPassword };
}

async function ensurePlatformOwner(em: EntityManager) {
  const { email, password, generated } = platformOwnerSeed();
  const existing = await em.findOne(PlatformUser, { where: { email } });
  if (existing) return;
  await em.save(
    em.create(PlatformUser, {
      fullName: 'Platform Owner',
      email,
      phone: null,
      passwordHash: hashPassword(password),
      role: PlatformRole.PLATFORM_OWNER,
      status: PlatformUserStatus.ACTIVE,
    }),
  );
  if (generated) {
    console.log(`Generated PLATFORM_OWNER_PASSWORD for ${email}: ${password}`);
  }
}

async function upsertSubscriptionPlan(
  em: EntityManager,
  code: SubscriptionTier,
  values: Omit<Partial<SubscriptionPlan>, 'id' | 'code'>,
): Promise<SubscriptionPlan> {
  const repo = em.getRepository(SubscriptionPlan);
  const existing = await repo.findOne({ where: { code } });
  return repo.save(repo.create({ ...existing, code, ...values }));
}

async function ensureTenantSaas(
  em: EntityManager,
  organizationId: string,
  branding: { subdomain?: string; logoPath?: string } = {},
) {
  await upsertSubscriptionPlan(em, SubscriptionTier.STARTER, {
    name: 'Starter',
    priceKesMonthly: '3500.00',
    includedSms: 250,
    maxBranches: 1,
    maxInstructors: 5,
    maxStudents: 250,
    maxVehicles: 5,
    maxUsers: 8,
    maxStorageMb: 1024,
    features: { reports: 'basic', publicApplications: true, whatsapp: false },
    isActive: true,
  });
  const growth = await upsertSubscriptionPlan(em, SubscriptionTier.GROWTH, {
    name: 'Growth',
    priceKesMonthly: '8500.00',
    includedSms: 1000,
    maxBranches: 3,
    maxInstructors: 20,
    maxStudents: 1500,
    maxVehicles: 25,
    maxUsers: 30,
    maxStorageMb: 5120,
    features: { reports: 'branch', publicApplications: true, whatsapp: true },
    isActive: true,
  });
  await upsertSubscriptionPlan(em, SubscriptionTier.PRO, {
    name: 'Pro',
    priceKesMonthly: '18000.00',
    includedSms: 5000,
    maxBranches: 10,
    maxInstructors: 75,
    maxStudents: 7500,
    maxVehicles: 100,
    maxUsers: 120,
    maxStorageMb: 20480,
    features: { reports: 'advanced', publicApplications: true, whatsapp: true, ai: true },
    isActive: true,
  });
  await upsertSubscriptionPlan(em, SubscriptionTier.ENTERPRISE, {
    name: 'Enterprise',
    priceKesMonthly: '0.00',
    includedSms: 20000,
    maxBranches: null,
    maxInstructors: null,
    maxStudents: null,
    maxVehicles: null,
    maxUsers: null,
    maxStorageMb: null,
    features: { reports: 'custom', publicApplications: true, whatsapp: true, ai: true, sla: true },
    isActive: true,
  });

  await em.save(
    em.create(OrganizationSettings, {
      organizationId,
      defaultLessonDurationMinutes: 60,
      bookingWindowDays: 45,
      cancellationCutoffHours: 12,
      minimumDepositPercent: '30.00',
      allowOnlineBooking: true,
      bookingHours: {
        monFri: { opens: '07:00', closes: '18:00' },
        sat: { opens: '08:00', closes: '14:00' },
        sun: { closed: true },
      },
      paymentRules: {
        minimumDepositPercent: 30,
        installments: [30, 40, 30],
        lateFeeKes: 250,
      },
      instructorAvailabilityRules: {
        maxLessonsPerDay: 8,
        breakMinutesBetweenLessons: 15,
      },
      notificationSettings: {
        sms: true,
        whatsapp: true,
        paymentReminderDaysBeforeDue: [7, 3, 1],
      },
      applicationAllowedProductTypes: [
        PublicProductType.LEARNER,
        PublicProductType.PREMIER,
        PublicProductType.REFRESHER,
        PublicProductType.ASSESSMENT,
      ],
    }),
  );

  await em.save(
    em.create(OrganizationBranding, {
      organizationId,
      logoUrl: `https://cdn.example.com/${branding.logoPath ?? 'drivva-demo'}/logo.png`,
      faviconUrl: 'https://cdn.example.com/edereva-demo/favicon.png',
      primaryColor: '#0F766E',
      secondaryColor: '#111827',
      accentColor: '#F59E0B',
      receiptTemplateUrl: 'https://cdn.example.com/edereva-demo/templates/receipt.html',
      certificateTemplateUrl: 'https://cdn.example.com/edereva-demo/templates/certificate.html',
      invoiceTemplateUrl: 'https://cdn.example.com/edereva-demo/templates/invoice.html',
      subdomain: branding.subdomain ?? 'safeway',
      customDomain: null,
    }),
  );

  const subscriptionRepo = em.getRepository(Subscription);
  const existingSubscription = await subscriptionRepo.findOne({ where: { organizationId } });
  await subscriptionRepo.save(
    subscriptionRepo.create({
      ...existingSubscription,
      organizationId,
      planId: growth.id,
      status: SubscriptionStatus.ACTIVE,
      trialEndsAt: null,
      currentPeriodStart: '2026-07-01',
      currentPeriodEnd: '2026-07-31',
      accessRestricted: false,
      restrictedAt: null,
      restrictionReason: null,
    }),
  );
}

async function main() {
  const dataSource = new DataSource({
    type: 'postgres',
    url: env('DATABASE_URL', 'postgres://postgres:postgres@localhost:5432/edereva'),
    entities: [`${__dirname}/entities/*.entities.{ts,js}`],
    synchronize: true, // dev-only: code-first schema creation
  });
  await dataSource.initialize();

  if (envFlag('RESET_SEED')) {
    console.log('RESET_SEED=true — dropping and recreating local dev schema before seeding.');
    await dataSource.dropDatabase();
    await dataSource.synchronize();
  }

  await ensurePlatformOwner(dataSource.manager);

  const orgs = await dataSource.getRepository(Organization).count();
  if (orgs > 0) {
    const org = await dataSource.getRepository(Organization).findOne({ where: {} });
    if (org) {
      await ensureStaffAdmin(dataSource.manager, org.id);
      await ensureTenantSaas(dataSource.manager, org.id, { subdomain: 'safeway', logoPath: 'safeway-demo' });
    }
    console.log('Organization already seeded — ensured staff admin and tenant SaaS profile, then aborted full reseed.');
    await dataSource.destroy();
    return;
  }

  await dataSource.transaction(async (em) => {
    const org = await em.save(
      em.create(Organization, {
        name: 'Safeway Driving School',
        legalName: 'Safeway Driving School Ltd',
        primaryPhone: '254700000001',
        email: 'owner@safeway.local',
        country: 'KE',
      }),
    );
    const orgId = org.id;

    await ensureStaffAdmin(em, orgId);
    await ensureTenantSaas(em, orgId, { subdomain: 'safeway', logoPath: 'safeway-demo' });

    const [ngara, thikaRoad, kasarani] = await em.save([
      em.create(Branch, { organizationId: orgId, name: 'Ngara', code: 'NGR', town: 'Nairobi' }),
      em.create(Branch, { organizationId: orgId, name: 'CBD', code: 'CBD', town: 'Nairobi' }),
      em.create(Branch, { organizationId: orgId, name: 'Kasarani', code: 'KAS', town: 'Nairobi' }),
    ]);

    await em.save([
      em.create(StaffUser, {
        organizationId: orgId,
        fullName: 'Humphrey Owner',
        email: 'owner@edereva.local',
        phone: '254700000001',
        passwordHash: hashPassword('password123'),
        role: StaffRole.OWNER,
        status: StaffStatus.ACTIVE,
      }),
      em.create(StaffUser, {
        organizationId: orgId,
        fullName: 'Brian Branch Manager',
        email: 'manager.ngara@edereva.local',
        phone: '254700000002',
        passwordHash: hashPassword('password123'),
        role: StaffRole.BRANCH_MANAGER,
        status: StaffStatus.ACTIVE,
      }),
      em.create(StaffUser, {
        organizationId: orgId,
        fullName: 'Carol Receptionist',
        email: 'reception.ngara@edereva.local',
        phone: '254700000003',
        passwordHash: hashPassword('password123'),
        role: StaffRole.RECEPTIONIST,
        status: StaffStatus.ACTIVE,
      }),
    ]);

    const [classB, classBAuto, refresher] = await em.save([
      em.create(Course, {
        organizationId: orgId,
        name: 'Class B – Full Package',
        requiredPracticalHours: '30.0',
        defaultFeeKes: '25000.00',
      }),
      em.create(Course, {
        organizationId: orgId,
        name: 'Class B – Automatic',
        requiredPracticalHours: '20.0',
        defaultFeeKes: '22000.00',
      }),
      em.create(Course, {
        organizationId: orgId,
        name: 'Refresher (5 lessons)',
        requiredPracticalHours: '5.0',
        defaultFeeKes: '6000.00',
      }),
    ]);

    const [kamau, wanjiru, otieno] = await em.save([
      em.create(Instructor, {
        organizationId: orgId,
        primaryBranchId: ngara.id,
        fullName: 'Peter Kamau',
        phone: '254712000111',
        ntsaBadgeExpiry: '2026-11-02',
      }),
      em.create(Instructor, {
        organizationId: orgId,
        primaryBranchId: ngara.id,
        fullName: 'Grace Wanjiru',
        phone: '254712000222',
        ntsaBadgeExpiry: '2026-09-14',
      }),
      em.create(Instructor, {
        organizationId: orgId,
        primaryBranchId: thikaRoad.id,
        fullName: 'Samuel Otieno',
        phone: '254712000333',
        ntsaBadgeExpiry: '2026-05-20', // expired — exercises the hard block
      }),
    ]);

    const [vitz, note] = await em.save([
      em.create(Vehicle, {
        organizationId: orgId,
        primaryBranchId: ngara.id,
        registrationNumber: 'KDA 123A',
        make: 'Toyota',
        model: 'Vitz',
        status: VehicleStatus.ACTIVE,
        inspectionExpiry: '2026-12-01',
      }),
      em.create(Vehicle, {
        organizationId: orgId,
        primaryBranchId: ngara.id,
        registrationNumber: 'KDB 456B',
        make: 'Nissan',
        model: 'Note',
        status: VehicleStatus.ACTIVE,
        inspectionExpiry: '2026-08-19',
      }),
    ]);
    await em.save(
      em.create(Vehicle, {
        organizationId: orgId,
        primaryBranchId: kasarani.id,
        registrationNumber: 'KDC 789C',
        make: 'Toyota',
        model: 'Probox',
        status: VehicleStatus.MAINTENANCE,
        inspectionExpiry: '2026-04-10',
      }),
    );

    // ---- Students with multi-payer ledgers (mock.js STUDENTS) ------------
    interface SeedStudent {
      fullName: string;
      phone: string;
      nationalId: string;
      status: StudentStatus;
      branchId: string;
      courseId: string;
      totalFee: string;
      hours: string;
      mockScores: number[];
      payers: Array<{ relationship: PayerRelationship; fullName: string; phone: string | null }>;
      installments: Array<{ seq: number; due: string; dueKes: string; paidKes: string; status: InstallmentStatus }>;
    }
    const seedStudents: SeedStudent[] = [
      {
        fullName: 'Mary Njeri', phone: '254700111222', nationalId: '33445566',
        status: StudentStatus.ACTIVE, branchId: ngara.id, courseId: classB.id,
        totalFee: '25000.00', hours: '24.00', mockScores: [78],
        payers: [
          { relationship: PayerRelationship.MOTHER, fullName: 'Esther Njeri', phone: '254700111222' },
          { relationship: PayerRelationship.FATHER, fullName: 'John Mwangi', phone: '254700999888' },
        ],
        installments: [
          { seq: 1, due: '2026-05-01', dueKes: '10000.00', paidKes: '10000.00', status: InstallmentStatus.PAID },
          { seq: 2, due: '2026-06-15', dueKes: '8000.00', paidKes: '5000.00', status: InstallmentStatus.PARTIALLY_PAID },
          { seq: 3, due: '2026-07-15', dueKes: '7000.00', paidKes: '0.00', status: InstallmentStatus.SCHEDULED },
        ],
      },
      {
        fullName: 'Brian Kiprop', phone: '254701333444', nationalId: '29887766',
        status: StudentStatus.ACTIVE, branchId: ngara.id, courseId: classBAuto.id,
        totalFee: '22000.00', hours: '18.00', mockScores: [88],
        payers: [{ relationship: PayerRelationship.SELF, fullName: 'Brian Kiprop', phone: '254701333444' }],
        installments: [
          { seq: 1, due: '2026-05-10', dueKes: '22000.00', paidKes: '22000.00', status: InstallmentStatus.PAID },
        ],
      },
      {
        fullName: 'Aisha Mohamed', phone: '254702555666', nationalId: '31223344',
        status: StudentStatus.ENROLLED, branchId: thikaRoad.id, courseId: classB.id,
        totalFee: '25000.00', hours: '6.00', mockScores: [64],
        payers: [{ relationship: PayerRelationship.SPONSOR, fullName: 'Coastline SACCO', phone: null }],
        installments: [
          { seq: 1, due: '2026-06-20', dueKes: '5000.00', paidKes: '5000.00', status: InstallmentStatus.PAID },
          { seq: 2, due: '2026-07-20', dueKes: '20000.00', paidKes: '0.00', status: InstallmentStatus.OVERDUE },
        ],
      },
      {
        fullName: 'Dennis Omondi', phone: '254703777888', nationalId: '30112233',
        status: StudentStatus.GRADUATED, branchId: ngara.id, courseId: classB.id,
        totalFee: '25000.00', hours: '31.00', mockScores: [92],
        payers: [{ relationship: PayerRelationship.SELF, fullName: 'Dennis Omondi', phone: '254703777888' }],
        installments: [
          { seq: 1, due: '2026-04-01', dueKes: '25000.00', paidKes: '25000.00', status: InstallmentStatus.PAID },
        ],
      },
    ];

    const enrollmentsByStudent = new Map<string, Enrollment>();
    for (const [index, s] of seedStudents.entries()) {
      const student = await em.save(
        em.create(Student, {
          organizationId: orgId,
          primaryBranchId: s.branchId,
          // Dev portal credentials: SAFE-000N / edereva123 (seed only).
          studentNumber: `SAFE-${String(index + 1).padStart(4, '0')}`,
          email: `${s.fullName.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`,
          portalPinHash: hashPassword('edereva123'),
          fullName: s.fullName,
          phone: s.phone,
          nationalId: s.nationalId,
          status: s.status,
        }),
      );
      const enrollment = await em.save(
        em.create(Enrollment, {
          organizationId: orgId,
          branchId: s.branchId,
          studentId: student.id,
          courseId: s.courseId,
          totalFeeKes: s.totalFee,
          status:
            s.status === StudentStatus.GRADUATED
              ? EnrollmentStatus.COMPLETED
              : EnrollmentStatus.ACTIVE,
        }),
      );
      enrollmentsByStudent.set(s.fullName, enrollment);

      for (const p of s.payers) {
        let payer = p.phone
          ? await em.findOne(Payer, { where: { organizationId: orgId, phone: p.phone } })
          : null;
        if (!payer) {
          payer = await em.save(
            em.create(Payer, {
              organizationId: orgId,
              fullName: p.fullName,
              phone: p.phone,
              isCorporate: p.phone === null,
            }),
          );
        }
        await em.save(
          em.create(EnrollmentPayer, {
            enrollmentId: enrollment.id,
            payerId: payer.id,
            relationship: p.relationship,
          }),
        );
      }
      for (const i of s.installments) {
        await em.save(
          em.create(Installment, {
            enrollmentId: enrollment.id,
            sequenceNo: i.seq,
            dueDate: i.due,
            amountDueKes: i.dueKes,
            amountPaidKes: i.paidKes,
            status: i.status,
          }),
        );
      }
      await em.save(
        em.create(LogbookEntry, {
          organizationId: orgId,
          enrollmentId: enrollment.id,
          studentId: student.id,
          hoursLogged: s.hours,
          entryDate: '2026-06-30',
        }),
      );
      for (const score of s.mockScores) {
        await em.save(
          em.create(ExamAttempt, {
            studentId: student.id,
            score,
            totalQuestions: 100,
            passed: score >= 80,
            completedAt: new Date(),
          }),
        );
      }
    }

    // ---- Today's lessons (mock.js LESSONS) --------------------------------
    const today = new Date();
    const slot = (h: number) => {
      const d = new Date(today);
      d.setHours(h, 0, 0, 0);
      return d;
    };
    const lessonPlan: Array<{ student: string; instructorId: string; vehicleId: string; startH: number }> = [
      { student: 'Mary Njeri', instructorId: kamau.id, vehicleId: vitz.id, startH: 8 },
      { student: 'Brian Kiprop', instructorId: wanjiru.id, vehicleId: note.id, startH: 9 },
      { student: 'Aisha Mohamed', instructorId: kamau.id, vehicleId: vitz.id, startH: 10 },
      { student: 'Dennis Omondi', instructorId: wanjiru.id, vehicleId: note.id, startH: 11 },
    ];
    for (const l of lessonPlan) {
      const enrollment = enrollmentsByStudent.get(l.student)!;
      await em.save(
        em.create(Lesson, {
          organizationId: orgId,
          branchId: enrollment.branchId,
          enrollmentId: enrollment.id,
          studentId: enrollment.studentId,
          instructorId: l.instructorId,
          vehicleId: l.vehicleId,
          scheduledStart: slot(l.startH),
          scheduledEnd: slot(l.startH + 1),
        }),
      );
    }

    // ---- Leads (mock.js LEADS) --------------------------------------------
    await em.save([
      em.create(Lead, { organizationId: orgId, fullName: 'Faith Chebet', phone: '254710101010', channel: LeadChannel.TIKTOK, status: LeadStatus.NEW, consentMarketing: true }),
      em.create(Lead, { organizationId: orgId, fullName: 'Kevin Mutua', phone: '254710202020', channel: LeadChannel.FACEBOOK, status: LeadStatus.CONTACTED, consentMarketing: true }),
      em.create(Lead, { organizationId: orgId, fullName: null, phone: '254710303030', channel: LeadChannel.WHATSAPP, status: LeadStatus.NURTURING, consentMarketing: false }),
      em.create(Lead, { organizationId: orgId, fullName: 'Lucy Akinyi', phone: '254710404040', channel: LeadChannel.REFERRAL, status: LeadStatus.QUALIFIED, consentMarketing: true }),
    ]);

    // ---- Theory content (mock.js THEORY_CATEGORIES + SAMPLE_QUESTION) ------
    const categories = await em.save([
      em.create(TheoryCategory, { organizationId: null, name: 'Road Signs', sortOrder: 1 }),
      em.create(TheoryCategory, { organizationId: null, name: 'Rules of the Road', sortOrder: 2 }),
      em.create(TheoryCategory, { organizationId: null, name: 'Vehicle Controls', sortOrder: 3 }),
      em.create(TheoryCategory, { organizationId: null, name: 'Defensive Driving', sortOrder: 4 }),
    ]);
    const roadSigns = categories[0];
    const question = await em.save(
      em.create(TheoryQuestion, {
        categoryId: roadSigns.id,
        questionText: 'A solid red circle with a white horizontal bar means:',
        explanation:
          "A red circle with a white bar is the 'No Entry' sign — vehicles may not proceed past it.",
      }),
    );
    await em.save([
      em.create(TheoryQuestionOption, { questionId: question.id, optionText: 'No entry for all vehicles', isCorrect: true, sortOrder: 1 }),
      em.create(TheoryQuestionOption, { questionId: question.id, optionText: 'Stop and give way', isCorrect: false, sortOrder: 2 }),
      em.create(TheoryQuestionOption, { questionId: question.id, optionText: 'No overtaking', isCorrect: false, sortOrder: 3 }),
      em.create(TheoryQuestionOption, { questionId: question.id, optionText: 'Road closed ahead', isCorrect: false, sortOrder: 4 }),
    ]);

    // ---- Public intake lookups (ERP/NAV-style lists) ------------------------
    await em.save([
      em.create(ProductCategory, { organizationId: orgId, code: 'LEARNER', name: 'Learner Driver Training', productType: PublicProductType.LEARNER, sortOrder: 1 }),
      em.create(ProductCategory, { organizationId: orgId, code: 'PREMIER', name: 'Premier Driver Training', productType: PublicProductType.PREMIER, sortOrder: 2 }),
      em.create(ProductCategory, { organizationId: orgId, code: 'REFRESHERS', name: 'Refresher Courses', productType: PublicProductType.REFRESHER, sortOrder: 3 }),
      em.create(ProductCategory, { organizationId: orgId, code: 'ASSESSMENT', name: 'Driver Assessment', productType: PublicProductType.ASSESSMENT, sortOrder: 4 }),
    ]);
    const catB = await em.save(
      em.create(DrivingCategory, {
        organizationId: orgId,
        code: 'B',
        name: 'Class B — Light Vehicle',
        courseId: classB.id,
        sortOrder: 1,
      }),
    );
    await em.save([
      em.create(DrivingStage, { organizationId: orgId, drivingCategoryId: catB.id, code: 'B-BEG', name: 'Beginner', defaultFeeKes: '25000.00', extraChargesKes: '650.00', ageLimitYears: 18, sortOrder: 1 }),
      em.create(DrivingStage, { organizationId: orgId, drivingCategoryId: catB.id, code: 'B-REF', name: 'Refresher', defaultFeeKes: '6000.00', extraChargesKes: '0.00', ageLimitYears: 18, requiredExperienceYears: 1, prerequisiteStageCode: 'B-BEG', sortOrder: 2 }),
    ]);
    await em.save([
      em.create(StudyMode, { organizationId: orgId, code: 'FT', name: 'Full Time', sortOrder: 1 }),
      em.create(StudyMode, { organizationId: orgId, code: 'PT', name: 'Part Time', sortOrder: 2 }),
    ]);
    await em.save([
      em.create(CorporateCompany, { organizationId: orgId, name: 'Coastline SACCO', contactEmail: 'fleet@coastlinesacco.co.ke' }),
      em.create(CorporateCompany, { organizationId: orgId, name: 'Uzima Logistics Ltd', contactPhone: '254720100200' }),
    ]);

    await em.save([
      em.create(PublicApplication, {
        organizationId: orgId,
        branchId: ngara.id,
        productType: PublicProductType.LEARNER,
        applicantKind: PublicApplicantKind.INDIVIDUAL,
        drivingCategoryId: catB.id,
        applicationNumber: 'APP-2026-100001',
        source: 'qr',
        campaign: 'ngara-window',
        landingUrl: '/s/safeway/apply/learner',
        fullName: 'John Demo Applicant',
        phone: '254711000111',
        email: 'john.demo@example.com',
        status: PublicRecordStatus.PAYMENT_PENDING,
        feeKes: '25000.00',
        minimumRequiredKes: '7500.00',
        amountPaidKes: '0.00',
        emailStatus: PublicEmailStatus.SENT,
        submittedAt: new Date(),
      }),
      em.create(PublicApplication, {
        organizationId: orgId,
        branchId: thikaRoad.id,
        productType: PublicProductType.REFRESHER,
        applicantKind: PublicApplicantKind.INDIVIDUAL,
        applicationNumber: 'APP-2026-100002',
        source: 'referral',
        referralCode: 'SAFE-CBD',
        landingUrl: '/s/safeway/apply/refresher/individual',
        fullName: 'Shared Applicant',
        phone: '254711000222',
        email: 'shared.applicant@example.com',
        status: PublicRecordStatus.SUBMITTED,
        feeKes: '6000.00',
        minimumRequiredKes: '1800.00',
        amountPaidKes: '0.00',
        emailStatus: PublicEmailStatus.SENT,
        submittedAt: new Date(),
      }),
      em.create(PublicEnquiry, {
        organizationId: orgId,
        branchId: ngara.id,
        productType: PublicProductType.PREMIER,
        enquiryNumber: 'ENQ-2026-100001',
        source: 'website',
        landingUrl: '/s/safeway/apply/enquiry',
        fullName: 'Faith Chebet',
        email: 'faith.chebet@example.com',
        phone: '254710101010',
        location: 'Ngara',
        queryText: 'Do you offer weekend premier classes?',
        status: PublicEnquiryStatus.SUBMITTED,
        emailStatus: PublicEmailStatus.SENT,
      }),
    ]);

    // ---- Expense categories (for director P&L) ------------------------------
    await em.save([
      em.create(ExpenseCategory, { organizationId: orgId, name: 'Fuel', isSystem: true }),
      em.create(ExpenseCategory, { organizationId: orgId, name: 'Salaries', isSystem: true }),
      em.create(ExpenseCategory, { organizationId: orgId, name: 'Rent', isSystem: true }),
    ]);

    await em.save([
      em.create(SaasUsageRecord, {
        organizationId: orgId,
        metric: UsageMetric.SMS,
        quantity: 12,
        unitCostKes: '1.2000',
        billed: false,
      }),
      em.create(SaasUsageRecord, {
        organizationId: orgId,
        metric: UsageMetric.ENROLLED_STUDENT_LEVY,
        quantity: seedStudents.length,
        unitCostKes: '100.0000',
        billed: false,
      }),
    ]);

    const ngaraOrg = await em.save(
      em.create(Organization, {
        name: 'Ngara Drive Academy',
        legalName: 'Ngara Drive Academy Ltd',
        primaryPhone: '254700200001',
        email: 'owner@ngara-drive.local',
        country: 'KE',
      }),
    );
    const ngaraOrgId = ngaraOrg.id;
    await ensureTenantSaas(em, ngaraOrgId, { subdomain: 'ngara-drive', logoPath: 'ngara-drive-demo' });

    const [ngaraDriveBranch, thikaRoadBranch] = await em.save([
      em.create(Branch, { organizationId: ngaraOrgId, name: 'Ngara', code: 'NGR', town: 'Nairobi' }),
      em.create(Branch, { organizationId: ngaraOrgId, name: 'Thika Road', code: 'THR', town: 'Nairobi' }),
    ]);

    await em.save([
      em.create(StaffUser, {
        organizationId: ngaraOrgId,
        fullName: 'Ngara Drive Owner',
        email: 'owner@ngara-drive.local',
        phone: '254700200001',
        passwordHash: hashPassword('password123'),
        role: StaffRole.OWNER,
        status: StaffStatus.ACTIVE,
      }),
      em.create(StaffUser, {
        organizationId: ngaraOrgId,
        fullName: 'Ngara Branch Manager',
        email: 'manager@ngara-drive.local',
        phone: '254700200002',
        passwordHash: hashPassword('password123'),
        role: StaffRole.BRANCH_MANAGER,
        status: StaffStatus.ACTIVE,
      }),
    ]);

    const [ngaraClassB, ngaraPremier] = await em.save([
      em.create(Course, {
        organizationId: ngaraOrgId,
        name: 'Class B – Full Package',
        requiredPracticalHours: '30.0',
        defaultFeeKes: '27000.00',
      }),
      em.create(Course, {
        organizationId: ngaraOrgId,
        name: 'Premier Driver Training',
        requiredPracticalHours: '34.0',
        defaultFeeKes: '39000.00',
      }),
    ]);
    await em.save(
      em.create(Course, {
        organizationId: ngaraOrgId,
        name: 'Refresher (5 lessons)',
        requiredPracticalHours: '5.0',
        defaultFeeKes: '6500.00',
      }),
    );

    const [ngaraInstructorA, ngaraInstructorB] = await em.save([
      em.create(Instructor, {
        organizationId: ngaraOrgId,
        primaryBranchId: ngaraDriveBranch.id,
        fullName: 'Agnes Wambui',
        phone: '254712200111',
        ntsaBadgeExpiry: '2026-10-10',
      }),
      em.create(Instructor, {
        organizationId: ngaraOrgId,
        primaryBranchId: thikaRoadBranch.id,
        fullName: 'Moses Kariuki',
        phone: '254712200222',
        ntsaBadgeExpiry: '2026-12-12',
      }),
    ]);

    const [ngaraVehicleA, ngaraVehicleB] = await em.save([
      em.create(Vehicle, {
        organizationId: ngaraOrgId,
        primaryBranchId: ngaraDriveBranch.id,
        registrationNumber: 'KDA 123N',
        make: 'Toyota',
        model: 'Vitz',
        status: VehicleStatus.ACTIVE,
        inspectionExpiry: '2026-12-01',
      }),
      em.create(Vehicle, {
        organizationId: ngaraOrgId,
        primaryBranchId: thikaRoadBranch.id,
        registrationNumber: 'KDB 456N',
        make: 'Nissan',
        model: 'Note',
        status: VehicleStatus.ACTIVE,
        inspectionExpiry: '2026-08-19',
      }),
    ]);

    await em.save([
      em.create(ProductCategory, { organizationId: ngaraOrgId, code: 'LEARNER', name: 'Learner Driver Training', productType: PublicProductType.LEARNER, sortOrder: 1 }),
      em.create(ProductCategory, { organizationId: ngaraOrgId, code: 'PREMIER', name: 'Premier Driver Training', productType: PublicProductType.PREMIER, sortOrder: 2 }),
      em.create(ProductCategory, { organizationId: ngaraOrgId, code: 'REFRESHERS', name: 'Refresher Courses', productType: PublicProductType.REFRESHER, sortOrder: 3 }),
      em.create(ProductCategory, { organizationId: ngaraOrgId, code: 'ASSESSMENT', name: 'Driver Assessment', productType: PublicProductType.ASSESSMENT, sortOrder: 4 }),
    ]);
    const ngaraCatB = await em.save(
      em.create(DrivingCategory, {
        organizationId: ngaraOrgId,
        code: 'B',
        name: 'Class B — Light Vehicle',
        courseId: ngaraClassB.id,
        sortOrder: 1,
      }),
    );
    const ngaraStage = await em.save(
      em.create(DrivingStage, {
        organizationId: ngaraOrgId,
        drivingCategoryId: ngaraCatB.id,
        code: 'B-BEG',
        name: 'Beginner',
        defaultFeeKes: '27000.00',
        extraChargesKes: '650.00',
        ageLimitYears: 18,
        sortOrder: 1,
      }),
    );
    await em.save([
      em.create(StudyMode, { organizationId: ngaraOrgId, code: 'FT', name: 'Full Time', sortOrder: 1 }),
      em.create(StudyMode, { organizationId: ngaraOrgId, code: 'PT', name: 'Part Time', sortOrder: 2 }),
      em.create(CorporateCompany, { organizationId: ngaraOrgId, name: 'Coastline SACCO', contactEmail: 'fleet@coastlinesacco.co.ke' }),
    ]);

    const ngaraStudents = await em.save([
      em.create(Student, {
        organizationId: ngaraOrgId,
        primaryBranchId: ngaraDriveBranch.id,
        studentNumber: 'SAFE-0001',
        email: 'mary.ngara@example.com',
        portalPinHash: hashPassword('edereva123'),
        fullName: 'Mary Njeri',
        phone: '254700111222',
        nationalId: '55443322',
        status: StudentStatus.ACTIVE,
      }),
      em.create(Student, {
        organizationId: ngaraOrgId,
        primaryBranchId: thikaRoadBranch.id,
        studentNumber: 'NGD-0002',
        email: 'peter.ngara@example.com',
        portalPinHash: hashPassword('edereva123'),
        fullName: 'Peter Maina',
        phone: '254700222333',
        nationalId: '66554433',
        status: StudentStatus.ENROLLED,
      }),
      em.create(Student, {
        organizationId: ngaraOrgId,
        primaryBranchId: ngaraDriveBranch.id,
        studentNumber: 'NGD-0003',
        email: 'aisha.ngara@example.com',
        portalPinHash: hashPassword('edereva123'),
        fullName: 'Aisha Mohamed',
        phone: '254700333444',
        nationalId: '77665544',
        status: StudentStatus.ACTIVE,
      }),
    ]);

    const ngaraEnrollments = await em.save(
      ngaraStudents.map((student, index) =>
        em.create(Enrollment, {
          organizationId: ngaraOrgId,
          branchId: student.primaryBranchId ?? ngaraDriveBranch.id,
          studentId: student.id,
          courseId: index === 1 ? ngaraPremier.id : ngaraClassB.id,
          totalFeeKes: index === 1 ? '39000.00' : '27000.00',
          status: EnrollmentStatus.ACTIVE,
        }),
      ),
    );
    await em.save(
      ngaraEnrollments.map((enrollment, index) =>
        em.create(Lesson, {
          organizationId: ngaraOrgId,
          branchId: enrollment.branchId,
          enrollmentId: enrollment.id,
          studentId: enrollment.studentId,
          instructorId: index % 2 === 0 ? ngaraInstructorA.id : ngaraInstructorB.id,
          vehicleId: index % 2 === 0 ? ngaraVehicleA.id : ngaraVehicleB.id,
          scheduledStart: slot(13 + index),
          scheduledEnd: slot(14 + index),
        }),
      ),
    );

    await em.save([
      em.create(Lead, { organizationId: ngaraOrgId, fullName: 'Lucy Akinyi', phone: '254710404040', channel: LeadChannel.REFERRAL, status: LeadStatus.NEW, consentMarketing: true }),
      em.create(PublicApplication, {
        organizationId: ngaraOrgId,
        branchId: ngaraDriveBranch.id,
        productType: PublicProductType.LEARNER,
        applicantKind: PublicApplicantKind.INDIVIDUAL,
        drivingCategoryId: ngaraCatB.id,
        drivingStageId: ngaraStage.id,
        applicationNumber: 'APP-2026-200001',
        source: 'qr',
        campaign: 'ngara-frontdesk',
        landingUrl: '/s/ngara-drive/apply/learner',
        fullName: 'Shared Applicant',
        phone: '254711000222',
        email: 'shared.applicant.ngara@example.com',
        status: PublicRecordStatus.PAYMENT_PENDING,
        feeKes: '27000.00',
        minimumRequiredKes: '8100.00',
        amountPaidKes: '0.00',
        emailStatus: PublicEmailStatus.SENT,
        submittedAt: new Date(),
      }),
      em.create(PublicApplication, {
        organizationId: ngaraOrgId,
        branchId: thikaRoadBranch.id,
        productType: PublicProductType.ASSESSMENT,
        applicantKind: PublicApplicantKind.INDIVIDUAL,
        applicationNumber: 'APP-2026-200002',
        source: 'website',
        landingUrl: '/s/ngara-drive/apply/assessment/individual',
        fullName: 'Jane Demo Applicant',
        phone: '254711000333',
        email: 'jane.demo@example.com',
        status: PublicRecordStatus.SUBMITTED,
        amountPaidKes: '0.00',
        emailStatus: PublicEmailStatus.NOT_REQUIRED,
        submittedAt: new Date(),
      }),
      em.create(PublicEnquiry, {
        organizationId: ngaraOrgId,
        branchId: ngaraDriveBranch.id,
        productType: PublicProductType.REFRESHER,
        enquiryNumber: 'ENQ-2026-200001',
        source: 'website',
        landingUrl: '/s/ngara-drive/apply/enquiry',
        fullName: 'Kevin Mutua',
        email: 'kevin.mutua@example.com',
        phone: '254710202020',
        location: 'Thika Road',
        queryText: 'Can our company upload a driver list?',
        status: PublicEnquiryStatus.SUBMITTED,
        emailStatus: PublicEmailStatus.SENT,
      }),
      em.create(ExpenseCategory, { organizationId: ngaraOrgId, name: 'Fuel', isSystem: true }),
      em.create(SaasUsageRecord, {
        organizationId: ngaraOrgId,
        metric: UsageMetric.ENROLLED_STUDENT_LEVY,
        quantity: ngaraStudents.length,
        unitCostKes: '100.0000',
        billed: false,
      }),
    ]);
  });

  console.log('Seed complete.');
  await dataSource.destroy();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
