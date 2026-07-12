// Enum values mirror .codex/schema.sql §1. enumName keeps the Postgres type
// names identical to the SQL reference so code-first sync and the hand-written
// schema stay interchangeable.

export enum LeadChannel {
  FACEBOOK = 'facebook',
  TIKTOK = 'tiktok',
  WHATSAPP = 'whatsapp',
  WALK_IN = 'walk_in',
  REFERRAL = 'referral',
  ORGANIC = 'organic',
  OTHER = 'other',
}

export enum LeadStatus {
  NEW = 'new',
  CONTACTED = 'contacted',
  NURTURING = 'nurturing',
  QUALIFIED = 'qualified',
  CONVERTED = 'converted',
  LOST = 'lost',
}

export enum StudentStatus {
  PROSPECT = 'prospect',
  ENROLLED = 'enrolled',
  ACTIVE = 'active',
  GRADUATED = 'graduated',
  DROPPED = 'dropped',
  SUSPENDED = 'suspended',
}

export enum EnrollmentStatus {
  PENDING_PAYMENT = 'pending_payment',
  ACTIVE = 'active',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  TRANSFERRED = 'transferred',
}

export enum PayerRelationship {
  SELF = 'self',
  MOTHER = 'mother',
  FATHER = 'father',
  GUARDIAN = 'guardian',
  SPONSOR = 'sponsor',
  EMPLOYER = 'employer',
  OTHER = 'other',
}

export enum PaymentMethod {
  MPESA_STK = 'mpesa_stk',
  MPESA_MANUAL = 'mpesa_manual',
  PESALINK = 'pesalink',
  BANK_TRANSFER = 'bank_transfer',
  CARD = 'card',
  CASH = 'cash',
  CORPORATE_INVOICE = 'corporate_invoice',
}

export enum PaymentStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  FAILED = 'failed',
  REVERSED = 'reversed',
}

export enum InstallmentStatus {
  SCHEDULED = 'scheduled',
  PARTIALLY_PAID = 'partially_paid',
  PAID = 'paid',
  OVERDUE = 'overdue',
  WAIVED = 'waived',
}

export enum MpesaTxStatus {
  INITIATED = 'initiated',
  PENDING = 'pending',
  SUCCESS = 'success',
  FAILED = 'failed',
  TIMEOUT = 'timeout',
  REVERSED = 'reversed',
}

export enum LessonType {
  PRACTICAL = 'practical',
  THEORY = 'theory',
}

export enum LessonStatus {
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  NO_SHOW = 'no_show',
  CANCELLED = 'cancelled',
}

export enum VehicleStatus {
  ACTIVE = 'active',
  MAINTENANCE = 'maintenance',
  ACCIDENT = 'accident',
  RETIRED = 'retired',
}

export enum PublicProductType {
  LEARNER = 'learner',
  PREMIER = 'premier',
  REFRESHER = 'refresher',
  ASSESSMENT = 'assessment',
}

export enum PublicApplicantKind {
  INDIVIDUAL = 'individual',
  CORPORATE = 'corporate',
}

export enum PublicRecordStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  ERP_PENDING = 'erp_pending',
  ERP_ACCEPTED = 'erp_accepted',
  PAYMENT_PENDING = 'payment_pending',
  PAYMENT_REQUESTED = 'payment_requested',
  PAID = 'paid',
  CONVERTED = 'converted',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
}

export enum PublicEnquiryStatus {
  SUBMITTED = 'submitted',
  ERP_PENDING = 'erp_pending',
  ERP_ACCEPTED = 'erp_accepted',
  RESPONDED = 'responded',
  CLOSED = 'closed',
  FAILED = 'failed',
}

export enum CorporateDriverStatus {
  PARSED = 'parsed',
  INVALID = 'invalid',
  SUBMITTED = 'submitted',
  ACCEPTED = 'accepted',
  FAILED = 'failed',
}

export enum PublicEmailStatus {
  NOT_REQUIRED = 'not_required',
  QUEUED = 'queued',
  SENT = 'sent',
  FAILED = 'failed',
}

export enum StaffRole {
  OWNER = 'owner',
  ADMIN = 'admin',
  DIRECTOR = 'director',
  BRANCH_MANAGER = 'branch_manager',
  STAFF = 'staff',
  INSTRUCTOR = 'instructor',
  RECEPTIONIST = 'receptionist',
  STUDENT = 'student',
  PARENT = 'parent',
}

export enum StaffStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  SUSPENDED = 'suspended',
}

export enum OrganizationStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  CANCELLED = 'cancelled',
}

export enum OrganizationOnboardingStatus {
  STARTED = 'started',
  PROFILE_COMPLETE = 'profile_complete',
  READY = 'ready',
}

export enum CustomDomainStatus {
  NOT_CONFIGURED = 'not_configured',
  PENDING = 'pending',
  VERIFIED = 'verified',
  FAILED = 'failed',
}

export enum PortalLoginMode {
  STUDENT_NUMBER = 'student_number',
  PHONE = 'phone',
  EMAIL = 'email',
}

export enum SubscriptionTier {
  STARTER = 'starter',
  GROWTH = 'growth',
  PRO = 'pro',
  ENTERPRISE = 'enterprise',
}

export enum SubscriptionStatus {
  TRIALING = 'trialing',
  ACTIVE = 'active',
  PAST_DUE = 'past_due',
  CANCELLED = 'cancelled',
}

export enum UsageMetric {
  SMS = 'sms',
  WHATSAPP = 'whatsapp',
  ENROLLED_STUDENT_LEVY = 'enrolled_student_levy',
}

export enum PlatformRole {
  PLATFORM_OWNER = 'platform_owner',
  PLATFORM_ADMIN = 'platform_admin',
  PLATFORM_SUPPORT = 'platform_support',
  PLATFORM_BILLING = 'platform_billing',
  PLATFORM_READONLY = 'platform_readonly',
}

export enum PlatformUserStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  SUSPENDED = 'suspended',
}

export enum TenantActionStatus {
  OPEN = 'open',
  ACKNOWLEDGED = 'acknowledged',
  IN_PROGRESS = 'in_progress',
  SNOOZED = 'snoozed',
  ESCALATED = 'escalated',
  RESOLVED = 'resolved',
  CANCELLED = 'cancelled',
}

export enum TenantActionSeverity {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

export enum TenantActionCategory {
  BILLING = 'billing',
  SUBSCRIPTION = 'subscription',
  ONBOARDING = 'onboarding',
  TENANT_ACCESS = 'tenant_access',
  OWNER_ACCOUNT = 'owner_account',
  PUBLIC_FUNNEL = 'public_funnel',
  CUSTOM_DOMAIN = 'custom_domain',
  PAYMENTS = 'payments',
  USAGE_LIMIT = 'usage_limit',
  INTEGRATION = 'integration',
  SECURITY = 'security',
  DATA_QUALITY = 'data_quality',
  SUPPORT = 'support',
  PLATFORM_HEALTH = 'platform_health',
  OTHER = 'other',
}

export enum TenantActionSourceType {
  SUBSCRIPTION_STATE = 'subscription_state',
  TENANT_STATUS = 'tenant_status',
  ONBOARDING = 'onboarding',
  OWNER_ACCOUNT = 'owner_account',
  PUBLIC_FUNNEL = 'public_funnel',
  CUSTOM_DOMAIN = 'custom_domain',
  USAGE_LIMIT = 'usage_limit',
  PAYMENT_INTEGRATION = 'payment_integration',
  HEALTH_CHECK = 'health_check',
  SECURITY = 'security',
  MANUAL = 'manual',
}

export enum TenantActionEventType {
  CREATED = 'created',
  DETECTED = 'detected',
  ASSIGNED = 'assigned',
  ACKNOWLEDGED = 'acknowledged',
  STARTED = 'started',
  SNOOZED = 'snoozed',
  ESCALATED = 'escalated',
  NOTIFIED = 'notified',
  NOTE_ADDED = 'note_added',
  REMEDIATED = 'remediated',
  RESOLVED = 'resolved',
  REOPENED = 'reopened',
  CANCELLED = 'cancelled',
}

export enum TenantActionResolutionCode {
  SYSTEM_RECOVERED = 'system_recovered',
  MANUALLY_RESOLVED = 'manually_resolved',
  DUPLICATE = 'duplicate',
  NOT_APPLICABLE = 'not_applicable',
  OVERRIDE = 'override',
}

export enum TenantActionActorType {
  PLATFORM_USER = 'platform_user',
  SYSTEM = 'system',
  TENANT_USER = 'tenant_user',
}
