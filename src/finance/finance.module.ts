import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CommonModule } from '../common/common.module';
import {
  Expense,
  DebtorReminder,
  ExpenseCategory,
  MpesaTransaction,
  MpesaProviderConfig,
  Payment,
} from '../database/entities/finance.entities';
import { Branch } from '../database/entities/identity.entities';
import { Enrollment } from '../database/entities/people.entities';
import { PublicIntakeModule } from '../public-intake/public-intake.module';
import { TenantModule } from '../tenant/tenant.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CollectionsService } from './collections.service';
import {
  FinanceAggregatesRepository,
  MpesaTransactionsRepository,
  PaymentsRepository,
} from './finance.repositories';
import { MPESA_GATEWAY, TenantMpesaGateway } from './mpesa.gateway';
import { MpesaConfigService } from './mpesa-config.service';
import { MpesaService } from './mpesa.service';
import { PaymentsController } from './payments.controller';
import { PaymentsProcessingService } from './payments-processing.service';

@Module({
  imports: [
    CommonModule,
    // PublicApplicationsRepository comes from PublicIntakeModule so the write
    // path to public_applications stays single.
    PublicIntakeModule,
    TenantModule,
    NotificationsModule,
    // ExpenseCategory is registered for autoLoadEntities: Expense#category
    // references it, and TypeORM needs the metadata even without a repo here.
    TypeOrmModule.forFeature([MpesaTransaction, MpesaProviderConfig, DebtorReminder, Payment, Expense, ExpenseCategory, Branch, Enrollment]),
  ],
  controllers: [PaymentsController],
  providers: [
    MpesaTransactionsRepository,
    PaymentsRepository,
    FinanceAggregatesRepository,
    PaymentsProcessingService,
    MpesaService,
    MpesaConfigService,
    TenantMpesaGateway,
    CollectionsService,
    // Swap for a real DarajaGateway when MPESA_ENV != sandbox-stub. Tests and
    // local dev never talk to real M-Pesa.
    { provide: MPESA_GATEWAY, useExisting: TenantMpesaGateway },
  ],
  exports: [MpesaService, MpesaConfigService, CollectionsService],
})
export class FinanceModule {}
