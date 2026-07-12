import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  Organization,
  OrganizationBranding,
  OrganizationSettings,
  Subscription,
} from '../database/entities/identity.entities';
import { CustomDomainStatus } from '../database/enums';

// Repository layer (custom repository pattern): all TypeORM access for
// organizations lives here. Services depend on this class, never on
// Repository<Organization> directly.
@Injectable()
export class OrganizationsRepository {
  constructor(
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(OrganizationSettings)
    private readonly settingsRepo: Repository<OrganizationSettings>,
    @InjectRepository(OrganizationBranding)
    private readonly brandingRepo: Repository<OrganizationBranding>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
  ) {}

  async findDefaultOrg(): Promise<Organization | null> {
    const rows = await this.orgRepo.find({ order: { createdAt: 'ASC' }, take: 1 });
    return rows[0] ?? null;
  }

  findByIds(ids: string[]): Promise<Organization[]> {
    return this.orgRepo.findBy({ id: In(ids) });
  }

  findBrandingByOrgIds(orgIds: string[]): Promise<OrganizationBranding[]> {
    return this.brandingRepo.findBy({ organizationId: In(orgIds) });
  }

  async findBrandingBySubdomain(subdomain: string): Promise<OrganizationBranding | null> {
    return this.brandingRepo.findOne({ where: { subdomain } });
  }

  async findBrandingByCustomDomain(customDomain: string): Promise<OrganizationBranding | null> {
    return this.brandingRepo.findOne({
      where: {
        customDomain,
        customDomainStatus: CustomDomainStatus.VERIFIED,
      },
    });
  }

  async findTenantProfile(organizationId: string) {
    const [organization, settings, branding, subscription] = await Promise.all([
      this.orgRepo.findOne({ where: { id: organizationId } }),
      this.settingsRepo.findOne({ where: { organizationId } }),
      this.brandingRepo.findOne({ where: { organizationId } }),
      this.subscriptionRepo.findOne({
        where: { organizationId },
        relations: { plan: true },
        order: { createdAt: 'DESC' },
      }),
    ]);
    if (!organization) return null;
    return { organization, settings, branding, subscription };
  }
}
