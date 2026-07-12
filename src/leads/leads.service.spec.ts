import { OrgContextService } from '../common/org-context.service';
import { LeadStatus } from '../database/enums';
import { LeadsRepository } from './leads.repository';
import { LeadsService } from './leads.service';

describe('LeadsService tenant isolation', () => {
  function createHarness(initialOrgId = 'org-safeway') {
    let organizationId = initialOrgId;

    const byOrg: Record<string, any> = {
      'org-safeway': {
        leads: [
          {
            id: 'safe-lead-1',
            organizationId: 'org-safeway',
            fullName: 'Faith Wanjiku',
            phone: '0712345678',
            channel: 'WALK_IN',
            status: LeadStatus.NEW,
            consentMarketing: true,
            sourceDetail: 'Shop visit',
            createdAt: new Date('2026-07-10T08:00:00.000Z'),
            lastContactedAt: null,
          },
        ],
      },
      'org-ngara': {
        leads: [
          {
            id: 'ngara-lead-1',
            organizationId: 'org-ngara',
            fullName: 'Kevin Otieno',
            phone: '0723456789',
            channel: 'FACEBOOK',
            status: LeadStatus.CONTACTED,
            consentMarketing: true,
            sourceDetail: 'Facebook ad',
            createdAt: new Date('2026-07-10T06:00:00.000Z'),
            lastContactedAt: new Date('2026-07-10T07:00:00.000Z'),
          },
        ],
      },
    };

    let nextId = 1;

    const leadRepo = {
      find: jest.fn(async (opts: any) => {
        const org = byOrg[opts.where.organizationId];
        if (!org) return [];
        let results = org.leads;
        if (opts.where.status) results = results.filter((l: any) => l.status === opts.where.status);
        return results;
      }),
      findOne: jest.fn(async (opts: any) => {
        const org = byOrg[opts.where.organizationId];
        if (!org) return null;
        return org.leads.find((l: any) => l.id === opts.where.id) ?? null;
      }),
      save: jest.fn(async (data: any) => {
        if (!data.id) data = { ...data, id: `lead-${nextId++}` };
        return data;
      }),
      create: jest.fn((data: any) => data),
    };

    const leadsRepo = new LeadsRepository(leadRepo as any);
    const service = new LeadsService(
      { requireOrgId: () => organizationId } as any,
      leadsRepo,
    );

    return {
      service,
      leadRepo,
      leadsRepo,
      setOrg: (next: string) => { organizationId = next; },
    };
  }

  it('lists only the current organization leads', async () => {
    const harness = createHarness('org-safeway');
    const safeway = await harness.service.list();
    expect(safeway).toHaveLength(1);
    expect(safeway[0].id).toBe('safe-lead-1');

    harness.setOrg('org-ngara');
    const ngara = await harness.service.list();
    expect(ngara).toHaveLength(1);
    expect(ngara[0].id).toBe('ngara-lead-1');
  });

  it('does not find a lead from another organization', async () => {
    const harness = createHarness('org-safeway');
    await expect(harness.service.updateStatus('ngara-lead-1', LeadStatus.CONTACTED)).rejects.toThrow(/not found/i);
  });

  it('updates a lead within the correct organization', async () => {
    const harness = createHarness('org-safeway');
    const result = await harness.service.updateStatus('safe-lead-1', LeadStatus.CONTACTED);
    expect(result.status).toBe(LeadStatus.CONTACTED);
  });

  it('only updates last-contacted time for a contacted transition', async () => {
    const harness = createHarness('org-safeway');
    await harness.service.updateStatus('safe-lead-1', LeadStatus.NURTURING);
    const nurturingSave = harness.leadRepo.save.mock.calls[0][0];
    expect(nurturingSave.lastContactedAt).toBeNull();

    await harness.service.updateStatus('safe-lead-1', LeadStatus.CONTACTED);
    const contactedSave = harness.leadRepo.save.mock.calls[1][0];
    expect(contactedSave.lastContactedAt).toBeInstanceOf(Date);
  });

  it('creates a lead in the current organization', async () => {
    const harness = createHarness('org-safeway');
    const result = await harness.service.create({
      full_name: 'New Lead',
      phone: '0711111111',
      channel: 'ORGANIC' as any,
    });
    expect(result.id).toBeTruthy();
    expect(harness.leadRepo.save).toHaveBeenCalled();
    const savedData = harness.leadRepo.save.mock.calls[0][0];
    expect(savedData.organizationId).toBe('org-safeway');
  });
});
