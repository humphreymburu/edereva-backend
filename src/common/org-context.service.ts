import { Injectable, NotFoundException } from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';
import { OrganizationsRepository } from './organizations.repository';

const orgStorage = new AsyncLocalStorage<{ organizationId: string }>();

@Injectable()
export class OrgContextService {
  private cachedOrgId: string | null = null;

  constructor(private readonly organizations: OrganizationsRepository) {}

  enterOrganization(organizationId: string): void {
    orgStorage.enterWith({ organizationId });
  }

  runWithOrganization<T>(organizationId: string, callback: () => T): T {
    return orgStorage.run({ organizationId }, callback);
  }

  requireOrgId(): string {
    const current = orgStorage.getStore()?.organizationId;
    if (!current) {
      throw new NotFoundException('No organization context resolved for this request');
    }
    return current;
  }

  async getCurrentOrgIdOrDevFallback(): Promise<string> {
    const current = orgStorage.getStore()?.organizationId;
    if (current) return current;
    if (this.cachedOrgId) return this.cachedOrgId;
    const org = await this.organizations.findDefaultOrg();
    if (!org) {
      throw new NotFoundException('No organization seeded — run `npm run seed` first');
    }
    this.cachedOrgId = org.id;
    return this.cachedOrgId;
  }

  /**
   * Compatibility wrapper for legacy admin/demo paths. New public or
   * production-sensitive code should use requireOrgId().
   */
  async getDefaultOrgId(): Promise<string> {
    return this.getCurrentOrgIdOrDevFallback();
  }
}
