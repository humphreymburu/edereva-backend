import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { CommonModule } from './common/common.module';
import { FinanceModule } from './finance/finance.module';
import { GraphqlApiModule } from './graphql/graphql-api.module';
import { HealthController } from './health.controller';
import { LeadsModule } from './leads/leads.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PortalModule } from './portal/portal.module';
import { PayerModule } from './payer/payer.module';
import { PublicIntakeModule } from './public-intake/public-intake.module';
import { ScheduleModule } from './schedule/schedule.module';
import { StudentsModule } from './students/students.module';
import { TenantModule } from './tenant/tenant.module';
import { PlatformAdminModule } from './platform-admin/platform-admin.module';
import { TenantActionModule } from './tenant-actions/tenant-action.module';
import { TheoryModule } from './theory/theory.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const migrationsRun = config.get('DB_MIGRATIONS_RUN', 'false') === 'true';
        return {
          type: 'postgres' as const,
          url: config.get<string>(
            'DATABASE_URL',
            'postgres://postgres:postgres@localhost:5432/edereva',
          ),
          autoLoadEntities: true,
          // Code-first: entities generate the schema in development. Production
          // must use migrations instead (DB_SYNCHRONIZE=false).
          synchronize: config.get('DB_SYNCHRONIZE', 'false') === 'true',
          // Avoid importing TS migration files during normal dev startup; TypeORM
          // imports migrations eagerly whenever the list is present.
          migrations: migrationsRun ? ['src/database/migrations/*.ts'] : [],
          migrationsRun,
        };
      },
    }),
    // Code-first GraphQL at /graphql — browser traffic reaches this through
    // the Next.js BFF proxy.
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: 'src/schema.gql',
      sortSchema: true,
      context: ({ req }: { req: unknown }) => ({ req }),
      formatError: (error) => {
        const status = (error.extensions?.originalError as { statusCode?: number } | undefined)?.statusCode;
        const code =
          error.extensions?.code === 'INTERNAL_SERVER_ERROR' && status
            ? {
                400: 'VALIDATION_FAILED',
                401: 'UNAUTHENTICATED',
                403: 'FORBIDDEN',
                404: 'NOT_FOUND',
                409: 'CONFLICT',
                429: 'TOO_MANY_REQUESTS',
              }[status] ?? error.extensions.code
            : error.extensions?.code;
        return {
          message: error.message,
          locations: error.locations,
          path: error.path,
          extensions: {
            ...error.extensions,
            code,
            stacktrace: process.env.NODE_ENV === 'production' ? undefined : error.extensions?.stacktrace,
          },
        };
      },
    }),
    AuthModule,
    CommonModule,
    CatalogModule,
    StudentsModule,
    LeadsModule,
    ScheduleModule,
    FinanceModule,
    TheoryModule,
    NotificationsModule,
    PublicIntakeModule,
    PortalModule,
    PayerModule,
    TenantModule,
    GraphqlApiModule,
    PlatformAdminModule,
    TenantActionModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
