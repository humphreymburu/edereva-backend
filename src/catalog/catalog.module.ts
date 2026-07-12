import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CommonModule } from '../common/common.module';
import {
  CorporateCompany,
  Course,
  DrivingCategory,
  DrivingStage,
  ProductCategory,
  StudyMode,
} from '../database/entities/catalog.entities';
import { Branch } from '../database/entities/identity.entities';
import { Instructor, InstructorCommissionApproval, Vehicle } from '../database/entities/people.entities';
import { CatalogController } from './catalog.controller';
import { CatalogRepository } from './catalog.repository';
import { CatalogService } from './catalog.service';

@Module({
  imports: [
    CommonModule,
    TypeOrmModule.forFeature([
      Branch,
      Course,
      ProductCategory,
      DrivingCategory,
      DrivingStage,
      StudyMode,
      CorporateCompany,
      Instructor,
      InstructorCommissionApproval,
      Vehicle,
    ]),
  ],
  controllers: [CatalogController],
  providers: [CatalogRepository, CatalogService],
  exports: [CatalogRepository, CatalogService],
})
export class CatalogModule {}
