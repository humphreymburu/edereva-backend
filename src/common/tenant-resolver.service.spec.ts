import { Logger, NotFoundException } from '@nestjs/common';
import { TenantResolverService } from './tenant-resolver.service';

describe('TenantResolverService', () => {
  const config = {
    get: jest.fn((key: string, fallback?: string) => {
      const values: Record<string, string> = {
        PLATFORM_DOMAIN: 'drivva.co.ke',
        TENANT_DOMAIN_SUFFIX: 'drivva.co.ke',
      };
      return values[key] ?? fallback;
    }),
  };
  const organizations = {
    findBrandingBySubdomain: jest.fn(),
    findBrandingByCustomDomain: jest.fn(),
  };
  const accessPolicy = { assertAvailable: jest.fn(async () => undefined) };

  let service: TenantResolverService;
  let logSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    service = new TenantResolverService(config as any, organizations as any, accessPolicy as any);
  });

  afterEach(() => {
    logSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('resolves tenant subdomains from host names', async () => {
    organizations.findBrandingByCustomDomain.mockResolvedValue(null);
    organizations.findBrandingBySubdomain.mockResolvedValue({
      organizationId: 'org-safeway',
      subdomain: 'safeway',
    });

    const result = await service.resolveFromHost('safeway.drivva.co.ke');

    expect(result).toEqual({
      source: 'subdomain',
      organizationId: 'org-safeway',
      slug: 'safeway',
      host: 'safeway.drivva.co.ke',
    });
    expect(organizations.findBrandingBySubdomain).toHaveBeenCalledWith('safeway');
  });

  it('does not resolve the platform domain as a tenant', async () => {
    organizations.findBrandingByCustomDomain.mockResolvedValue(null);

    await expect(service.resolveRequired({ host: 'drivva.co.ke' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(organizations.findBrandingBySubdomain).not.toHaveBeenCalled();
  });

  it('prefers explicit tenant slug headers over host', async () => {
    organizations.findBrandingBySubdomain.mockResolvedValue({
      organizationId: 'org-ngara',
      subdomain: 'ngara-drive',
    });

    const result = await service.resolveRequired({
      tenantSlug: 'ngara-drive',
      host: 'safeway.drivva.co.ke',
    });

    expect(result.source).toBe('header');
    expect(result.organizationId).toBe('org-ngara');
    expect(logSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'tenant_resolved',
        source: 'header',
        organizationId: 'org-ngara',
      }),
    );
  });

  it('rejects conflicting tenant headers and host context', async () => {
    organizations.findBrandingByCustomDomain.mockResolvedValue(null);
    organizations.findBrandingBySubdomain.mockImplementation(async (slug: string) => ({
      organizationId: slug === 'ngara-drive' ? 'org-ngara' : 'org-safeway',
      subdomain: slug,
    }));

    await expect(
      service.resolveRequired({
        tenantSlug: 'ngara-drive',
        host: 'safeway.drivva.co.ke',
      }),
    ).rejects.toThrow('Tenant signals do not match');

    expect(warnSpy).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'tenant_resolution_conflict' }),
    );
  });

  it('does not allow reserved slugs to resolve from headers', async () => {
    organizations.findBrandingBySubdomain.mockResolvedValue({
      organizationId: 'org-admin',
      subdomain: 'admin',
    });

    await expect(service.resolveRequired({ tenantSlug: 'admin' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(organizations.findBrandingBySubdomain).not.toHaveBeenCalled();
  });

  it('logs unresolved tenant requests with normalized host context', async () => {
    organizations.findBrandingByCustomDomain.mockResolvedValue(null);
    organizations.findBrandingBySubdomain.mockResolvedValue(null);

    await expect(
      service.resolveRequired({
        tenantSlug: 'unknown-school',
        forwardedHost: 'WWW.DRIVVA.CO.KE:3000',
        host: 'UNKNOWN.DRIVVA.CO.KE:3000',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(warnSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'tenant_resolution_failed',
        tenantSlug: 'unknown-school',
        forwardedHost: 'drivva.co.ke',
        host: 'unknown.drivva.co.ke',
      }),
    );
  });

  it('resolves custom domains before subdomains', async () => {
    organizations.findBrandingByCustomDomain.mockResolvedValue({
      organizationId: 'org-custom',
      subdomain: 'custom-school',
    });

    const result = await service.resolveFromHost('apply.school.co.ke');

    expect(result).toEqual({
      source: 'custom_domain',
      organizationId: 'org-custom',
      slug: 'custom-school',
      host: 'apply.school.co.ke',
    });
    expect(organizations.findBrandingBySubdomain).not.toHaveBeenCalled();
  });

  it('caches successful host resolutions briefly', async () => {
    organizations.findBrandingByCustomDomain.mockResolvedValue(null);
    organizations.findBrandingBySubdomain.mockResolvedValue({
      organizationId: 'org-safeway',
      subdomain: 'safeway',
    });

    await service.resolveFromHost('safeway.drivva.co.ke');
    await service.resolveFromHost('safeway.drivva.co.ke');

    expect(organizations.findBrandingByCustomDomain).toHaveBeenCalledTimes(1);
    expect(organizations.findBrandingBySubdomain).toHaveBeenCalledTimes(1);
  });

  it('does not cache tenant misses permanently', async () => {
    organizations.findBrandingBySubdomain.mockResolvedValueOnce(null).mockResolvedValueOnce({
      organizationId: 'org-later',
      subdomain: 'later-school',
    });

    await expect(service.resolveFromSlug('later-school')).resolves.toBeNull();
    await expect(service.resolveFromSlug('later-school')).resolves.toEqual(
      expect.objectContaining({ organizationId: 'org-later' }),
    );

    expect(organizations.findBrandingBySubdomain).toHaveBeenCalledTimes(2);
  });
});
