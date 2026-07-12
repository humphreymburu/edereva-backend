import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CommonModule } from '../common/common.module';
import {
  TheoryCategory,
  TheoryQuestion,
  TheoryQuestionOption,
} from '../database/entities/theory.entities';
import { TheoryController } from './theory.controller';
import { TheoryRepository } from './theory.repository';
import { TheoryService } from './theory.service';

@Module({
  imports: [CommonModule, TypeOrmModule.forFeature([TheoryCategory, TheoryQuestion, TheoryQuestionOption])],
  controllers: [TheoryController],
  providers: [TheoryRepository, TheoryService],
  exports: [TheoryService],
})
export class TheoryModule {}
