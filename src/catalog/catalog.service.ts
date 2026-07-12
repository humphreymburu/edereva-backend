import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { OrgContextService } from '../common/org-context.service';
import {
  Course,
  DrivingCategory,
  DrivingStage,
  ProductCategory,
  StudyMode,
} from '../database/entities/catalog.entities';
import { StaffUser } from '../database/entities/identity.entities';
import { Instructor, Vehicle } from '../database/entities/people.entities';
import { PublicProductType, StaffRole, VehicleStatus } from '../database/enums';
import { CatalogRepository } from './catalog.repository';
import { KENYA_COUNTIES, MARKETING_SOURCES, NATIONALITIES } from './reference-data';

@Injectable()
export class CatalogService {
  constructor(
    private readonly orgContext: OrgContextService,
    private readonly catalogRepo: CatalogRepository,
    @Optional() private readonly dataSource?: DataSource,
  ) {}

  async initializeStarterCatalogue() {
    const organizationId = this.orgContext.requireOrgId();
    if (!this.dataSource) throw new Error('Catalogue persistence is unavailable');

    await this.dataSource.transaction(async (em) => {
      async function ensure<T extends object>(target: any, where: any, data: any): Promise<T> {
        const repo = em.getRepository(target);
        const existing = await repo.findOne({ where });
        if (existing) return existing as T;
        return repo.save(repo.create(data)) as Promise<T>;
      }

      const course = await ensure<Course>(
        Course,
        { organizationId, externalCode: 'STARTER-CLASS-B' },
        {
          organizationId,
          externalCode: 'STARTER-CLASS-B',
          name: 'Class B - Full Package',
          categoryCode: 'B',
          stageCode: 'B-BEG',
          ntsaClass: 'B',
          requiredPracticalHours: '30.0',
          requiredTheoryHours: '10.0',
          defaultFeeKes: '25000.00',
          minimumDepositPercent: '30.00',
          isActive: true,
        },
      );

      const productCategories = [
        ['LEARNER', 'Learner Driver Training', PublicProductType.LEARNER],
        ['PREMIER', 'Premier Driver Training', PublicProductType.PREMIER],
        ['REFRESHERS', 'Refresher Courses', PublicProductType.REFRESHER],
        ['ASSESSMENT', 'Driver Assessment', PublicProductType.ASSESSMENT],
      ] as const;
      for (const [code, name, productType] of productCategories) {
        await ensure<ProductCategory>(
          ProductCategory,
          { organizationId, code },
          { organizationId, code, name, productType, isActive: true, sortOrder: productCategories.findIndex((item) => item[0] === code) + 1 },
        );
      }

      const category = await ensure<DrivingCategory>(
        DrivingCategory,
        { organizationId, code: 'B' },
        {
          organizationId,
          code: 'B',
          name: 'Class B - Light Vehicle',
          courseId: course.id,
          isActive: true,
          sortOrder: 1,
        },
      );
      await ensure<DrivingStage>(
        DrivingStage,
        { organizationId, drivingCategoryId: category.id, code: 'B-BEG' },
        {
          organizationId,
          drivingCategoryId: category.id,
          code: 'B-BEG',
          name: 'Beginner',
          defaultFeeKes: '25000.00',
          extraChargesKes: '0.00',
          ageLimitYears: 18,
          isActive: true,
          sortOrder: 1,
        },
      );
      for (const [code, name, sortOrder] of [['FT', 'Full Time', 1], ['PT', 'Part Time', 2]] as const) {
        await ensure<StudyMode>(
          StudyMode,
          { organizationId, code },
          { organizationId, code, name, isActive: true, sortOrder },
        );
      }
    });

    return this.courses();
  }

  async branches() {
    const organizationId = this.orgContext.requireOrgId();
    const rows = await this.catalogRepo.findActiveBranches(organizationId);
    return rows.map((b) => ({ id: b.id, name: b.name, code: b.code, county: b.county, town: b.town }));
  }

  async updateBranch(input: { id: string; name: string; county?: string | null }) {
    const organizationId = this.orgContext.requireOrgId();
    const branch = await this.catalogRepo.findBranchById(organizationId, input.id);
    if (!branch) throw new NotFoundException('Branch not found');

    const county = input.county?.trim() || null;
    if (county && !KENYA_COUNTIES.some((option) => option.name === county)) {
      throw new BadRequestException('Select a valid Kenya county');
    }

    branch.name = input.name.trim();
    branch.county = county;
    branch.town = null;
    return this.catalogRepo.saveBranch(branch);
  }

  async courses() {
    const organizationId = this.orgContext.requireOrgId();
    const rows = await this.catalogRepo.findActiveCourses(organizationId);
    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      required_practical_hours: Number(c.requiredPracticalHours),
      default_fee_kes: c.defaultFeeKes,
      is_active: c.isActive,
    }));
  }

  async allCourses() {
    const organizationId = this.orgContext.requireOrgId();
    const rows = await this.catalogRepo.findAllCourses(organizationId);
    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      external_code: c.externalCode,
      category_code: c.categoryCode,
      stage_code: c.stageCode,
      ntsa_class: c.ntsaClass,
      required_practical_hours: Number(c.requiredPracticalHours),
      required_theory_hours: Number(c.requiredTheoryHours),
      default_fee_kes: c.defaultFeeKes,
      minimum_deposit_percent: c.minimumDepositPercent,
      duration_days: c.durationDays,
      is_active: c.isActive,
    }));
  }

  async createCourse(input: {
    name: string;
    external_code?: string;
    ntsa_class?: string;
    required_practical_hours?: number;
    required_theory_hours?: number;
    default_fee_kes: string;
    minimum_deposit_percent?: string;
    duration_days?: number;
  }) {
    const organizationId = this.orgContext.requireOrgId();
    const course = this.catalogRepo.getCourseRepo().create({
      organizationId,
      name: input.name,
      externalCode: input.external_code ?? null,
      ntsaClass: input.ntsa_class ?? null,
      requiredPracticalHours: String(input.required_practical_hours ?? 30),
      requiredTheoryHours: String(input.required_theory_hours ?? 0),
      defaultFeeKes: input.default_fee_kes,
      minimumDepositPercent: input.minimum_deposit_percent ?? null,
      durationDays: input.duration_days ?? null,
    });
    return this.catalogRepo.saveCourse(course);
  }

  async updateCourse(input: {
    id: string;
    name?: string;
    external_code?: string;
    ntsa_class?: string;
    required_practical_hours?: number;
    required_theory_hours?: number;
    default_fee_kes?: string;
    minimum_deposit_percent?: string;
    duration_days?: number;
    is_active?: boolean;
  }) {
    const organizationId = this.orgContext.requireOrgId();
    const course = await this.catalogRepo.findCourseById(organizationId, input.id);
    if (!course) throw new NotFoundException('Course not found');

    if (input.name !== undefined) course.name = input.name;
    if (input.external_code !== undefined) course.externalCode = input.external_code || null;
    if (input.ntsa_class !== undefined) course.ntsaClass = input.ntsa_class || null;
    if (input.required_practical_hours !== undefined) course.requiredPracticalHours = String(input.required_practical_hours);
    if (input.required_theory_hours !== undefined) course.requiredTheoryHours = String(input.required_theory_hours);
    if (input.default_fee_kes !== undefined) course.defaultFeeKes = input.default_fee_kes;
    if (input.minimum_deposit_percent !== undefined) course.minimumDepositPercent = input.minimum_deposit_percent || null;
    if (input.duration_days !== undefined) course.durationDays = input.duration_days || null;
    if (input.is_active !== undefined) course.isActive = input.is_active;

    return this.catalogRepo.saveCourse(course);
  }

  async catalogueFull() {
    const organizationId = this.orgContext.requireOrgId();
    const [courses, productCategories, drivingCategories, stages, studyModes] = await Promise.all([
      this.allCourses(),
      this.catalogRepo.findAllProductCategories(organizationId),
      this.catalogRepo.findActiveDrivingCategories(organizationId),
      this.catalogRepo.findAllStages(organizationId),
      this.catalogRepo.findAllStudyModes(organizationId),
    ]);

    const stagesByCategory = new Map<string, typeof stages>();
    for (const s of stages) {
      const list = stagesByCategory.get(s.drivingCategoryId) ?? [];
      list.push(s);
      stagesByCategory.set(s.drivingCategoryId, list);
    }

    return {
      courses,
      product_categories: productCategories.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        product_type: p.productType,
        is_active: p.isActive,
        sort_order: p.sortOrder,
      })),
      driving_categories: drivingCategories.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        course_id: c.courseId,
        is_active: c.isActive,
        sort_order: c.sortOrder,
        stages: (stagesByCategory.get(c.id) ?? []).map((s) => ({
          id: s.id,
          code: s.code,
          name: s.name,
          default_fee_kes: s.defaultFeeKes,
          extra_charges_kes: s.extraChargesKes,
          age_limit_years: s.ageLimitYears,
          required_experience_years: s.requiredExperienceYears,
          prerequisite_stage_code: s.prerequisiteStageCode,
          is_active: s.isActive,
          sort_order: s.sortOrder,
        })),
      })),
      study_modes: studyModes.map((m) => ({ id: m.id, code: m.code, name: m.name, is_active: m.isActive, sort_order: m.sortOrder })),
    };
  }

  async instructors() {
    const organizationId = this.orgContext.requireOrgId();
    const rows = await this.catalogRepo.findInstructors(organizationId);
    return rows.map((i) => ({
      id: i.id,
      branch_id: i.primaryBranchId,
      staff_user_id: i.staffUserId,
      full_name: i.fullName,
      phone: i.phone,
      ntsa_badge_expiry: i.ntsaBadgeExpiry,
      is_active: i.isActive,
      pass_rate: null,
      punctuality: null,
      revenue_kes: null,
    }));
  }

  async vehicles() {
    const organizationId = this.orgContext.requireOrgId();
    const rows = await this.catalogRepo.findVehicles(organizationId);
    return rows.map((v) => ({
      id: v.id,
      branch_id: v.primaryBranchId,
      registration_number: v.registrationNumber,
      make: v.make,
      model: v.model,
      status: v.status,
      inspection_expiry: v.inspectionExpiry,
      cost_per_km_kes: v.acquisitionCost && Number(v.currentOdometerKm) > 0
        ? (Number(v.acquisitionCost) / Number(v.currentOdometerKm)).toFixed(2)
        : null,
      revenue_kes: null,
      utilization: null,
    }));
  }

  async commissionApprovals(period: string) {
    const organizationId = this.orgContext.requireOrgId();
    this.assertCommissionPeriod(period);
    const rows = await this.catalogRepo.findCommissionApprovals(organizationId, period);
    return rows.map((row) => this.commissionApprovalShape(row));
  }

  async approveCommission(input: {
    instructor_id: string;
    period: string;
    revenue_snapshot_kes?: string;
    approved_by: string;
  }) {
    const organizationId = this.orgContext.requireOrgId();
    this.assertCommissionPeriod(input.period);
    const instructor = await this.catalogRepo.getInstructorRepo().findOne({
      where: { id: input.instructor_id, organizationId },
    });
    if (!instructor) throw new NotFoundException('Instructor not found');

    const existing = await this.catalogRepo.findCommissionApproval(
      organizationId,
      input.instructor_id,
      input.period,
    );
    if (existing) return this.commissionApprovalShape(existing);

    const approval = this.catalogRepo.getCommissionApprovalRepo().create({
      organizationId,
      instructorId: input.instructor_id,
      period: input.period,
      revenueSnapshotKes: input.revenue_snapshot_kes || '0',
      approvedBy: input.approved_by,
    });
    return this.commissionApprovalShape(await this.catalogRepo.getCommissionApprovalRepo().save(approval));
  }

  private assertCommissionPeriod(period: string) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      throw new BadRequestException('Commission period must use YYYY-MM format');
    }
  }

  private commissionApprovalShape(row: any) {
    return {
      id: row.id,
      instructor_id: row.instructorId,
      period: row.period,
      revenue_snapshot_kes: row.revenueSnapshotKes,
      approved_by: row.approvedBy,
      approved_at: row.approvedAt,
    };
  }

  // All select lists the public applicant flow needs, one round trip
  // (docs/public-applicant-frontend-tasks.md §2).
  async createInstructor(input: {
    branch_id?: string;
    staff_user_id?: string;
    full_name: string;
    phone: string;
    national_id?: string;
    email?: string;
    ntsa_badge_number?: string;
    ntsa_badge_expiry?: string;
  }) {
    const organizationId = this.orgContext.requireOrgId();
    await this.assertInstructorStaffUser(organizationId, input.staff_user_id);
    const instructor = this.catalogRepo.getInstructorRepo().create({
      organizationId,
      primaryBranchId: input.branch_id || null,
      staffUserId: input.staff_user_id || null,
      fullName: input.full_name,
      phone: input.phone,
      nationalId: input.national_id || null,
      email: input.email || null,
      ntsaBadgeNumber: input.ntsa_badge_number || null,
      ntsaBadgeExpiry: input.ntsa_badge_expiry || null,
    });
    const saved = await this.catalogRepo.getInstructorRepo().save(instructor);
    return this.instructorToShape(saved);
  }

  async updateInstructor(input: {
    id: string;
    staff_user_id?: string;
    full_name?: string;
    phone?: string;
    email?: string;
    ntsa_badge_number?: string;
    ntsa_badge_expiry?: string;
    is_active?: boolean;
  }) {
    const organizationId = this.orgContext.requireOrgId();
    const instructor = await this.catalogRepo.getInstructorRepo().findOne({
      where: { id: input.id, organizationId },
    });
    if (!instructor) throw new NotFoundException('Instructor not found');

    if (input.staff_user_id !== undefined) {
      await this.assertInstructorStaffUser(organizationId, input.staff_user_id);
      instructor.staffUserId = input.staff_user_id || null;
    }
    if (input.full_name !== undefined) instructor.fullName = input.full_name;
    if (input.phone !== undefined) instructor.phone = input.phone;
    if (input.email !== undefined) instructor.email = input.email || null;
    if (input.ntsa_badge_number !== undefined) instructor.ntsaBadgeNumber = input.ntsa_badge_number || null;
    if (input.ntsa_badge_expiry !== undefined) instructor.ntsaBadgeExpiry = input.ntsa_badge_expiry || null;
    if (input.is_active !== undefined) instructor.isActive = input.is_active;

    const saved = await this.catalogRepo.getInstructorRepo().save(instructor);
    return this.instructorToShape(saved);
  }

  private instructorToShape(i: Instructor) {
    return {
      id: i.id,
      branch_id: i.primaryBranchId,
      staff_user_id: i.staffUserId,
      full_name: i.fullName,
      phone: i.phone,
      ntsa_badge_expiry: i.ntsaBadgeExpiry,
      is_active: i.isActive,
      pass_rate: null,
      punctuality: null,
      revenue_kes: null,
    };
  }

  private async assertInstructorStaffUser(organizationId: string, staffUserId?: string) {
    if (!staffUserId) return;
    if (!this.dataSource) throw new Error('Catalogue persistence is unavailable');
    const staffUser = await this.dataSource.getRepository(StaffUser).findOne({
      where: { id: staffUserId, organizationId },
    });
    if (!staffUser) throw new NotFoundException('Staff user not found');
    if (staffUser.role !== StaffRole.INSTRUCTOR) {
      throw new BadRequestException('Linked staff user must have instructor role');
    }
  }

  async createVehicle(input: {
    branch_id?: string;
    registration_number: string;
    make?: string;
    model?: string;
    year?: number;
    transmission?: string;
    inspection_expiry?: string;
    insurance_expiry?: string;
  }) {
    const organizationId = this.orgContext.requireOrgId();
    const vehicle = this.catalogRepo.getVehicleRepo().create({
      organizationId,
      primaryBranchId: input.branch_id || null,
      registrationNumber: input.registration_number,
      make: input.make || null,
      model: input.model || null,
      year: input.year || null,
      transmission: input.transmission || null,
      status: VehicleStatus.ACTIVE,
      currentOdometerKm: '0',
      inspectionExpiry: input.inspection_expiry || null,
      insuranceExpiry: input.insurance_expiry || null,
    });
    const saved = await this.catalogRepo.getVehicleRepo().save(vehicle);
    return this.vehicleToShape(saved);
  }

  async updateVehicle(input: {
    id: string;
    registration_number?: string;
    make?: string;
    model?: string;
    year?: number;
    transmission?: string;
    status?: string;
    inspection_expiry?: string;
    insurance_expiry?: string;
  }) {
    const organizationId = this.orgContext.requireOrgId();
    const vehicle = await this.catalogRepo.getVehicleRepo().findOne({
      where: { id: input.id, organizationId },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');

    if (input.registration_number !== undefined) vehicle.registrationNumber = input.registration_number;
    if (input.make !== undefined) vehicle.make = input.make || null;
    if (input.model !== undefined) vehicle.model = input.model || null;
    if (input.year !== undefined) vehicle.year = input.year || null;
    if (input.transmission !== undefined) vehicle.transmission = input.transmission || null;
    if (input.status !== undefined) vehicle.status = input.status as VehicleStatus;
    if (input.inspection_expiry !== undefined) vehicle.inspectionExpiry = input.inspection_expiry || null;
    if (input.insurance_expiry !== undefined) vehicle.insuranceExpiry = input.insurance_expiry || null;

    const saved = await this.catalogRepo.getVehicleRepo().save(vehicle);
    return this.vehicleToShape(saved);
  }

  private vehicleToShape(v: Vehicle) {
    return {
      id: v.id,
      registration_number: v.registrationNumber,
      make: v.make,
      model: v.model,
      status: v.status,
      inspection_expiry: v.inspectionExpiry,
      cost_per_km_kes: v.acquisitionCost && Number(v.currentOdometerKm) > 0
        ? (Number(v.acquisitionCost) / Number(v.currentOdometerKm)).toFixed(2)
        : null,
      revenue_kes: null,
      utilization: null,
    };
  }

  async createProductCategory(input: { code: string; name: string; product_type?: string; sort_order?: number }) {
    const organizationId = this.orgContext.requireOrgId();
    const category = this.catalogRepo.getProductCategoryRepo().create({
      organizationId,
      code: input.code,
      name: input.name,
      productType: input.product_type as PublicProductType ?? null,
      sortOrder: input.sort_order ?? 0,
    });
    return this.catalogRepo.saveProductCategory(category);
  }

  async updateProductCategory(input: { id: string; name?: string; product_type?: string; sort_order?: number; is_active?: boolean }) {
    const organizationId = this.orgContext.requireOrgId();
    const category = await this.catalogRepo.getProductCategoryRepo().findOne({ where: { id: input.id, organizationId } });
    if (!category) throw new NotFoundException('Product category not found');

    if (input.name !== undefined) category.name = input.name;
    if (input.product_type !== undefined) category.productType = input.product_type as PublicProductType;
    if (input.sort_order !== undefined) category.sortOrder = input.sort_order;
    if (input.is_active !== undefined) category.isActive = input.is_active;

    return this.catalogRepo.saveProductCategory(category);
  }

  async createDrivingCategory(input: { code: string; name: string; course_id?: string; sort_order?: number }) {
    const organizationId = this.orgContext.requireOrgId();
    const category = this.catalogRepo.getDrivingCategoryRepo().create({
      organizationId,
      code: input.code,
      name: input.name,
      courseId: input.course_id ?? null,
      sortOrder: input.sort_order ?? 0,
    });
    return this.catalogRepo.saveDrivingCategory(category);
  }

  async updateDrivingCategory(input: { id: string; name?: string; code?: string; course_id?: string; sort_order?: number; is_active?: boolean }) {
    const organizationId = this.orgContext.requireOrgId();
    const category = await this.catalogRepo.getDrivingCategoryRepo().findOne({ where: { id: input.id, organizationId } });
    if (!category) throw new NotFoundException('Driving category not found');

    if (input.name !== undefined) category.name = input.name;
    if (input.code !== undefined) category.code = input.code;
    if (input.course_id !== undefined) category.courseId = input.course_id || null;
    if (input.sort_order !== undefined) category.sortOrder = input.sort_order;
    if (input.is_active !== undefined) category.isActive = input.is_active;

    return this.catalogRepo.saveDrivingCategory(category);
  }

  async createDrivingStage(input: {
    driving_category_id: string; code: string; name: string;
    default_fee_kes?: string; extra_charges_kes?: string;
    age_limit_years?: number; required_experience_years?: number;
    prerequisite_stage_code?: string; sort_order?: number;
  }) {
    const organizationId = this.orgContext.requireOrgId();
    const stage = this.catalogRepo.getDrivingStageRepo().create({
      organizationId,
      drivingCategoryId: input.driving_category_id,
      code: input.code,
      name: input.name,
      defaultFeeKes: input.default_fee_kes ?? null,
      extraChargesKes: input.extra_charges_kes ?? '0.00',
      ageLimitYears: input.age_limit_years ?? null,
      requiredExperienceYears: input.required_experience_years ?? null,
      prerequisiteStageCode: input.prerequisite_stage_code ?? null,
      sortOrder: input.sort_order ?? 0,
    });
    return this.catalogRepo.saveDrivingStage(stage);
  }

  async updateDrivingStage(input: {
    id: string; code?: string; name?: string;
    default_fee_kes?: string; extra_charges_kes?: string;
    age_limit_years?: number; required_experience_years?: number;
    prerequisite_stage_code?: string; sort_order?: number; is_active?: boolean;
  }) {
    const organizationId = this.orgContext.requireOrgId();
    const stage = await this.catalogRepo.getDrivingStageRepo().findOne({ where: { id: input.id, organizationId } });
    if (!stage) throw new NotFoundException('Driving stage not found');

    if (input.code !== undefined) stage.code = input.code;
    if (input.name !== undefined) stage.name = input.name;
    if (input.default_fee_kes !== undefined) stage.defaultFeeKes = input.default_fee_kes || null;
    if (input.extra_charges_kes !== undefined) stage.extraChargesKes = input.extra_charges_kes || '0.00';
    if (input.age_limit_years !== undefined) stage.ageLimitYears = input.age_limit_years || null;
    if (input.required_experience_years !== undefined) stage.requiredExperienceYears = input.required_experience_years || null;
    if (input.prerequisite_stage_code !== undefined) stage.prerequisiteStageCode = input.prerequisite_stage_code || null;
    if (input.sort_order !== undefined) stage.sortOrder = input.sort_order;
    if (input.is_active !== undefined) stage.isActive = input.is_active;

    return this.catalogRepo.saveDrivingStage(stage);
  }

  async createStudyMode(input: { code: string; name: string; sort_order?: number }) {
    const organizationId = this.orgContext.requireOrgId();
    const mode = this.catalogRepo.getStudyModeRepo().create({
      organizationId,
      code: input.code,
      name: input.name,
      sortOrder: input.sort_order ?? 0,
    });
    return this.catalogRepo.saveStudyMode(mode);
  }

  async updateStudyMode(input: { id: string; code?: string; name?: string; sort_order?: number; is_active?: boolean }) {
    const organizationId = this.orgContext.requireOrgId();
    const mode = await this.catalogRepo.getStudyModeRepo().findOne({ where: { id: input.id, organizationId } });
    if (!mode) throw new NotFoundException('Study mode not found');

    if (input.code !== undefined) mode.code = input.code;
    if (input.name !== undefined) mode.name = input.name;
    if (input.sort_order !== undefined) mode.sortOrder = input.sort_order;
    if (input.is_active !== undefined) mode.isActive = input.is_active;

    return this.catalogRepo.saveStudyMode(mode);
  }

  async publicLookups() {
    const organizationId = this.orgContext.requireOrgId();
    const [branches, productCategories, drivingCategories, studyModes, stages, companies] =
      await Promise.all([
        this.branches(),
        this.catalogRepo.findActiveProductCategories(organizationId),
        this.catalogRepo.findActiveDrivingCategories(organizationId),
        this.catalogRepo.findActiveStudyModes(organizationId),
        this.catalogRepo.findActiveStages(organizationId),
        this.catalogRepo.findActiveCompanies(organizationId),
      ]);
    // One query for all stages, grouped in memory — no per-category N+1.
    const stagesByCategory = new Map<string, typeof stages>();
    for (const s of stages) {
      const list = stagesByCategory.get(s.drivingCategoryId) ?? [];
      list.push(s);
      stagesByCategory.set(s.drivingCategoryId, list);
    }

    return {
      branches,
      product_categories: productCategories.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        product_type: p.productType,
      })),
      driving_categories: drivingCategories.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        stages: (stagesByCategory.get(c.id) ?? []).map((s) => ({
          id: s.id,
          code: s.code,
          name: s.name,
          default_fee_kes: s.defaultFeeKes,
          extra_charges_kes: s.extraChargesKes,
          age_limit_years: s.ageLimitYears,
          required_experience_years: s.requiredExperienceYears,
          prerequisite_stage_code: s.prerequisiteStageCode,
        })),
      })),
      study_modes: studyModes.map((m) => ({ id: m.id, code: m.code, name: m.name })),
      companies: companies.map((c) => ({ id: c.id, name: c.name })),
      counties: KENYA_COUNTIES,
      nationalities: NATIONALITIES,
      marketing_sources: MARKETING_SOURCES,
    };
  }
}
