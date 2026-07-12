import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Lead } from '../database/entities/people.entities';
import { LeadStatus } from '../database/enums';

@Injectable()
export class LeadsRepository {
  constructor(
    @InjectRepository(Lead) private readonly leadRepo: Repository<Lead>,
  ) {}

  findMany(organizationId: string, status?: LeadStatus): Promise<Lead[]> {
    return this.leadRepo.find({
      where: { organizationId, ...(status ? { status } : {}) },
      order: { createdAt: 'DESC' },
    });
  }

  findById(organizationId: string, id: string): Promise<Lead | null> {
    return this.leadRepo.findOne({ where: { id, organizationId } });
  }

  saveNew(data: Partial<Lead>): Promise<Lead> {
    return this.leadRepo.save(this.leadRepo.create(data));
  }

  save(lead: Lead): Promise<Lead> {
    return this.leadRepo.save(lead);
  }
}
