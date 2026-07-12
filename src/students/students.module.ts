import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogModule } from '../catalog/catalog.module';
import { CommonModule } from '../common/common.module';
import {
  Enrollment,
  EnrollmentPayer,
  Installment,
  Payer,
  Student,
} from '../database/entities/people.entities';
import { LogbookEntry } from '../database/entities/scheduling.entities';
import { ExamAttempt } from '../database/entities/theory.entities';
import { StudentsController } from './students.controller';
import { StudentsRepository } from './students.repository';
import { StudentsService } from './students.service';
import { StudentOcrService } from './student-ocr.service';

@Module({
  imports: [
    CommonModule,
    CatalogModule,
    TypeOrmModule.forFeature([
      Student,
      Enrollment,
      EnrollmentPayer,
      Payer,
      Installment,
      LogbookEntry,
      ExamAttempt,
    ]),
  ],
  controllers: [StudentsController],
  providers: [StudentsRepository, StudentsService, StudentOcrService],
  exports: [StudentsService, StudentOcrService],
})
export class StudentsModule {}
