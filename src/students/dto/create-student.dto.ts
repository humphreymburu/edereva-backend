import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { PayerRelationship } from '../../database/enums';

export class StudentPayerDto {
  @IsString()
  @IsNotEmpty()
  full_name: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEnum(PayerRelationship)
  relationship?: PayerRelationship;
}

export class CreateStudentDto {
  @IsOptional()
  @IsUUID()
  registration_request_id?: string;

  @IsString()
  @IsNotEmpty()
  full_name: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsOptional()
  @IsString()
  national_id?: string;

  @IsOptional()
  @IsString()
  kra_pin?: string;

  @IsUUID()
  branch_id: string;

  @IsUUID()
  course_id: string;

  @IsOptional()
  @IsString()
  emergency_name?: string;

  @IsOptional()
  @IsString()
  emergency_phone?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => StudentPayerDto)
  payers?: StudentPayerDto[];

  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/)
  discount_kes?: string;

  @IsOptional()
  @Min(1)
  @Max(12)
  installment_count?: number;
}
