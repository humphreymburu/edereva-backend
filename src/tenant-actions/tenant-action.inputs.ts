import { Field, InputType, Int } from '@nestjs/graphql';
import { IsArray, IsBoolean, IsDateString, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator';

@InputType()
export class PlatformActionFilterInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  search?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  organization_id?: string;

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  statuses?: string[];

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  severities?: string[];

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  categories?: string[];

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  affected_capabilities?: string[];

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  assigned_platform_user_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  assignment?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsBoolean()
  overdue_only?: boolean;

  @Field({ nullable: true })
  @IsOptional()
  @IsDateString()
  due_before?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsDateString()
  created_after?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsDateString()
  updated_after?: string;

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  source_types?: string[];

  @Field({ nullable: true, defaultValue: 1 })
  @IsOptional()
  @Min(1)
  page?: number;

  @Field({ nullable: true, defaultValue: 25 })
  @IsOptional()
  @Min(1)
  page_size?: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  sort?: string;
}

@InputType()
export class PlatformActionSummaryFilterInput {
  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  organization_id?: string;

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  statuses?: string[];

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  severities?: string[];

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  categories?: string[];

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  assigned_platform_user_id?: string;
}

@InputType()
export class CreatePlatformActionInput {
  @Field()
  @IsUUID()
  organization_id: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  category: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  severity?: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  @MinLength(5)
  @MaxLength(300)
  title: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  @MaxLength(2000)
  description: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  source_type: string;

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  affected_capabilities?: string[];

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  assigned_platform_user_id?: string;
}

@InputType()
export class AssignPlatformActionInput {
  @Field()
  @IsUUID()
  action_item_id: string;

  @Field(() => Int)
  expected_version: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsUUID()
  assigned_platform_user_id?: string;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  reason?: string;
}

@InputType()
export class PlatformActionTransitionInput {
  @Field()
  @IsUUID()
  action_item_id: string;

  @Field(() => Int)
  expected_version: number;

  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  reason?: string;
}

@InputType()
export class SnoozePlatformActionInput {
  @Field()
  @IsUUID()
  action_item_id: string;

  @Field(() => Int)
  expected_version: number;

  @Field()
  @IsDateString()
  snoozed_until: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  @MaxLength(500)
  reason: string;
}

@InputType()
export class ResolvePlatformActionInput {
  @Field()
  @IsUUID()
  action_item_id: string;

  @Field(() => Int)
  expected_version: number;

  @Field()
  @IsString()
  @IsNotEmpty()
  resolution_code: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  @MaxLength(500)
  note: string;
}

@InputType()
export class CancelPlatformActionInput {
  @Field()
  @IsUUID()
  action_item_id: string;

  @Field(() => Int)
  expected_version: number;

  @Field()
  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  @MaxLength(500)
  reason: string;
}

@InputType()
export class AddPlatformActionNoteInput {
  @Field()
  @IsUUID()
  action_item_id: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(2000)
  note: string;
}
