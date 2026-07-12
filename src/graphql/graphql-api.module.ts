import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/catalog.module';
import { CommonModule } from '../common/common.module';
import { FinanceModule } from '../finance/finance.module';
import { LeadsModule } from '../leads/leads.module';
import { PublicIntakeModule } from '../public-intake/public-intake.module';
import { ScheduleModule } from '../schedule/schedule.module';
import { StudentsModule } from '../students/students.module';
import { TenantModule } from '../tenant/tenant.module';
import { TheoryModule } from '../theory/theory.module';
import { ALL_RESOLVERS } from './resolvers';

// GraphQL edge over the existing feature services. The REST controllers stay
// (the Daraja callback in particular MUST remain REST — Safaricom posts a
// webhook, not a GraphQL operation).
@Module({
  imports: [
    CommonModule,
    CatalogModule,
    StudentsModule,
    LeadsModule,
    ScheduleModule,
    FinanceModule,
    TheoryModule,
    PublicIntakeModule,
    TenantModule,
    AuthModule,
  ],
  providers: [...ALL_RESOLVERS],
})
export class GraphqlApiModule {}
