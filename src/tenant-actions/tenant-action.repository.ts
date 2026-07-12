import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, SelectQueryBuilder } from 'typeorm';
import { TenantActionItem } from '../database/entities/tenant-action.entities';
import { TenantActionStatus } from '../database/enums';
import { PlatformActionFilterInput } from './tenant-action.inputs';

@Injectable()
export class TenantActionRepository {
  private readonly logger = new Logger(TenantActionRepository.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  get repo() {
    return this.dataSource.getRepository(TenantActionItem);
  }

  buildFilterQuery(filters?: PlatformActionFilterInput, currentUserId?: string): SelectQueryBuilder<TenantActionItem> {
    const qb = this.repo.createQueryBuilder('action')
      .leftJoinAndSelect('action.organization', 'org')
      .leftJoinAndSelect('action.assignedPlatformUser', 'assignedUser');

    if (!filters) return qb;

    if (filters.search) {
      qb.andWhere(
        '(action.title ILIKE :search OR action.description ILIKE :search OR org.name ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    if (filters.organization_id) {
      qb.andWhere('action.organizationId = :orgId', { orgId: filters.organization_id });
    }

    if (filters.statuses?.length) {
      qb.andWhere('action.status IN (:...statuses)', { statuses: filters.statuses });
    }

    if (filters.severities?.length) {
      qb.andWhere('action.severity IN (:...severities)', { severities: filters.severities });
    }

    if (filters.categories?.length) {
      qb.andWhere('action.category IN (:...categories)', { categories: filters.categories });
    }

    if (filters.affected_capabilities?.length) {
      qb.andWhere('action.affectedCapabilities @> CAST(:capabilities AS jsonb)', {
        capabilities: JSON.stringify(filters.affected_capabilities),
      });
    }

    if (filters.assigned_platform_user_id) {
      qb.andWhere('action.assignedPlatformUserId = :assigneeId', {
        assigneeId: filters.assigned_platform_user_id,
      });
    }

    if (filters.assignment === 'unassigned') {
      qb.andWhere('action.assignedPlatformUserId IS NULL');
    } else if (filters.assignment === 'me') {
      if (!currentUserId) throw new Error('Current platform user is required for assignment=me');
      qb.andWhere('action.assignedPlatformUserId = :currentUserId');
      qb.setParameter('currentUserId', currentUserId);
    }

    if (filters.overdue_only) {
      qb.andWhere('action.dueAt IS NOT NULL AND action.dueAt < NOW()')
        .andWhere('action.status NOT IN (:...closedStatuses)', {
          closedStatuses: [TenantActionStatus.RESOLVED, TenantActionStatus.CANCELLED],
        });
    }

    if (filters.due_before) {
      qb.andWhere('action.dueAt <= :dueBefore', { dueBefore: filters.due_before });
    }

    if (filters.created_after) {
      qb.andWhere('action.createdAt >= :createdAfter', { createdAfter: filters.created_after });
    }

    if (filters.updated_after) {
      qb.andWhere('action.updatedAt >= :updatedAfter', { updatedAfter: filters.updated_after });
    }

    if (filters.source_types?.length) {
      qb.andWhere('action.sourceType IN (:...sourceTypes)', { sourceTypes: filters.source_types });
    }

    return qb;
  }

  async findByDeduplicationKey(key: string): Promise<TenantActionItem | null> {
    if (!key) return null;
    return this.repo.createQueryBuilder('action')
      .where('action.deduplicationKey = :key', { key })
      .andWhere('action.status NOT IN (:...closed)', {
        closed: [TenantActionStatus.RESOLVED, TenantActionStatus.CANCELLED],
      })
      .getOne();
  }

  async findOverdue(): Promise<TenantActionItem[]> {
    return this.repo.createQueryBuilder('action')
      .where('action.dueAt IS NOT NULL AND action.dueAt < NOW()')
      .andWhere('action.status NOT IN (:...closed)', {
        closed: [TenantActionStatus.RESOLVED, TenantActionStatus.CANCELLED],
      })
      .getMany();
  }

  async findDueToday(): Promise<TenantActionItem[]> {
    return this.repo.createQueryBuilder('action')
      .where('action.dueAt >= CURRENT_DATE AND action.dueAt < CURRENT_DATE + INTERVAL \'1 day\'')
      .andWhere('action.status NOT IN (:...closed)', {
        closed: [TenantActionStatus.RESOLVED, TenantActionStatus.CANCELLED],
      })
      .getMany();
  }
}
