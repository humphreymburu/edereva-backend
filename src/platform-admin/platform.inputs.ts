import { Field, InputType, Int } from '@nestjs/graphql';
import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, IsUUID, Min } from 'class-validator';

@InputType()
export class PlatformLoginInput {
  @Field()
  @IsEmail()
  email: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  password: string;
}

@InputType()
export class PlatformRefreshInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}

@InputType()
export class PlatformLogoutInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  refreshToken?: string;
}

@InputType()
export class PlatformTenantFilterInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  status?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  onboarding_status?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  subscription_status?: string;

  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  access_restricted?: boolean;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  search?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  plan?: string;

  @Field({ nullable: true, defaultValue: 1 })
  @IsOptional()
  @Min(1)
  page?: number;

  @Field({ nullable: true, defaultValue: 25 })
  @IsOptional()
  @Min(1)
  page_size?: number;
}

@InputType()
export class PlatformAuditLogFilterInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  actor_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  organization_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  action?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  target_type?: string;

  @Field({ nullable: true, defaultValue: 1 })
  @IsOptional()
  @Min(1)
  page?: number;

  @Field({ nullable: true, defaultValue: 25 })
  @IsOptional()
  @Min(1)
  page_size?: number;
}

@InputType()
export class PlatformActionWithReasonInput {
  @Field()
  @IsUUID()
  organization_id: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  reason: string;
}

@InputType()
export class PlatformChangePlanInput {
  @Field()
  @IsUUID()
  organization_id: string;

  @Field()
  @IsUUID()
  plan_id: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  reason: string;
}

@InputType()
export class CreatePlanInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  code: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  name: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  price_kes_monthly: string;

  @Field(() => Int)
  included_sms: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  max_branches?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  max_instructors?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  max_students?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  max_vehicles?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  max_users?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  max_storage_mb?: number;

  @Field({ nullable: true })
  @IsOptional()
  features?: string;
}

@InputType()
export class UpdatePlanInput {
  @Field()
  @IsUUID()
  id: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  code?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  name?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  price_kes_monthly?: string;

  @Field({ nullable: true })
  @IsOptional()
  included_sms?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  max_branches?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  max_instructors?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  max_students?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  max_vehicles?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  max_users?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  max_storage_mb?: number;

  @Field({ nullable: true })
  @IsOptional()
  features?: string;

  @Field({ nullable: true })
  @IsOptional()
  is_active?: boolean;
}

@InputType()
export class CreatePlatformUserInput {
  @Field()
  @IsString()
  @IsNotEmpty()
  full_name: string;

  @Field()
  @IsEmail()
  email: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  phone?: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  password: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  role: string;
}
