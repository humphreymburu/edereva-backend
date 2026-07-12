import { Injectable, NotFoundException } from '@nestjs/common';
import { OrgContextService } from '../common/org-context.service';
import { TheoryRepository } from './theory.repository';

@Injectable()
export class TheoryService {
  constructor(
    private readonly theoryRepo: TheoryRepository,
    private readonly orgContext: OrgContextService,
  ) {}

  // Category list with total question counts. Per-student "done" progress
  // needs exam_answers history — not covered yet; the frontend supplies 0.
  async categories() {
    const organizationId = this.orgContext.requireOrgId();
    return this.theoryRepo.categoriesWithQuestionCounts(organizationId);
  }

  // One random active question for the practice screen. is_correct ships to
  // the client on purpose: this is practice UX, not a proctored exam.
  async sampleQuestion(categoryId?: string) {
    const organizationId = this.orgContext.requireOrgId();
    const question = await this.theoryRepo.randomActiveQuestion(organizationId, categoryId);
    if (!question) throw new NotFoundException('No theory questions available');
    return {
      id: question.id,
      category: question.category?.name ?? null,
      question_text: question.questionText,
      explanation: question.explanation,
      options: [...(question.options ?? [])]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((o) => ({ id: o.id, text: o.optionText, is_correct: o.isCorrect })),
    };
  }
}
