import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { PublicApplicantKind, PublicProductType } from '../../database/enums';

class PublicAttributionDto {
  @IsOptional()
  @IsString()
  source?: string;

  @IsOptional()
  @IsString()
  campaign?: string;

  @IsOptional()
  @IsString()
  referral_code?: string;

  @IsOptional()
  @IsString()
  landing_url?: string;

  @IsOptional()
  @IsUUID()
  branch_prefill_id?: string;
}

export class CreateEnquiryDto extends PublicAttributionDto {
  @IsString()
  @IsNotEmpty()
  full_name: string;

  @IsEmail()
  email: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsString()
  @IsNotEmpty()
  location: string;

  @IsString()
  @IsNotEmpty()
  query_text: string;

  @IsOptional()
  @IsUUID()
  branch_id?: string;

  // R12 — an enquiry always names the product being asked about; R14 keys the
  // confirmation email template off it.
  @IsEnum(PublicProductType)
  product_type: PublicProductType;

  @IsOptional()
  @IsUUID()
  product_category_id?: string;
}

export class ApplicationContactDto {
  @IsString()
  @IsNotEmpty()
  full_name: string;

  @IsString()
  @IsNotEmpty()
  relationship: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsString()
  @IsNotEmpty()
  town: string;
}

export class CreateApplicationDto extends PublicAttributionDto {
  @IsEnum(PublicProductType)
  product_type: PublicProductType;

  @IsEnum(PublicApplicantKind)
  applicant_kind: PublicApplicantKind = PublicApplicantKind.INDIVIDUAL;

  @IsOptional()
  @IsUUID()
  branch_id?: string;

  @IsOptional()
  @IsUUID()
  driving_category_id?: string;

  @IsOptional()
  @IsUUID()
  driving_stage_id?: string;

  @IsOptional()
  @IsUUID()
  study_mode_id?: string;

  @IsOptional()
  @IsUUID()
  course_id?: string;

  @IsString()
  @IsNotEmpty()
  full_name: string;

  @IsOptional()
  @IsString()
  surname?: string;

  @IsOptional()
  @IsString()
  other_names?: string;

  @IsOptional()
  @IsString()
  national_id?: string;

  @IsOptional()
  @IsString()
  passport_no?: string;

  @IsOptional()
  @IsString()
  kra_pin?: string;

  @IsOptional()
  @IsString()
  gender?: string;

  @IsOptional()
  @IsISO8601()
  date_of_birth?: string;

  @IsOptional()
  @IsString()
  nationality?: string;

  @IsOptional()
  @IsString()
  county?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  // M-Pesa number when it differs from the contact phone.
  @IsOptional()
  @IsString()
  payment_phone?: string;

  // R20 — the applicant's current driving class when the selected stage has
  // prerequisites.
  @IsOptional()
  @IsString()
  current_stage?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  years_of_experience?: number;

  @IsOptional()
  @IsBoolean()
  previous_driving?: boolean;

  @IsOptional()
  @IsString()
  previous_driving_description?: string;

  @IsOptional()
  @IsBoolean()
  impaired?: boolean;

  @IsOptional()
  @IsString()
  disability_description?: string;

  // R59 — assessment applications collect a postal address.
  @IsOptional()
  @IsString()
  address_box?: string;

  @IsOptional()
  @IsString()
  address_code?: string;

  @IsOptional()
  @IsString()
  address_town?: string;

  @IsOptional()
  @IsString()
  company_name?: string;

  // schema CHECK: at most two referee contacts (sequence_no IN (1,2)).
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => ApplicationContactDto)
  contacts?: ApplicationContactDto[];
}

// One driver row from a corporate CSV. Legacy column order (R56): name,
// phone, email, branch, category, classes. Everything is optional strings —
// per-row validation happens in the service so one bad row does not reject
// the whole batch.
export class CorporateDriverRowDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  branch?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  classes?: string;
}

export class UploadCorporateDriversDto {
  @IsOptional()
  @IsString()
  original_filename?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => CorporateDriverRowDto)
  drivers: CorporateDriverRowDto[];
}
