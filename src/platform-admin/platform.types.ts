import { Field, GraphQLISODateTime, Int, ObjectType } from '@nestjs/graphql';

@ObjectType('PlatformUser')
export class PlatformUserType {
  @Field() id: string;
  @Field() full_name: string;
  @Field() email: string;
  @Field(() => String, { nullable: true }) phone: string | null;
  @Field() role: string;
  @Field() status: string;
  @Field(() => GraphQLISODateTime, { nullable: true }) last_login_at: Date | null;
  @Field(() => GraphQLISODateTime) created_at: Date;
}

@ObjectType('PlatformAuthPayload')
export class PlatformAuthPayloadType {
  @Field() access_token: string;
  @Field() token_type: string;
  @Field(() => Int) expires_in: number;
  @Field() refresh_token: string;
  @Field(() => PlatformUserType) user: PlatformUserType;
}

@ObjectType('PlatformAuthMessage')
export class PlatformAuthMessageType {
  @Field() success: boolean;
  @Field() message: string;
}

@ObjectType('TenantOwnerInfo')
export class TenantOwnerInfoType {
  @Field() id: string;
  @Field() full_name: string;
  @Field() email: string;
  @Field(() => String, { nullable: true }) phone: string | null;
}

@ObjectType('TenantSubscriptionSummary')
export class TenantSubscriptionSummaryType {
  @Field() id: string;
  @Field() status: string;
  @Field(() => GraphQLISODateTime, { nullable: true }) trial_ends_at: Date | null;
  @Field() access_restricted: boolean;
  @Field(() => String, { nullable: true }) plan_code: string | null;
  @Field(() => String, { nullable: true }) plan_name: string | null;
  @Field(() => String, { nullable: true }) current_period_start: string | null;
  @Field(() => String, { nullable: true }) current_period_end: string | null;
  @Field(() => String, { nullable: true }) restriction_reason: string | null;
  @Field(() => GraphQLISODateTime, { nullable: true }) restricted_at: Date | null;
}

@ObjectType('TenantRow')
export class TenantRowType {
  @Field() id: string;
  @Field() name: string;
  @Field(() => String, { nullable: true }) legal_name: string | null;
  @Field(() => String, { nullable: true }) kra_pin: string | null;
  @Field(() => String, { nullable: true }) primary_phone: string | null;
  @Field(() => String, { nullable: true }) email: string | null;
  @Field() country: string;
  @Field() status: string;
  @Field() onboarding_status: string;
  @Field(() => GraphQLISODateTime, { nullable: true }) suspended_at: Date | null;
  @Field(() => String, { nullable: true }) subdomain: string | null;
  @Field(() => String, { nullable: true }) custom_domain: string | null;
  @Field() public_profile_enabled: boolean;
  @Field() public_apply_enabled: boolean;
  @Field(() => TenantSubscriptionSummaryType, { nullable: true }) subscription: TenantSubscriptionSummaryType | null;
  @Field(() => TenantOwnerInfoType, { nullable: true }) owner: TenantOwnerInfoType | null;
  @Field(() => GraphQLISODateTime) created_at: Date;
}

@ObjectType('TenantListResult')
export class TenantListResultType {
  @Field(() => [TenantRowType]) items: TenantRowType[];
  @Field(() => Int) total: number;
  @Field(() => Int) page: number;
  @Field(() => Int) pageSize: number;
  @Field(() => Int) totalPages: number;
}

@ObjectType('TenantDetail')
export class TenantDetailType {
  @Field(() => TenantRowType) organization: TenantRowType;
  @Field(() => TenantSubscriptionSummaryType, { nullable: true }) subscription: TenantSubscriptionSummaryType | null;
  @Field(() => TenantOwnerInfoType, { nullable: true }) owner: TenantOwnerInfoType | null;
}

@ObjectType('TenantHealthCheck')
export class TenantHealthCheckType {
  @Field() key: string;
  @Field() label: string;
  @Field() ok: boolean;
  @Field(() => String, { nullable: true }) reason: string | null;
}

@ObjectType('PlatformAuditLogEntry')
export class PlatformAuditLogEntryType {
  @Field() id: string;
  @Field() action: string;
  @Field() target_type: string;
  @Field(() => String, { nullable: true }) target_id: string | null;
  @Field(() => String, { nullable: true }) organization_id: string | null;
  @Field(() => String, { nullable: true }) reason: string | null;
  @Field(() => String, { nullable: true }) request_ip: string | null;
  @Field(() => String, { nullable: true }) user_agent: string | null;
  @Field(() => GraphQLISODateTime) created_at: Date;
  @Field(() => PlatformUserType, { nullable: true }) actor: PlatformUserType | null;
}

@ObjectType('PlatformAuditLogResult')
export class PlatformAuditLogResultType {
  @Field(() => [PlatformAuditLogEntryType]) items: PlatformAuditLogEntryType[];
  @Field(() => Int) total: number;
  @Field(() => Int) page: number;
  @Field(() => Int) pageSize: number;
  @Field(() => Int) totalPages: number;
}

@ObjectType('PlatformPlan')
export class PlatformPlanType {
  @Field() id: string;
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
  @Field() is_active: boolean;
}

@ObjectType('PlatformUsageRecord')
export class PlatformUsageRecordType {
  @Field() id: string;
  @Field() organization_id: string;
  @Field() metric: string;
  @Field(() => Int) quantity: number;
  @Field() unit_cost_kes: string;
  @Field() billed: boolean;
  @Field(() => GraphQLISODateTime) occurred_at: Date;
}

@ObjectType('PlatformOverviewStats')
export class PlatformOverviewStatsType {
  @Field(() => Int) total_tenants: number;
  @Field(() => Int) active_tenants: number;
  @Field(() => Int) suspended_tenants: number;
  @Field(() => Int) cancelled_tenants: number;
  @Field(() => Int) trialing_tenants: number;
  @Field(() => Int) restricted_tenants: number;
  @Field(() => Int) onboarding_incomplete: number;
  @Field(() => Int) tenants_without_owner: number;
  @Field(() => Int) tenants_this_week: number;
  @Field(() => Int) past_due_tenants: number;
}

@ObjectType('PlatformUserListItem')
export class PlatformUserListItemType {
  @Field() id: string;
  @Field() full_name: string;
  @Field() email: string;
  @Field(() => String, { nullable: true }) phone: string | null;
  @Field() role: string;
  @Field() status: string;
  @Field(() => GraphQLISODateTime, { nullable: true }) last_login_at: Date | null;
  @Field(() => GraphQLISODateTime) created_at: Date;
}
