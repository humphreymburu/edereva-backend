import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogModule } from '../catalog/catalog.module';
import { CommonModule } from '../common/common.module';
import {
  CorporateApplicationDriver,
  CorporateDriverUpload,
  PublicApplication,
  PublicApplicationContact,
  PublicEnquiry,
} from '../database/entities/public-intake.entities';
import { NotificationsModule } from '../notifications/notifications.module';
import { CorporateIntakeService } from './corporate-intake.service';
import { PublicIntakeController } from './public-intake.controller';
import {
  CorporateDriversRepository,
  PublicApplicationsRepository,
  PublicEnquiriesRepository,
} from './public-intake.repositories';
import { PublicIntakeService } from './public-intake.service';

@Module({
  imports: [
    CommonModule,
    CatalogModule,
    NotificationsModule,
    TypeOrmModule.forFeature([
      PublicEnquiry,
      PublicApplication,
      PublicApplicationContact,
      CorporateDriverUpload,
      CorporateApplicationDriver,
    ]),
  ],
  controllers: [PublicIntakeController],
  providers: [
    PublicEnquiriesRepository,
    PublicApplicationsRepository,
    CorporateDriversRepository,
    PublicIntakeService,
    CorporateIntakeService,
  ],
  exports: [PublicIntakeService, PublicApplicationsRepository],
})
export class PublicIntakeModule {}
