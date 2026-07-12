import { Controller, Get, Query } from '@nestjs/common';
import { TheoryService } from './theory.service';

@Controller('theory')
export class TheoryController {
  constructor(private readonly theory: TheoryService) {}

  @Get('categories')
  categories() {
    return this.theory.categories();
  }

  @Get('questions/sample')
  sample(@Query('category_id') categoryId?: string) {
    return this.theory.sampleQuestion(categoryId);
  }
}
