import { Field, GraphQLISODateTime, Int, ObjectType } from '@nestjs/graphql';

@ObjectType('PlatformActionItem')
export class PlatformActionItemType {
  @Field() id: string;
  @Field() organization_id: string;
  @Field() category: string;
  @Field() severity: string;
  @Field() status: string;
  @Field() title: string;
  @Field() description: string;
  @Field() source_type: string;
  @Field(() => String, { nullable: true }) source_key: string | null;
  @Field(() => String, { nullable: true }) source_entity_type: string | null;
  @Field(() => String, { nullable: true }) source_entity_id: string | null;
  @Field(() => String, { nullable: true }) deduplication_key: string | null;
  @Field(() => [String]) affected_capabilities: string[];
  @Field(() => String, { nullable: true }) remediation_type: string | null;
  @Field(() => String, { nullable: true }) remediation_url: string | null;
  @Field(() => String, { nullable: true }) remediation_instructions: string | null;
  @Field(() => String, { nullable: true }) assigned_platform_user_id: string | null;
  @Field(() => PlatformUserRefType, { nullable: true }) assigned_user: PlatformUserRefType | null;
  @Field(() => String, { nullable: true }) created_by_platform_user_id: string | null;
  @Field(() => GraphQLISODateTime, { nullable: true }) acknowledged_at: Date | null;
  @Field(() => GraphQLISODateTime, { nullable: true }) started_at: Date | null;
  @Field(() => GraphQLISODateTime, { nullable: true }) due_at: Date | null;
  @Field(() => GraphQLISODateTime, { nullable: true }) snoozed_until: Date | null;
  @Field(() => GraphQLISODateTime, { nullable: true }) escalated_at: Date | null;
  @Field(() => String, { nullable: true }) resolved_by_platform_user_id: string | null;
  @Field(() => GraphQLISODateTime, { nullable: true }) resolved_at: Date | null;
  @Field(() => String, { nullable: true }) resolution_code: string | null;
  @Field(() => String, { nullable: true }) resolution_note: string | null;
  @Field(() => String, { nullable: true }) cancelled_by_platform_user_id: string | null;
  @Field(() => GraphQLISODateTime, { nullable: true }) cancelled_at: Date | null;
  @Field(() => String, { nullable: true }) cancellation_reason: string | null;
  @Field(() => GraphQLISODateTime, { nullable: true }) last_detected_at: Date | null;
  @Field(() => Int) occurrence_count: number;
  @Field(() => Int) version: number;
  @Field(() => GraphQLISODateTime) created_at: Date;
  @Field(() => GraphQLISODateTime) updated_at: Date;
  @Field(() => PlatformOrgRefType, { nullable: true }) organization: PlatformOrgRefType | null;
}

@ObjectType('PlatformUserRef')
export class PlatformUserRefType {
  @Field() id: string;
  @Field() full_name: string;
  @Field() email: string;
}

@ObjectType('PlatformOrgRef')
export class PlatformOrgRefType {
  @Field() id: string;
  @Field() name: string;
}

@ObjectType('PlatformActionPage')
export class PlatformActionPageType {
  @Field(() => [PlatformActionItemType]) items: PlatformActionItemType[];
  @Field(() => Int) total: number;
  @Field(() => Int) page: number;
  @Field(() => Int) page_size: number;
  @Field(() => Int) total_pages: number;
}

@ObjectType('PlatformActionSummary')
export class PlatformActionSummaryType {
  @Field(() => Int) open_total: number;
  @Field(() => Int) critical_open: number;
  @Field(() => Int) high_open: number;
  @Field(() => Int) unassigned: number;
  @Field(() => Int) overdue: number;
  @Field(() => Int) due_today: number;
  @Field(() => Int) acknowledged: number;
  @Field(() => Int) in_progress: number;
  @Field(() => Int) snoozed: number;
  @Field(() => Int) resolved_today: number;
  @Field(() => GraphQLISODateTime) generated_at: Date;
}

@ObjectType('PlatformActionEvent')
export class PlatformActionEventType {
  @Field() id: string;
  @Field() action_item_id: string;
  @Field() organization_id: string;
  @Field() actor_type: string;
  @Field(() => String, { nullable: true }) actor_id: string | null;
  @Field() event_type: string;
  @Field(() => String, { nullable: true }) from_status: string | null;
  @Field(() => String, { nullable: true }) to_status: string | null;
  @Field(() => String, { nullable: true }) note: string | null;
  @Field(() => GraphQLISODateTime) created_at: Date;
}

@ObjectType('PlatformActionEventPage')
export class PlatformActionEventPageType {
  @Field(() => [PlatformActionEventType]) items: PlatformActionEventType[];
  @Field(() => Int) total: number;
  @Field(() => Int) page: number;
  @Field(() => Int) page_size: number;
  @Field(() => Int) total_pages: number;
}

@ObjectType('PlatformActionReconcileResult')
export class PlatformActionReconcileResultType {
  @Field(() => Int) created: number;
  @Field(() => Int) updated: number;
  @Field(() => Int) resolved: number;
  @Field(() => Int) unchanged: number;
  @Field(() => Int) failed: number;
}

@ObjectType('PlatformActionReconcilePage')
export class PlatformActionReconcilePageType {
  @Field(() => Int) created: number;
  @Field(() => Int) updated: number;
  @Field(() => Int) resolved: number;
  @Field(() => Int) unchanged: number;
  @Field(() => Int) failed: number;
  @Field(() => String, { nullable: true }) next_cursor: string | null;
  @Field(() => Int) processed: number;
  @Field(() => Int) total: number;
}
