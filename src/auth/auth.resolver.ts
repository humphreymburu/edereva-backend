import { ConflictException, UseGuards } from '@nestjs/common';
import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import { GraphQLError } from 'graphql';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { StaffAuthGuard } from './guards/staff-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { TenantResolverService } from '../common/tenant-resolver.service';
import { TenantAccessPolicyService } from '../common/tenant-access-policy.service';
import {
  LogoutInput,
  RefreshInput,
  RequestPasswordResetInput,
  ResetPasswordInput,
  StaffLoginInput,
} from '../graphql/inputs';
import {
  AuthMessageType,
  StaffAuthPayloadType,
  StaffUserType,
} from '../graphql/types';
import { StaffUser } from '../database/entities/identity.entities';

function toStaffUserType(user: StaffUser): StaffUserType {
  return {
    id: user.id,
    organization_id: user.organizationId,
    full_name: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
  };
}

@Resolver()
@UseGuards(StaffAuthGuard, RolesGuard)
export class AuthResolver {
  constructor(
    private readonly auth: AuthService,
    private readonly tenants: TenantResolverService,
    private readonly accessPolicy: TenantAccessPolicyService,
  ) {}

  @Public()
  @Mutation(() => StaffAuthPayloadType)
  async login(@Args('input') input: StaffLoginInput): Promise<StaffAuthPayloadType> {
    const tenant = input.tenant_slug
      ? await this.tenants.resolveRequired({ tenantSlug: input.tenant_slug })
      : null;
    try {
      const result = await this.auth.login(input.email, input.password, tenant?.organizationId);
      await this.accessPolicy.assertAvailable(result.user.organizationId);
      return {
        access_token: result.access_token,
        token_type: result.token_type,
        expires_in: result.expires_in,
        refresh_token: result.refresh_token,
        user: toStaffUserType(result.user),
      };
    } catch (e) {
      if (e instanceof ConflictException) {
        const response = e.getResponse() as any;
        if (response?.organizations?.length) {
          throw new GraphQLError(response.message, {
            extensions: {
              code: 'TENANT_SELECTION_REQUIRED',
              organizations: response.organizations,
            },
          });
        }
      }
      throw e;
    }
  }

  @Query(() => StaffUserType)
  me(@CurrentUser() user: StaffUser): StaffUserType {
    return toStaffUserType(user);
  }

  @Mutation(() => AuthMessageType)
  logout(@Args('input', { nullable: true }) input: LogoutInput, @Context() context: any): AuthMessageType {
    const header: string | undefined = context?.req?.headers?.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    this.auth.revokeTokenFromHeader(token);
    if (input?.refreshToken) this.auth.revokeRefreshToken(input.refreshToken);
    return { success: true, message: 'Logged out' };
  }

  @Public()
  @Mutation(() => StaffAuthPayloadType)
  async refresh(@Args('input') input: RefreshInput): Promise<StaffAuthPayloadType> {
    const result = await this.auth.refresh(input.refreshToken);
    return { ...result, user: toStaffUserType(result.user) };
  }

  @Public()
  @Mutation(() => AuthMessageType)
  requestPasswordReset(@Args('input') input: RequestPasswordResetInput) {
    return this.auth.requestPasswordReset(input.email);
  }

  @Public()
  @Mutation(() => AuthMessageType)
  resetPassword(@Args('input') input: ResetPasswordInput) {
    return this.auth.resetPassword(input.token, input.password);
  }
}
