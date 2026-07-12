import { Injectable, NotFoundException } from '@nestjs/common';
import { OrgContextService } from '../common/org-context.service';
import { normalizeKenyanPhone } from '../common/phone.util';
import { LeadChannel, LeadStatus } from '../database/enums';
import { LeadsRepository } from './leads.repository';

export interface CreateLeadInput {
  full_name?: string;
  phone: string;
  channel?: LeadChannel;
  source_detail?: string;
  branch_id?: string;
  consent_marketing?: boolean;
}

@Injectable()
export class LeadsService {
  constructor(
    private readonly orgContext: OrgContextService,
    private readonly leadsRepo: LeadsRepository,
  ) {}

  async list(status?: LeadStatus) {
    const organizationId = this.orgContext.requireOrgId();
    const leads = await this.leadsRepo.findMany(organizationId, status);
    const now = Date.now();
    return leads.map((l) => ({
      id: l.id,
      full_name: l.fullName ?? 'Unknown',
      phone: l.phone,
      channel: l.channel,
      source_detail: l.sourceDetail,
      status: l.status,
      age_hours: Math.floor((now - l.createdAt.getTime()) / 3_600_000),
      consent_marketing: l.consentMarketing,
      last_contacted_at: l.lastContactedAt,
    }));
  }

  async create(input: CreateLeadInput) {
    const organizationId = this.orgContext.requireOrgId();
    const lead = await this.leadsRepo.saveNew({
      organizationId,
      branchId: input.branch_id ?? null,
      fullName: input.full_name ?? null,
      phone: normalizeKenyanPhone(input.phone),
      channel: input.channel ?? LeadChannel.WHATSAPP,
      sourceDetail: input.source_detail ?? null,
      consentMarketing: input.consent_marketing ?? false,
    });
    return { id: lead.id, status: lead.status };
  }

  async updateStatus(id: string, status: LeadStatus) {
    const organizationId = this.orgContext.requireOrgId();
    const lead = await this.leadsRepo.findById(organizationId, id);
    if (!lead) throw new NotFoundException(`Lead ${id} not found`);
    lead.status = status;
    if (status === LeadStatus.CONTACTED) lead.lastContactedAt = new Date();
    await this.leadsRepo.save(lead);
    return { id: lead.id, status: lead.status };
  }
}
