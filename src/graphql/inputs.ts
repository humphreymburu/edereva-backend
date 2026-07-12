import { Field, Float, InputType, Int } from '@nestjs/graphql';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  LeadChannel,
  LeadStatus,
  LessonType,
  PaymentMethod,
  PayerRelationship,
  PublicApplicantKind,
  PublicProductType,
} from '../database/enums';

// GraphQL input types. class-validator runs through the global
// ValidationPipe exactly as it does for the REST DTOs.

@InputType()
export class StaffLoginInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  email: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  password: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  tenant_slug?: string;
}

@InputType()
export class RefreshInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}

@InputType()
export class LogoutInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  refreshToken?: string;
}

@InputType()
export class ApproveInstructorCommissionInput {
  @Field()
  @IsUUID()
  instructor_id: string;

  @Field()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  period: string;

  @Field({ nullable: true })
  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/)
  revenue_snapshot_kes?: string;
}

@InputType()
export class UpdateMpesaConfigInput {
  @Field() @IsString() environment: string;
  @Field({ nullable: true }) @IsOptional() @IsString() shortcode?: string;
  @Field({ nullable: true }) @IsOptional() @IsString() consumer_key?: string;
  @Field({ nullable: true }) @IsOptional() @IsString() consumer_secret?: string;
  @Field({ nullable: true }) @IsOptional() @IsString() passkey?: string;
  @Field({ nullable: true }) @IsOptional() @IsString() callback_url?: string;
  @Field() @IsBoolean() is_active: boolean;
}

@InputType()
export class RequestPasswordResetInput {
  @Field()
  @IsEmail()
  email: string;
}

@InputType()
export class ResetPasswordInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  token: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  password: string;
}

@InputType()
export class StudentPayerInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  full_name: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  phone?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsEnum(PayerRelationship)
  relationship?: PayerRelationship;
}

@InputType()
export class CreateStudentInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  registration_request_id?: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  full_name: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  phone: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  national_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  kra_pin?: string;

  @Field()
  @IsUUID()
  branch_id: string;

  @Field()
  @IsUUID()
  course_id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  emergency_name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  emergency_phone?: string;

  @Field(() => [StudentPayerInput], { nullable: true })
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => StudentPayerInput)
  payers?: StudentPayerInput[];

  @Field({ nullable: true })
  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/)
  discount_kes?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(1)
  @Max(12)
  installment_count?: number;
}

@InputType()
export class ExtractIdDocumentInput {
  @Field()
  @IsString()
  @MaxLength(8_000_000)
  image_base64: string;

  @Field()
  @IsString()
  mime_type: string;
}

@InputType()
export class CreateLeadInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  full_name?: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  phone: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsEnum(LeadChannel)
  channel?: LeadChannel;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  source_detail?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  branch_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  consent_marketing?: boolean;
}

@InputType()
export class UpdateLeadStatusInput {
  @Field()
  @IsUUID()
  id: string;

  @Field()
  @IsEnum(LeadStatus)
  status: LeadStatus;
}

@InputType()
export class UpdateBranchInput {
  @Field()
  @IsUUID()
  id: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  name: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  county?: string;
}

@InputType()
export class CreateLessonInput {
  @Field()
  @IsUUID()
  enrollment_id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  instructor_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  vehicle_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsEnum(LessonType)
  lesson_type?: LessonType;

  @Field()
  @IsISO8601()
  scheduled_start: string;

  @Field()
  @IsISO8601()
  scheduled_end: string;
}

@InputType()
export class InitiateStkInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  phone: string;

  @Field()
  @Matches(/^\d+(\.\d{1,2})?$/, { message: 'amount_kes must be a positive decimal string' })
  amount_kes: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  public_application_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  enrollment_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  branch_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  account_reference?: string;
}

@InputType('SendDebtorReminderInput')
export class SendDebtorReminderInput {
  @Field()
  @IsUUID()
  student_id: string;
}

@InputType()
export class RecordManualPaymentInput {
  @Field()
  @IsUUID()
  enrollment_id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  branch_id?: string;

  @Field()
  @Matches(/^\d+(\.\d{1,2})?$/, { message: 'amount_kes must be a positive decimal string' })
  amount_kes: string;

  @Field()
  @IsEnum(PaymentMethod)
  method: PaymentMethod;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  external_reference?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  notes?: string;
}

@InputType()
export class CreateEnquiryInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  full_name: string;

  @Field()
  @IsEmail()
  email: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  phone: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  location: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  query_text: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  branch_id?: string;

  // R12 — an enquiry always names the product being asked about.
  @Field()
  @IsEnum(PublicProductType)
  product_type: PublicProductType;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  product_category_id?: string;
}

@InputType()
export class ApplicationContactInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  full_name: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  relationship: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  phone: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsEmail()
  email?: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  town: string;
}

@InputType()
export class UpdateTenantProfileInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  primary_phone?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsEmail()
  email?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  legal_name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  kra_pin?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  logo_url?: string;
}

@InputType()
export class UpdateTenantPublishingInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  public_profile_enabled?: boolean;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  public_apply_enabled?: boolean;
}

@InputType()
export class CreateInstructorInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  branch_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  staff_user_id?: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  full_name: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  phone: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  national_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  email?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  ntsa_badge_number?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsISO8601()
  ntsa_badge_expiry?: string;
}

@InputType()
export class UpdateInstructorInput {
  @Field()
  @IsUUID()
  id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  staff_user_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  full_name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  phone?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  email?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  ntsa_badge_number?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsISO8601()
  ntsa_badge_expiry?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

@InputType()
export class CreateVehicleInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  branch_id?: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  registration_number: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  make?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  model?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(1900)
  year?: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  transmission?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsISO8601()
  inspection_expiry?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsISO8601()
  insurance_expiry?: string;
}

@InputType()
export class UpdateVehicleInput {
  @Field()
  @IsUUID()
  id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  registration_number?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  make?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  model?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(1900)
  year?: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  transmission?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  status?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsISO8601()
  inspection_expiry?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsISO8601()
  insurance_expiry?: string;
}

@InputType()
export class UpdateLessonStatusInput {
  @Field()
  @IsUUID()
  id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  notes?: string;
}

@InputType()
export class CancelLessonInput {
  @Field()
  @IsUUID()
  id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  reason?: string;
}

@InputType()
export class ConfirmAttendanceInput {
  @Field()
  @IsUUID()
  id: string;
}

@InputType()
export class RescheduleLessonInput {
  @Field()
  @IsUUID()
  id: string;

  @Field()
  @IsISO8601()
  scheduled_start: string;

  @Field()
  @IsISO8601()
  scheduled_end: string;
}

@InputType()
export class UpdateApplicationStatusInput {
  @Field()
  @IsUUID()
  id: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  status: string;
}

@InputType()
export class AssignApplicationInput {
  @Field()
  @IsUUID()
  id: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsUUID()
  assigned_to?: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  admin_notes?: string;
}

@InputType()
export class ConvertApplicationInput {
  @Field()
  @IsUUID()
  id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  branch_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  course_id?: string;
}

@InputType()
export class CreateCourseInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  name: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  external_code?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  ntsa_class?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(0)
  required_practical_hours?: number;

  @Field({ nullable: true })
  @IsOptional()
  @Min(0)
  required_theory_hours?: number;

  @Field()
  @Matches(/^\d+(\.\d{1,2})?$/)
  default_fee_kes: string;

  @Field({ nullable: true })
  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/)
  minimum_deposit_percent?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(1)
  duration_days?: number;
}

@InputType()
export class UpdateCourseInput {
  @Field()
  @IsUUID()
  id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  external_code?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  ntsa_class?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(0)
  required_practical_hours?: number;

  @Field({ nullable: true })
  @IsOptional()
  @Min(0)
  required_theory_hours?: number;

  @Field({ nullable: true })
  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/)
  default_fee_kes?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/)
  minimum_deposit_percent?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(1)
  duration_days?: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

@InputType()
export class CreateProductCategoryInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  code: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  name: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  product_type?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(0)
  sort_order?: number;
}

@InputType()
export class UpdateProductCategoryInput {
  @Field()
  @IsUUID()
  id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  product_type?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(0)
  sort_order?: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

@InputType()
export class CreateDrivingCategoryInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  code: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  name: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  course_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(0)
  sort_order?: number;
}

@InputType()
export class UpdateDrivingCategoryInput {
  @Field()
  @IsUUID()
  id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  code?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  course_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(0)
  sort_order?: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

@InputType()
export class CreateDrivingStageInput {
  @Field()
  @IsUUID()
  driving_category_id: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  code: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  name: string;

  @Field({ nullable: true })
  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/)
  default_fee_kes?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/)
  extra_charges_kes?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(1)
  age_limit_years?: number;

  @Field({ nullable: true })
  @IsOptional()
  @Min(0)
  required_experience_years?: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  prerequisite_stage_code?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(0)
  sort_order?: number;
}

@InputType()
export class UpdateDrivingStageInput {
  @Field()
  @IsUUID()
  id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  code?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/)
  default_fee_kes?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/)
  extra_charges_kes?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(1)
  age_limit_years?: number;

  @Field({ nullable: true })
  @IsOptional()
  @Min(0)
  required_experience_years?: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  prerequisite_stage_code?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(0)
  sort_order?: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

@InputType()
export class CreateStudyModeInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  code: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  name: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(0)
  sort_order?: number;
}

@InputType()
export class UpdateStudyModeInput {
  @Field()
  @IsUUID()
  id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  code?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @Min(0)
  sort_order?: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

@InputType()
export class CreateApplicationInput {
  @Field()
  @IsEnum(PublicProductType)
  product_type: PublicProductType;

  @Field({ nullable: true, defaultValue: PublicApplicantKind.INDIVIDUAL })
  @IsEnum(PublicApplicantKind)
  applicant_kind: PublicApplicantKind;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  branch_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  driving_category_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  driving_stage_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  study_mode_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  course_id?: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  full_name: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  surname?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  other_names?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  national_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  passport_no?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  kra_pin?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  gender?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsISO8601()
  date_of_birth?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  nationality?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  county?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsEmail()
  email?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  phone?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  payment_phone?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  current_stage?: string;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @Min(0)
  years_of_experience?: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  previous_driving?: boolean;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  previous_driving_description?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  impaired?: boolean;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  disability_description?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  address_box?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  address_code?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  address_town?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  company_name?: string;

  @Field(() => [ApplicationContactInput], { nullable: true })
  @IsOptional()
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => ApplicationContactInput)
  contacts?: ApplicationContactInput[];
}
