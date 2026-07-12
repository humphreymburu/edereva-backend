import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TheoryCategory, TheoryQuestion } from '../database/entities/theory.entities';

@Injectable()
export class TheoryRepository {
  constructor(
    @InjectRepository(TheoryCategory)
    private readonly categoryRepo: Repository<TheoryCategory>,
    @InjectRepository(TheoryQuestion)
    private readonly questionRepo: Repository<TheoryQuestion>,
  ) {}

  categoriesWithQuestionCounts(organizationId: string): Promise<Array<{ id: string; name: string; total: number }>> {
    return this.categoryRepo
      .createQueryBuilder('c')
      .leftJoin('c.questions', 'q', 'q.isActive = true')
      .where('(c.organizationId IS NULL OR c.organizationId = :organizationId)', { organizationId })
      .select('c.id', 'id')
      .addSelect('c.name', 'name')
      .addSelect('COUNT(q.id)::int', 'total')
      .groupBy('c.id')
      .addGroupBy('c.name')
      .addGroupBy('c.sortOrder')
      .orderBy('c.sortOrder', 'ASC')
      .getRawMany();
  }

  randomActiveQuestion(organizationId: string, categoryId?: string): Promise<TheoryQuestion | null> {
    const qb = this.questionRepo
      .createQueryBuilder('q')
      .leftJoinAndSelect('q.options', 'o')
      .leftJoinAndSelect('q.category', 'c')
      .where('q.isActive = true')
      .andWhere('(c.organizationId IS NULL OR c.organizationId = :organizationId)', { organizationId })
      .orderBy('RANDOM()');
    if (categoryId) qb.andWhere('q.categoryId = :categoryId', { categoryId });
    return qb.getOne();
  }
}
