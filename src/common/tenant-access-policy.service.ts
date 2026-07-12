import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OrganizationStatus } from '../database/enums';
import { OrganizationsRepository } from './organizations.repository';

export type TenantAccessFailureCode = 'TENANT_SUSPENDED' | 'TENANT_ACCESS_RESTRICTED';

@Injectable()
export class TenantAccessPolicyService {
  constructor(private readonly organizations: OrganizationsRepository) {}

  async assertAvailable(organizationId: string): Promise<void> {
    const profile = await this.organizations.findTenantProfile(organizationId);
    if (!profile) throw new NotFoundException('Driving school tenant was not found');

    if (profile.organization.status !== OrganizationStatus.ACTIVE) {
      this.deny('TENANT_SUSPENDED', 'This driving school is currently unavailable');
    }
    if (profile.subscription?.accessRestricted) {
      this.deny('TENANT_ACCESS_RESTRICTED', 'This driving school is currently unavailable');
    }
  }

  async filterAvailableOrganizationIds(organizationIds: string[]): Promise<string[]> {
    const results = await Promise.all(
      organizationIds.map(async (organizationId) => {
        try {
          await this.assertAvailable(organizationId);
          return organizationId;
        } catch (error) {
          if (error instanceof ForbiddenException || error instanceof NotFoundException) return null;
          throw error;
        }
      }),
    );
    return results.filter((id): id is string => Boolean(id));
  }

  private deny(code: TenantAccessFailureCode, message: string): never {
    throw new ForbiddenException({ code, message });
  }
}
