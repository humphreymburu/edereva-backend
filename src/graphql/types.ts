import { Field, Float, GraphQLISODateTime, Int, ObjectType } from '@nestjs/graphql';

// Code-first GraphQL object types. Field names stay snake_case and money
// stays String — the same contract as the REST layer and frontend/lib/mock.js,
// so screens migrate without reshaping. Status/enum fields are String on
// purpose: GraphQL enums would force SCREAMING_CASE values and break the
// lowercase contract the frontend already renders.

@ObjectType('Branch')
export class BranchType {
  @Field() id: string;
  @Field() name: string;
  @Field() code: string;
  @Field(() => String, { nullable: true }) county: string | null;
  @Field(() => String, { nullable: true }) town: string | null;
}

@ObjectType('StaffUser')
export class StaffUserType {
  @Field() id: string;
  @Field() organization_id: string;
  @Field() full_name: string;
  @Field() email: string;
  @Field(() => String, { nullable: true }) phone: string | null;
  @Field() role: string;
  @Field() status: string;
}

@ObjectType('StaffAuthPayload')
export class StaffAuthPayloadType {
  @Field() access_token: string;
  @Field() token_type: string;
  @Field(() => Int) expires_in: number;
  @Field() refresh_token: string;
  @Field(() => StaffUserType) user: StaffUserType;
}

@ObjectType('TenantSettings')
export class TenantSettingsType {
  @Field(() => Int) default_lesson_duration_minutes: number;
  @Field(() => Int) booking_window_days: number;
  @Field(() => Int) cancellation_cutoff_hours: number;
  @Field(() => String, { nullable: true }) minimum_deposit_percent: string | null;
  @Field() allow_online_booking: boolean;
}

@ObjectType('TenantBranding')
export class TenantBrandingType {
  @Field(() => String, { nullable: true }) logo_url: string | null;
  @Field(() => String, { nullable: true }) favicon_url: string | null;
  @Field(() => String, { nullable: true }) primary_color: string | null;
  @Field(() => String, { nullable: true }) secondary_color: string | null;
  @Field(() => String, { nullable: true }) accent_color: string | null;
  @Field(() => String, { nullable: true }) receipt_template_url: string | null;
  @Field(() => String, { nullable: true }) certificate_template_url: string | null;
  @Field(() => String, { nullable: true }) invoice_template_url: string | null;
  @Field(() => String, { nullable: true }) subdomain: string | null;
  @Field(() => String, { nullable: true }) custom_domain: string | null;
  @Field() public_profile_enabled: boolean;
  @Field() public_apply_enabled: boolean;
}

@ObjectType('TenantSubscriptionPlan')
export class TenantSubscriptionPlanType {
  @Field() code: string;
  @Field() name: string;
  @Field() price_kes_monthly: string;
  @Field(() => Int) included_sms: number;
  @Field(() => Int, { nullable: true }) max_branches: number | null;
  @Field(() => Int, { nullable: true }) max_instructors: number | null;
  @Field(() => Int, { nullable: true }) max_students: number | null;
  @Field(() => Int, { nullable: true }) max_vehicles: number | null;
  @Field(() => Int, { nullable: true }) max_users: number | null;
  @Field(() => Int, { nullable: true }) max_storage_mb: number | null;
}

@ObjectType('TenantSubscription')
export class TenantSubscriptionType {
  @Field() status: string;
  @Field(() => String, { nullable: true }) current_period_start: string | null;
  @Field(() => String, { nullable: true }) current_period_end: string | null;
  @Field() access_restricted: boolean;
  @Field(() => String, { nullable: true }) restriction_reason: string | null;
  @Field(() => TenantSubscriptionPlanType, { nullable: true }) plan: TenantSubscriptionPlanType | null;
}

@ObjectType('TenantSetupReadiness')
export class TenantSetupReadinessType {
  @Field() profile_complete: boolean;
  @Field() branch_complete: boolean;
  @Field() catalogue_complete: boolean;
  @Field() staff_complete: boolean;
  @Field() fleet_complete: boolean;
  @Field() payments_complete: boolean;
  @Field() public_page_ready: boolean;
  @Field(() => String, { nullable: true }) incomplete_reason: string | null;
}

@ObjectType('MpesaProviderConfig')
export class MpesaProviderConfigType {
  @Field() environment: string;
  @Field(() => String, { nullable: true }) shortcode: string | null;
  @Field(() => String, { nullable: true }) callback_url: string | null;
  @Field() is_active: boolean;
  @Field() credentials_configured: boolean;
  @Field(() => String, { nullable: true }) consumer_key_masked: string | null;
  @Field(() => String, { nullable: true }) consumer_secret_masked: string | null;
  @Field(() => String, { nullable: true }) passkey_masked: string | null;
}

@ObjectType('TenantProfile')
export class TenantProfileType {
  @Field() id: string;
  @Field() name: string;
  @Field(() => String, { nullable: true }) legal_name: string | null;
  @Field(() => String, { nullable: true }) kra_pin: string | null;
  @Field(() => String, { nullable: true }) primary_phone: string | null;
  @Field(() => String, { nullable: true }) email: string | null;
  @Field() country: string;
  @Field() timezone: string;
  @Field(() => TenantSettingsType, { nullable: true }) settings: TenantSettingsType | null;
  @Field(() => TenantBrandingType, { nullable: true }) branding: TenantBrandingType | null;
  @Field(() => TenantSubscriptionType, { nullable: true }) subscription: TenantSubscriptionType | null;
}

@ObjectType('AuthMessage')
export class AuthMessageType {
  @Field() success: boolean;
  @Field() message: string;
}

@ObjectType('Course')
export class CourseType {
  @Field() id: string;
  @Field() name: string;
  @Field(() => Float) required_practical_hours: number;
  @Field() default_fee_kes: string;
  @Field() is_active: boolean;
}

@ObjectType('CourseDetail')
export class CourseDetailType {
  @Field() id: string;
  @Field() name: string;
  @Field(() => String, { nullable: true }) external_code: string | null;
  @Field(() => String, { nullable: true }) category_code: string | null;
  @Field(() => String, { nullable: true }) stage_code: string | null;
  @Field(() => String, { nullable: true }) ntsa_class: string | null;
  @Field(() => Float) required_practical_hours: number;
  @Field(() => Float) required_theory_hours: number;
  @Field() default_fee_kes: string;
  @Field(() => String, { nullable: true }) minimum_deposit_percent: string | null;
  @Field(() => Int, { nullable: true }) duration_days: number | null;
  @Field() is_active: boolean;
}

@ObjectType('ProductCategory')
export class ProductCategoryType {
  @Field() id: string;
  @Field() code: string;
  @Field() name: string;
  @Field(() => String, { nullable: true }) product_type: string | null;
  @Field() is_active: boolean;
  @Field(() => Int) sort_order: number;
}

@ObjectType('DrivingStageDetail')
export class DrivingStageDetailType {
  @Field() id: string;
  @Field() code: string;
  @Field() name: string;
  @Field(() => String, { nullable: true }) default_fee_kes: string | null;
  @Field() extra_charges_kes: string;
  @Field(() => Int, { nullable: true }) age_limit_years: number | null;
  @Field(() => Int, { nullable: true }) required_experience_years: number | null;
  @Field(() => String, { nullable: true }) prerequisite_stage_code: string | null;
  @Field() is_active: boolean;
  @Field(() => Int) sort_order: number;
}

@ObjectType('DrivingCategoryDetail')
export class DrivingCategoryDetailType {
  @Field() id: string;
  @Field() code: string;
  @Field() name: string;
  @Field(() => String, { nullable: true }) course_id: string | null;
  @Field() is_active: boolean;
  @Field(() => Int) sort_order: number;
  @Field(() => [DrivingStageDetailType]) stages: DrivingStageDetailType[];
}

@ObjectType('StudyModeDetail')
export class StudyModeDetailType {
  @Field() id: string;
  @Field() code: string;
  @Field() name: string;
  @Field() is_active: boolean;
  @Field(() => Int) sort_order: number;
}

@ObjectType('CatalogueFull')
export class CatalogueFullType {
  @Field(() => [CourseDetailType]) courses: CourseDetailType[];
  @Field(() => [ProductCategoryType]) product_categories: ProductCategoryType[];
  @Field(() => [DrivingCategoryDetailType]) driving_categories: DrivingCategoryDetailType[];
  @Field(() => [StudyModeDetailType]) study_modes: StudyModeDetailType[];
}

@ObjectType('Instructor')
export class InstructorType {
  @Field() id: string;
  @Field(() => String, { nullable: true }) branch_id: string | null;
  @Field(() => String, { nullable: true }) staff_user_id: string | null;
  @Field() full_name: string;
  @Field() phone: string;
  @Field(() => String, { nullable: true }) ntsa_badge_expiry: string | null;
  @Field() is_active: boolean;
  @Field(() => Float, { nullable: true }) pass_rate: number | null;
  @Field(() => Float, { nullable: true }) punctuality: number | null;
  @Field(() => String, { nullable: true }) revenue_kes: string | null;
}

@ObjectType('Vehicle')
export class VehicleType {
  @Field() id: string;
  @Field(() => String, { nullable: true }) branch_id: string | null;
  @Field() registration_number: string;
  @Field(() => String, { nullable: true }) make: string | null;
  @Field(() => String, { nullable: true }) model: string | null;
  @Field() status: string;
  @Field(() => String, { nullable: true }) inspection_expiry: string | null;
  @Field(() => String, { nullable: true }) cost_per_km_kes: string | null;
  @Field(() => String, { nullable: true }) revenue_kes: string | null;
  @Field(() => Float, { nullable: true }) utilization: number | null;
}

@ObjectType('InstructorCommissionApproval')
export class InstructorCommissionApprovalType {
  @Field() id: string;
  @Field() instructor_id: string;
  @Field() period: string;
  @Field() revenue_snapshot_kes: string;
  @Field() approved_by: string;
  @Field(() => GraphQLISODateTime) approved_at: Date;
}

@ObjectType('StudentPayer')
export class StudentPayerType {
  @Field() relationship: string;
  @Field() full_name: string;
  @Field(() => String, { nullable: true }) phone: string | null;
}

@ObjectType('Installment')
export class InstallmentType {
  @Field(() => Int) sequence_no: number;
  @Field() due_date: string;
  @Field() amount_due_kes: string;
  @Field() amount_paid_kes: string;
  @Field() status: string;
}

@ObjectType('StudentSummary')
export class StudentSummaryType {
  @Field() id: string;
  @Field(() => String, { nullable: true }) latest_enrollment_id: string | null;
  @Field() full_name: string;
  @Field() phone: string;
  @Field(() => String, { nullable: true }) national_id: string | null;
  @Field() status: string;
  @Field(() => String, { nullable: true }) branch_id: string | null;
  @Field(() => String, { nullable: true }) course_id: string | null;
  @Field() total_fee_kes: string;
  @Field() paid_kes: string;
  @Field() balance_kes: string;
  @Field(() => Float) hours_logged: number;
  @Field(() => Int, { nullable: true }) mock_avg: number | null;
  @Field(() => [StudentPayerType]) payers: StudentPayerType[];
  @Field(() => [InstallmentType]) installments: InstallmentType[];
}

@ObjectType('ExtractedIdDocument')
export class ExtractedIdDocumentType {
  @Field(() => String, { nullable: true }) full_name: string | null;
  @Field(() => String, { nullable: true }) national_id: string | null;
  @Field(() => String, { nullable: true }) kra_pin: string | null;
}

@ObjectType('Lead')
export class LeadType {
  @Field() id: string;
  @Field() full_name: string;
  @Field() phone: string;
  @Field() channel: string;
  @Field(() => String, { nullable: true }) source_detail: string | null;
  @Field() status: string;
  @Field(() => Int) age_hours: number;
  @Field() consent_marketing: boolean;
  @Field(() => GraphQLISODateTime, { nullable: true }) last_contacted_at: Date | null;
}

@ObjectType('LeadMutationResult')
export class LeadMutationResultType {
  @Field() id: string;
  @Field() status: string;
}

@ObjectType('LessonRow')
export class LessonRowType {
  @Field() id: string;
  @Field(() => String, { nullable: true }) student: string | null;
  @Field(() => String, { nullable: true }) instructor_id: string | null;
  @Field(() => String, { nullable: true }) instructor: string | null;
  @Field(() => String, { nullable: true }) vehicle_id: string | null;
  @Field(() => String, { nullable: true }) vehicle: string | null;
  @Field() start: string;
  @Field() end: string;
  @Field() type: string;
  @Field() status: string;
  @Field() attendance: string;
}

@ObjectType('LessonMutationResult')
export class LessonMutationResultType {
  @Field() id: string;
  @Field() status: string;
}

@ObjectType('BranchCollections')
export class BranchCollectionsType {
  @Field() branch_id: string;
  @Field() name: string;
  @Field() today_kes: string;
  @Field() mtd_kes: string;
  @Field() expenses_mtd_kes: string;
  @Field() trend: string;
}

@ObjectType('CollectionsSummary')
export class CollectionsSummaryType {
  @Field() today_total_kes: string;
  @Field() yesterday_total_kes: string;
  @Field() month_to_date_kes: string;
  @Field(() => [BranchCollectionsType]) by_branch: BranchCollectionsType[];
  @Field(() => Int) new_enrolments_yesterday: number;
}

@ObjectType('StkInitiateResult')
export class StkInitiateResultType {
  @Field() transaction_id: string;
  @Field(() => String, { nullable: true }) checkout_request_id: string | null;
  @Field() status: string;
}

@ObjectType('StkStatus')
export class StkStatusType {
  @Field(() => String, { nullable: true }) checkout_request_id: string | null;
  @Field() status: string;
  @Field() amount_kes: string;
  @Field(() => String, { nullable: true }) mpesa_receipt_number: string | null;
  @Field(() => String, { nullable: true }) result_desc: string | null;
  @Field(() => GraphQLISODateTime, { nullable: true }) completed_at: Date | null;
  @Field(() => String, { nullable: true }) enrollment_status: string | null;
}

@ObjectType('TheoryCategory')
export class TheoryCategoryType {
  @Field() id: string;
  @Field() name: string;
  @Field(() => Int) total: number;
}

@ObjectType('TheoryOption')
export class TheoryOptionType {
  @Field() id: string;
  @Field() text: string;
  // Practice UX, not a proctored exam — the correct flag ships on purpose.
  @Field() is_correct: boolean;
}

@ObjectType('TheoryQuestion')
export class TheoryQuestionType {
  @Field() id: string;
  @Field(() => String, { nullable: true }) category: string | null;
  @Field() question_text: string;
  @Field(() => String, { nullable: true }) explanation: string | null;
  @Field(() => [TheoryOptionType]) options: TheoryOptionType[];
}

@ObjectType('ProductCategoryLookup')
export class ProductCategoryLookupType {
  @Field() id: string;
  @Field() code: string;
  @Field() name: string;
  @Field(() => String, { nullable: true }) product_type: string | null;
}

@ObjectType('DrivingStageLookup')
export class DrivingStageLookupType {
  @Field() id: string;
  @Field() code: string;
  @Field() name: string;
  @Field(() => String, { nullable: true }) default_fee_kes: string | null;
  @Field() extra_charges_kes: string;
  @Field(() => Int, { nullable: true }) age_limit_years: number | null;
  @Field(() => Int, { nullable: true }) required_experience_years: number | null;
  @Field(() => String, { nullable: true }) prerequisite_stage_code: string | null;
}

@ObjectType('DrivingCategoryLookup')
export class DrivingCategoryLookupType {
  @Field() id: string;
  @Field() code: string;
  @Field() name: string;
  @Field(() => [DrivingStageLookupType]) stages: DrivingStageLookupType[];
}

@ObjectType('StudyModeLookup')
export class StudyModeLookupType {
  @Field() id: string;
  @Field() code: string;
  @Field() name: string;
}

@ObjectType('CompanyLookup')
export class CompanyLookupType {
  @Field() id: string;
  @Field() name: string;
}

@ObjectType('ReferenceOption')
export class ReferenceOptionType {
  @Field() code: string;
  @Field() name: string;
}

@ObjectType('PublicLookups')
export class PublicLookupsType {
  @Field(() => [BranchType]) branches: BranchType[];
  @Field(() => [ProductCategoryLookupType]) product_categories: ProductCategoryLookupType[];
  @Field(() => [DrivingCategoryLookupType]) driving_categories: DrivingCategoryLookupType[];
  @Field(() => [StudyModeLookupType]) study_modes: StudyModeLookupType[];
  @Field(() => [CompanyLookupType]) companies: CompanyLookupType[];
  @Field(() => [ReferenceOptionType]) counties: ReferenceOptionType[];
  @Field(() => [ReferenceOptionType]) nationalities: ReferenceOptionType[];
  @Field(() => [ReferenceOptionType]) marketing_sources: ReferenceOptionType[];
}

@ObjectType('DebtorReminderResult')
export class DebtorReminderResultType {
  @Field() success: boolean;
  @Field() message: string;
}

@ObjectType('ManualPaymentResult')
export class ManualPaymentResultType {
  @Field() id: string;
  @Field() success: boolean;
  @Field() enrollment_status: string;
}

@ObjectType('EnquiryResult')
export class EnquiryResultType {
  @Field() id: string;
  @Field(() => String, { nullable: true }) enquiry_number: string | null;
  @Field() status: string;
  @Field() email_status: string;
}

@ObjectType('ApplicationView')
export class ApplicationViewType {
  @Field() id: string;
  @Field(() => String, { nullable: true }) application_number: string | null;
  @Field() product_type: string;
  @Field() applicant_kind: string;
  @Field() status: string;
  @Field(() => String, { nullable: true }) fee_kes: string | null;
  @Field(() => String, { nullable: true }) minimum_required_kes: string | null;
  @Field() amount_paid_kes: string;
  @Field() email_status: string;
  @Field(() => GraphQLISODateTime, { nullable: true }) submitted_at: Date | null;
}

@ObjectType('ApplicationMutationResult')
export class ApplicationMutationResultType {
  @Field() id: string;
  @Field(() => String, { nullable: true }) status: string | null;
  @Field(() => String, { nullable: true }) assigned_to: string | null;
  @Field(() => String, { nullable: true }) admin_notes: string | null;
  @Field(() => String, { nullable: true }) converted_student_id: string | null;
  @Field(() => String, { nullable: true }) converted_enrollment_id: string | null;
}

@ObjectType('AdminApplication')
export class AdminApplicationType {
  @Field() id: string;
  @Field(() => String, { nullable: true }) application_number: string | null;
  @Field(() => String, { nullable: true }) full_name: string | null;
  @Field(() => String, { nullable: true }) phone: string | null;
  @Field() product_type: string;
  @Field() applicant_kind: string;
  @Field() status: string;
  @Field(() => String, { nullable: true }) fee_kes: string | null;
  @Field() amount_paid_kes: string;
  @Field(() => String, { nullable: true }) source: string | null;
  @Field(() => String, { nullable: true }) campaign: string | null;
  @Field(() => String, { nullable: true }) referral_code: string | null;
  @Field(() => String, { nullable: true }) landing_url: string | null;
  @Field(() => String, { nullable: true }) branch_prefill_id: string | null;
  @Field(() => String, { nullable: true }) branch_id: string | null;
  @Field(() => String, { nullable: true }) course_id: string | null;
  @Field(() => String, { nullable: true }) assigned_to: string | null;
  @Field(() => GraphQLISODateTime, { nullable: true }) assigned_at: Date | null;
  @Field(() => String, { nullable: true }) admin_notes: string | null;
  @Field(() => GraphQLISODateTime, { nullable: true }) submitted_at: Date | null;
}
