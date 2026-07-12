import { ForbiddenException, UseGuards } from '@nestjs/common';
import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { StaffAuthGuard } from '../auth/guards/staff-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CatalogService } from '../catalog/catalog.service';
import { OrgContextService } from '../common/org-context.service';
import { StaffUser } from '../database/entities/identity.entities';
import { LeadStatus, StaffRole, StudentStatus } from '../database/enums';
import { CollectionsService } from '../finance/collections.service';
import { MpesaService } from '../finance/mpesa.service';
import { MpesaConfigService } from '../finance/mpesa-config.service';
import { LeadsService } from '../leads/leads.service';
import { PublicIntakeService } from '../public-intake/public-intake.service';
import { ScheduleService } from '../schedule/schedule.service';
import { StudentsService } from '../students/students.service';
import { StudentOcrService } from '../students/student-ocr.service';
import { TenantService } from '../tenant/tenant.service';
import { TheoryService } from '../theory/theory.service';
import {
  ApproveInstructorCommissionInput,
  AssignApplicationInput,
  CancelLessonInput,
  ConfirmAttendanceInput,
  ConvertApplicationInput,
  SendDebtorReminderInput,
  CreateApplicationInput,
  CreateCourseInput,
  CreateDrivingCategoryInput,
  CreateDrivingStageInput,
  CreateEnquiryInput,
  CreateInstructorInput,
  CreateLeadInput,
  CreateLessonInput,
  CreateProductCategoryInput,
  CreateStudentInput,
  ExtractIdDocumentInput,
  CreateStudyModeInput,
  CreateVehicleInput,
  InitiateStkInput,
  RescheduleLessonInput,
  RecordManualPaymentInput,
  UpdateApplicationStatusInput,
  UpdateBranchInput,
  UpdateCourseInput,
  UpdateDrivingCategoryInput,
  UpdateDrivingStageInput,
  UpdateInstructorInput,
  UpdateLeadStatusInput,
  UpdateLessonStatusInput,
  UpdateProductCategoryInput,
  UpdateStudyModeInput,
  UpdateTenantProfileInput,
  UpdateTenantPublishingInput,
  UpdateVehicleInput,
  UpdateMpesaConfigInput,
} from './inputs';
import {
  AdminApplicationType,
  ApplicationMutationResultType,
  DebtorReminderResultType,
  ApplicationViewType,
  BranchType,
  CatalogueFullType,
  CollectionsSummaryType,
  CourseDetailType,
  CourseType,
  DrivingCategoryDetailType,
  DrivingStageDetailType,
  ProductCategoryType,
  StudyModeDetailType,
  EnquiryResultType,
  InstructorType,
  InstructorCommissionApprovalType,
  LeadMutationResultType,
  LeadType,
  LessonMutationResultType,
  LessonRowType,
  ManualPaymentResultType,
  MpesaProviderConfigType,
  PublicLookupsType,
  StkInitiateResultType,
  StkStatusType,
  StaffUserType,
  StudentSummaryType,
  ExtractedIdDocumentType,
  TenantProfileType,
  TenantSetupReadinessType,
  TheoryCategoryType,
  TheoryQuestionType,
  VehicleType,
} from './types';

// Thin GraphQL edge: every resolver delegates to the same services the REST
// controllers use — no business logic lives here.

@Resolver()
@UseGuards(StaffAuthGuard, RolesGuard)
@Roles(
  StaffRole.OWNER,
  StaffRole.ADMIN,
  StaffRole.DIRECTOR,
  StaffRole.BRANCH_MANAGER,
  StaffRole.STAFF,
  StaffRole.RECEPTIONIST,
  StaffRole.INSTRUCTOR,
)
export class CatalogResolver {
  constructor(private readonly catalog: CatalogService) {}

  @Query(() => [BranchType])
  branches() {
    return this.catalog.branches();
  }

  @Mutation(() => BranchType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  updateBranch(@Args('input') input: UpdateBranchInput) {
    return this.catalog.updateBranch(input);
  }

  @Query(() => [CourseType])
  courses() {
    return this.catalog.courses();
  }

  @Mutation(() => [CourseType])
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  initializeStarterCatalogue() {
    return this.catalog.initializeStarterCatalogue();
  }

  @Query(() => [InstructorType])
  instructors() {
    return this.catalog.instructors();
  }

  @Query(() => [InstructorCommissionApprovalType])
  @Roles(StaffRole.OWNER, StaffRole.ADMIN, StaffRole.DIRECTOR)
  instructorCommissionApprovals(@Args('period') period: string) {
    return this.catalog.commissionApprovals(period);
  }

  @Mutation(() => InstructorCommissionApprovalType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN, StaffRole.DIRECTOR)
  approveInstructorCommission(
    @Args('input') input: ApproveInstructorCommissionInput,
    @CurrentUser() user: StaffUser,
  ) {
    return this.catalog.approveCommission({ ...input, approved_by: user.id });
  }

  @Mutation(() => InstructorType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  createInstructor(@Args('input') input: CreateInstructorInput) {
    return this.catalog.createInstructor(input);
  }

  @Mutation(() => InstructorType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  updateInstructor(@Args('input') input: UpdateInstructorInput) {
    return this.catalog.updateInstructor(input);
  }

  @Query(() => [VehicleType])
  vehicles() {
    return this.catalog.vehicles();
  }

  @Mutation(() => VehicleType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  createVehicle(@Args('input') input: CreateVehicleInput) {
    return this.catalog.createVehicle(input);
  }

  @Mutation(() => VehicleType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  updateVehicle(@Args('input') input: UpdateVehicleInput) {
    return this.catalog.updateVehicle(input);
  }

  @Query(() => CatalogueFullType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN, StaffRole.DIRECTOR)
  catalogueFull() {
    return this.catalog.catalogueFull();
  }

  @Mutation(() => CourseDetailType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  createCourse(@Args('input') input: CreateCourseInput) {
    return this.catalog.createCourse(input);
  }

  @Mutation(() => CourseDetailType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  updateCourse(@Args('input') input: UpdateCourseInput) {
    return this.catalog.updateCourse(input);
  }

  @Mutation(() => ProductCategoryType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  createProductCategory(@Args('input') input: CreateProductCategoryInput) {
    return this.catalog.createProductCategory(input);
  }

  @Mutation(() => ProductCategoryType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  updateProductCategory(@Args('input') input: UpdateProductCategoryInput) {
    return this.catalog.updateProductCategory(input);
  }

  @Mutation(() => DrivingCategoryDetailType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  createDrivingCategory(@Args('input') input: CreateDrivingCategoryInput) {
    return this.catalog.createDrivingCategory(input);
  }

  @Mutation(() => DrivingCategoryDetailType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  updateDrivingCategory(@Args('input') input: UpdateDrivingCategoryInput) {
    return this.catalog.updateDrivingCategory(input);
  }

  @Mutation(() => DrivingStageDetailType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  createDrivingStage(@Args('input') input: CreateDrivingStageInput) {
    return this.catalog.createDrivingStage(input);
  }

  @Mutation(() => DrivingStageDetailType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  updateDrivingStage(@Args('input') input: UpdateDrivingStageInput) {
    return this.catalog.updateDrivingStage(input);
  }

  @Mutation(() => StudyModeDetailType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  createStudyMode(@Args('input') input: CreateStudyModeInput) {
    return this.catalog.createStudyMode(input);
  }

  @Mutation(() => StudyModeDetailType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  updateStudyMode(@Args('input') input: UpdateStudyModeInput) {
    return this.catalog.updateStudyMode(input);
  }
}

@Resolver()
@UseGuards(StaffAuthGuard, RolesGuard)
@Roles(
  StaffRole.OWNER,
  StaffRole.ADMIN,
  StaffRole.DIRECTOR,
  StaffRole.BRANCH_MANAGER,
  StaffRole.STAFF,
  StaffRole.RECEPTIONIST,
)
export class StudentsResolver {
  constructor(private readonly studentsService: StudentsService, private readonly studentOcr: StudentOcrService) {}

  @Query(() => [StudentSummaryType], { name: 'students' })
  listStudents(
    @Args('branch_id', { nullable: true }) branchId?: string,
    @Args('status', { nullable: true }) status?: string,
  ) {
    return this.studentsService.list({ branchId, status: status as StudentStatus | undefined });
  }

  @Query(() => StudentSummaryType)
  student(@Args('id') id: string) {
    return this.studentsService.get(id);
  }

  @Mutation(() => StudentSummaryType)
  createStudent(@Args('input') input: CreateStudentInput) {
    return this.studentsService.create(input);
  }

  @Mutation(() => ExtractedIdDocumentType)
  extractIdDocument(@Args('input') input: ExtractIdDocumentInput) {
    return this.studentOcr.extract(input);
  }
}

@Resolver()
@UseGuards(StaffAuthGuard, RolesGuard)
@Roles(
  StaffRole.OWNER,
  StaffRole.ADMIN,
  StaffRole.DIRECTOR,
  StaffRole.BRANCH_MANAGER,
  StaffRole.STAFF,
  StaffRole.RECEPTIONIST,
)
export class LeadsResolver {
  constructor(private readonly leadsService: LeadsService) {}

  @Query(() => [LeadType], { name: 'leads' })
  listLeads(@Args('status', { nullable: true }) status?: string) {
    return this.leadsService.list(status as LeadStatus | undefined);
  }

  @Mutation(() => LeadMutationResultType)
  createLead(@Args('input') input: CreateLeadInput) {
    return this.leadsService.create(input);
  }

  @Mutation(() => LeadMutationResultType)
  updateLeadStatus(@Args('input') input: UpdateLeadStatusInput) {
    return this.leadsService.updateStatus(input.id, input.status);
  }
}

@Resolver()
@UseGuards(StaffAuthGuard, RolesGuard)
@Roles(
  StaffRole.OWNER,
  StaffRole.ADMIN,
  StaffRole.DIRECTOR,
  StaffRole.BRANCH_MANAGER,
  StaffRole.STAFF,
  StaffRole.RECEPTIONIST,
  StaffRole.INSTRUCTOR,
)
export class ScheduleResolver {
  constructor(private readonly schedule: ScheduleService) {}

  @Query(() => [LessonRowType])
  todaySchedule(@Args('branch_id', { nullable: true }) branchId?: string) {
    return this.schedule.listToday(branchId);
  }

  @Query(() => [LessonRowType])
  @Roles(StaffRole.INSTRUCTOR)
  async myTodaySchedule(@CurrentUser() user: StaffUser) {
    const instructorId = await this.schedule.instructorIdForStaff(user);
    if (!instructorId) return [];
    return this.schedule.listToday(undefined, instructorId);
  }

  @Mutation(() => LessonMutationResultType)
  async createLesson(@Args('input') input: CreateLessonInput, @CurrentUser() user: StaffUser) {
    const actorInstructorId = await this.actorInstructorId(user);
    if (user.role === StaffRole.INSTRUCTOR && !actorInstructorId) {
      throw new ForbiddenException('Staff account is not linked to an instructor record');
    }
    const lesson = await this.schedule.createLesson({
      enrollmentId: input.enrollment_id,
      instructorId: actorInstructorId === undefined ? input.instructor_id : actorInstructorId,
      vehicleId: input.vehicle_id,
      lessonType: input.lesson_type,
      scheduledStart: input.scheduled_start,
      scheduledEnd: input.scheduled_end,
    });
    return { id: lesson.id, status: lesson.status };
  }

  @Mutation(() => LessonMutationResultType)
  async startLesson(@Args('input') input: UpdateLessonStatusInput, @CurrentUser() user: StaffUser) {
    const lesson = await this.schedule.startLesson(input.id, await this.actorInstructorId(user));
    return { id: lesson.id, status: lesson.status };
  }

  @Mutation(() => LessonMutationResultType)
  async completeLesson(@Args('input') input: UpdateLessonStatusInput, @CurrentUser() user: StaffUser) {
    const lesson = await this.schedule.completeLesson(input.id, input.notes, await this.actorInstructorId(user));
    return { id: lesson.id, status: lesson.status };
  }

  @Mutation(() => LessonMutationResultType)
  async cancelLesson(@Args('input') input: CancelLessonInput, @CurrentUser() user: StaffUser) {
    const lesson = await this.schedule.cancelLesson(input.id, input.reason, await this.actorInstructorId(user));
    return { id: lesson.id, status: lesson.status };
  }

  @Mutation(() => LessonMutationResultType)
  async markLessonNoShow(@Args('input') input: CancelLessonInput, @CurrentUser() user: StaffUser) {
    const lesson = await this.schedule.markNoShow(input.id, input.reason, await this.actorInstructorId(user));
    return { id: lesson.id, status: lesson.status };
  }

  @Mutation(() => LessonMutationResultType)
  async rescheduleLesson(@Args('input') input: RescheduleLessonInput, @CurrentUser() user: StaffUser) {
    const lesson = await this.schedule.rescheduleLesson(
      input.id,
      input.scheduled_start,
      input.scheduled_end,
      await this.actorInstructorId(user),
    );
    return { id: lesson.id, status: lesson.status };
  }

  @Mutation(() => LessonMutationResultType)
  async confirmAttendance(@Args('input') input: ConfirmAttendanceInput, @CurrentUser() user: StaffUser) {
    const lesson = await this.schedule.confirmAttendanceByInstructor(input.id, await this.actorInstructorId(user));
    return { id: lesson.id, status: lesson.status };
  }

  private async actorInstructorId(user: StaffUser): Promise<string | undefined | null> {
    if (user.role !== StaffRole.INSTRUCTOR) return undefined;
    return this.schedule.instructorIdForStaff(user);
  }
}

@Resolver()
@UseGuards(StaffAuthGuard, RolesGuard)
@Roles(StaffRole.OWNER, StaffRole.ADMIN, StaffRole.DIRECTOR, StaffRole.BRANCH_MANAGER, StaffRole.STAFF)
export class FinanceResolver {
  constructor(
    private readonly mpesa: MpesaService,
    private readonly collections: CollectionsService,
    private readonly orgContext: OrgContextService,
    private readonly tenant: TenantService,
    private readonly mpesaConfig: MpesaConfigService,
  ) {}

  @Query(() => MpesaProviderConfigType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  mpesaProviderConfig() {
    return this.mpesaConfig.view();
  }

  @Mutation(() => MpesaProviderConfigType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  updateMpesaProviderConfig(@Args('input') input: UpdateMpesaConfigInput) {
    return this.mpesaConfig.update(input);
  }

  @Query(() => CollectionsSummaryType, { name: 'collections' })
  collectionsSummary() {
    return this.collections.summary();
  }

  // Polled by StkStatusChip. Success/pending/failed stay distinguishable.
  @Query(() => StkStatusType)
  stkStatus(@Args('checkout_request_id') checkoutRequestId: string) {
    return this.mpesa.getStatus(checkoutRequestId, this.orgContext.requireOrgId());
  }

  @Mutation(() => StkInitiateResultType)
  async initiateStk(@Args('input') input: InitiateStkInput) {
    await this.tenant.assertAccessAllowed();
    const organizationId = this.orgContext.requireOrgId();
    const result = await this.mpesa.initiateStk({
      organizationId,
      publicApplicationId: input.public_application_id,
      enrollmentId: input.enrollment_id,
      branchId: input.branch_id,
      phone: input.phone,
      amountKes: input.amount_kes,
      accountReference: input.account_reference,
    });
    return {
      transaction_id: result.id,
      checkout_request_id: result.checkoutRequestId,
      status: result.status,
    };
  }

  @Mutation(() => DebtorReminderResultType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN, StaffRole.DIRECTOR, StaffRole.BRANCH_MANAGER, StaffRole.STAFF)
  async sendDebtorReminder(@Args('input') input: SendDebtorReminderInput) {
    return this.collections.sendDebtorReminder(input.student_id);
  }

  @Mutation(() => ManualPaymentResultType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN, StaffRole.DIRECTOR, StaffRole.BRANCH_MANAGER, StaffRole.STAFF, StaffRole.RECEPTIONIST)
  async recordManualPayment(@Args('input') input: RecordManualPaymentInput, @CurrentUser() user: StaffUser) {
    return this.collections.recordManualPayment({
      enrollmentId: input.enrollment_id,
      branchId: input.branch_id ?? null,
      amountKes: input.amount_kes,
      method: input.method,
      externalReference: input.external_reference ?? null,
      notes: input.notes ?? null,
      recordedBy: user.id,
    });
  }
}

@Resolver()
@UseGuards(StaffAuthGuard, RolesGuard)
@Roles(
  StaffRole.OWNER,
  StaffRole.ADMIN,
  StaffRole.DIRECTOR,
  StaffRole.BRANCH_MANAGER,
  StaffRole.STAFF,
  StaffRole.RECEPTIONIST,
  StaffRole.INSTRUCTOR,
)
export class TenantResolver {
  constructor(private readonly tenant: TenantService) {}

  @Query(() => TenantProfileType)
  tenantProfile() {
    return this.tenant.profile();
  }

  @Query(() => TenantSetupReadinessType)
  tenantSetupReadiness() {
    return this.tenant.setupReadiness();
  }

  @Mutation(() => TenantProfileType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  updateTenantProfile(@Args('input') input: UpdateTenantProfileInput) {
    return this.tenant.updateProfile(input);
  }

  @Mutation(() => TenantProfileType)
  @Roles(StaffRole.OWNER, StaffRole.ADMIN)
  updateTenantPublishing(@Args('input') input: UpdateTenantPublishingInput) {
    return this.tenant.updatePublishing(input);
  }
}

@Resolver()
export class TheoryResolver {
  constructor(private readonly theory: TheoryService) {}

  @Query(() => [TheoryCategoryType])
  theoryCategories() {
    return this.theory.categories();
  }

  @Query(() => TheoryQuestionType)
  sampleQuestion(@Args('category_id', { nullable: true }) categoryId?: string) {
    return this.theory.sampleQuestion(categoryId);
  }
}

@Resolver()
export class PublicIntakeResolver {
  constructor(
    private readonly intake: PublicIntakeService,
    private readonly catalog: CatalogService,
  ) {}

  @Query(() => PublicLookupsType)
  publicLookups() {
    return this.catalog.publicLookups();
  }

  @Query(() => ApplicationViewType)
  application(@Args('id') id: string) {
    return this.intake.getApplication(id);
  }

  @Mutation(() => EnquiryResultType)
  createEnquiry(@Args('input') input: CreateEnquiryInput) {
    return this.intake.createEnquiry(input);
  }

  @Mutation(() => ApplicationViewType)
  createApplication(@Args('input') input: CreateApplicationInput) {
    // CreateApplicationInput is structurally identical to the REST DTO.
    return this.intake.createApplication(input);
  }
}

@Resolver()
@UseGuards(StaffAuthGuard, RolesGuard)
@Roles(
  StaffRole.OWNER,
  StaffRole.ADMIN,
  StaffRole.DIRECTOR,
  StaffRole.BRANCH_MANAGER,
  StaffRole.STAFF,
  StaffRole.RECEPTIONIST,
)
export class AdminApplicationsResolver {
  constructor(private readonly intake: PublicIntakeService) {}

  @Query(() => [AdminApplicationType])
  adminApplications() {
    return this.intake.listApplicationsForAdmin();
  }

  @Query(() => [StaffUserType])
  applicationAssignees() {
    return this.intake.applicationAssignees();
  }

  @Mutation(() => ApplicationMutationResultType)
  updateApplicationStatus(@Args('input') input: UpdateApplicationStatusInput) {
    return this.intake.updateApplicationStatus(input.id, input.status);
  }

  @Mutation(() => ApplicationMutationResultType)
  assignApplication(@Args('input') input: AssignApplicationInput) {
    return this.intake.assignApplication(input.id, input.assigned_to ?? null, input.admin_notes ?? null);
  }

  @Mutation(() => ApplicationMutationResultType)
  convertApplicationToStudent(@Args('input') input: ConvertApplicationInput) {
    return this.intake.convertApplicationToStudent(input.id, input.branch_id, input.course_id);
  }
}

export const ALL_RESOLVERS = [
  CatalogResolver,
  StudentsResolver,
  LeadsResolver,
  ScheduleResolver,
  FinanceResolver,
  TenantResolver,
  TheoryResolver,
  PublicIntakeResolver,
  AdminApplicationsResolver,
];
