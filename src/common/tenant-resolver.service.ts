import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OrganizationsRepository } from './organizations.repository';
import { TenantAccessPolicyService } from './tenant-access-policy.service';

export type TenantResolutionSource = 'subdomain' | 'custom_domain' | 'path' | 'header';

export interface TenantResolution {
  source: TenantResolutionSource;
  organizationId: string;
  slug: string | null;
  host: string | null;
}

const RESERVED_SUBDOMAINS = new Set([
  'www',
  'app',
  'api',
  'admin',
  'apply',
  'portal',
  'support',
  'billing',
  'drivva',
]);

function normalizeHost(value?: string | null): string | null {
  if (!value) return null;
  const first = value.split(',')[0]?.trim().toLowerCase();
  if (!first) return null;
  return first.replace(/:\d+$/, '').replace(/^www\./, '');
}

export function normalizeTenantSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

@Injectable()
export class TenantResolverService {
  private readonly logger = new Logger(TenantResolverService.name);
  private readonly cache = new Map<string, { value: TenantResolution; expiresAt: number }>();
  private readonly cacheTtlMs = 60_000;

  constructor(
    private readonly config: ConfigService,
    private readonly organizations: OrganizationsRepository,
    private readonly accessPolicy: TenantAccessPolicyService,
  ) {}

  async resolveFromSlug(
    value?: string | null,
    source: TenantResolutionSource = 'path',
  ): Promise<TenantResolution | null> {
    if (!value) return null;
    const slug = normalizeTenantSlug(value);
    if (!slug || RESERVED_SUBDOMAINS.has(slug)) return null;
    const cacheKey = `slug:${source}:${slug}`;
    const cached = this.getCached(cacheKey);
    if (cached) return cached;
    const branding = await this.organizations.findBrandingBySubdomain(slug);
    if (!branding?.organizationId) return null;
    return this.setCached(cacheKey, {
      source,
      organizationId: branding.organizationId,
      slug: branding.subdomain,
      host: null,
    });
  }

  async resolveFromHost(value?: string | null): Promise<TenantResolution | null> {
    const host = normalizeHost(value);
    if (!host) return null;
    const cacheKey = `host:${host}`;
    const cached = this.getCached(cacheKey);
    if (cached) return cached;

    const customDomain = await this.organizations.findBrandingByCustomDomain(host);
    if (customDomain?.organizationId) {
      return this.setCached(cacheKey, {
        source: 'custom_domain',
        organizationId: customDomain.organizationId,
        slug: customDomain.subdomain,
        host,
      });
    }

    const slug = this.slugFromHost(host);
    if (!slug) return null;
    const resolved = await this.resolveFromSlug(slug, 'subdomain');
    return resolved ? this.setCached(cacheKey, { ...resolved, host }) : null;
  }

  async resolveRequired(input: {
    tenantSlug?: string | null;
    pathSlug?: string | null;
    forwardedHost?: string | null;
    host?: string | null;
  }): Promise<TenantResolution> {
    const byHeader = input.tenantSlug
      ? await this.resolveRequiredSlug(input.tenantSlug, 'header', input)
      : null;
    const byPath = input.pathSlug
      ? await this.resolveRequiredSlug(input.pathSlug, 'path', input)
      : null;
    const byForwardedHost = await this.resolveFromHost(input.forwardedHost);
    const byHost = await this.resolveFromHost(input.host);
    const resolved = [byHeader, byPath, byForwardedHost, byHost].filter(
      Boolean,
    ) as TenantResolution[];

    const orgIds = new Set(resolved.map((tenant) => tenant.organizationId));
    if (orgIds.size > 1) {
      this.logger.warn({
        event: 'tenant_resolution_conflict',
        tenantSlug: input.tenantSlug ?? null,
        pathSlug: input.pathSlug ?? null,
        forwardedHost: normalizeHost(input.forwardedHost),
        host: normalizeHost(input.host),
        organizations: [...orgIds],
      });
      throw new BadRequestException('Tenant signals do not match');
    }

    const tenant = byHeader ?? byPath ?? byForwardedHost ?? byHost;
    if (tenant) {
      await this.accessPolicy.assertAvailable(tenant.organizationId);
      return this.logResolved(tenant);
    }

    this.logger.warn({
      event: 'tenant_resolution_failed',
      tenantSlug: input.tenantSlug ?? null,
      pathSlug: input.pathSlug ?? null,
      forwardedHost: normalizeHost(input.forwardedHost),
      host: normalizeHost(input.host),
    });
    throw new NotFoundException('Driving school tenant was not found');
  }

  private async resolveRequiredSlug(
    value: string,
    source: TenantResolutionSource,
    input: {
      tenantSlug?: string | null;
      pathSlug?: string | null;
      forwardedHost?: string | null;
      host?: string | null;
    },
  ): Promise<TenantResolution> {
    const resolved = await this.resolveFromSlug(value, source);
    if (!resolved) {
      this.logger.warn({
        event: 'tenant_resolution_failed',
        tenantSlug: input.tenantSlug ?? null,
        pathSlug: input.pathSlug ?? null,
        forwardedHost: normalizeHost(input.forwardedHost),
        host: normalizeHost(input.host),
      });
      throw new NotFoundException('Driving school tenant was not found');
    }
    return resolved;
  }

  private logResolved(resolution: TenantResolution): TenantResolution {
    this.logger.log({
      event: 'tenant_resolved',
      source: resolution.source,
      organizationId: resolution.organizationId,
      slug: resolution.slug,
      host: resolution.host,
    });
    return resolution;
  }

  private getCached(key: string): TenantResolution | null {
    const hit = this.cache.get(key);
    if (!hit) return null;
    if (hit.expiresAt <= Date.now()) {
      this.cache.delete(key);
      return null;
    }
    return hit.value;
  }

  private setCached(key: string, value: TenantResolution): TenantResolution {
    this.cache.set(key, { value, expiresAt: Date.now() + this.cacheTtlMs });
    return value;
  }

  private slugFromHost(host: string): string | null {
    const platformDomain = this.config.get<string>('PLATFORM_DOMAIN', 'drivva.co.ke').toLowerCase();
    const tenantSuffix = this.config
      .get<string>('TENANT_DOMAIN_SUFFIX', platformDomain)
      .toLowerCase();

    if (host === platformDomain || host === tenantSuffix) return null;

    if (host.endsWith(`.${tenantSuffix}`)) {
      const slug = host.slice(0, -1 * (`.${tenantSuffix}`.length));
      return slug && !slug.includes('.') ? slug : null;
    }

    if (host.endsWith('.localhost')) {
      const slug = host.slice(0, -'.localhost'.length);
      return slug && !slug.includes('.') ? slug : null;
    }

    return null;
  }
}
