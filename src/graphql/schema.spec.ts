import { NestFactory } from '@nestjs/core';
import { GraphQLSchemaBuilderModule, GraphQLSchemaFactory } from '@nestjs/graphql';
import { GraphQLSchema, parse, printSchema, validate } from 'graphql';
import * as fs from 'fs';
import * as path from 'path';
import { AuthResolver } from '../auth/auth.resolver';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { StaffRole } from '../database/enums';
import { PlatformAdminResolver } from '../platform-admin/platform-admin.resolver';
import { TenantActionsResolver } from '../tenant-actions/tenant-action.resolver';
import { ALL_RESOLVERS } from './resolvers';
import { TenantResolver } from './resolvers';

// Gate: builds the GraphQL schema from the code-first decorators WITHOUT a
// database or a running server. Catches decorator drift (missing @Field
// types, name collisions, unregistered inputs) that `nest build` cannot see.

describe('GraphQL schema (code-first)', () => {
  let schema: GraphQLSchema;
  let sdl: string;

  beforeAll(async () => {
    const app = await NestFactory.create(GraphQLSchemaBuilderModule, { logger: false });
    await app.init();
    const factory = app.get(GraphQLSchemaFactory);
    schema = await factory.create([AuthResolver, PlatformAdminResolver, TenantActionsResolver, ...ALL_RESOLVERS]);
    sdl = printSchema(schema);
    await app.close();
  });

  it('exposes every query the frontend seam consumes', () => {
    const queries = Object.keys(schema.getQueryType()?.getFields() ?? {});
    expect(queries).toEqual(
      expect.arrayContaining([
        'branches',
        'courses',
        'instructors',
        'vehicles',
        'students',
        'student',
        'leads',
        'todaySchedule',
        'collections',
        'stkStatus',
        'theoryCategories',
        'sampleQuestion',
        'publicLookups',
        'application',
        'tenantProfile',
        'tenantSetupReadiness',
        'me',
        'platformActions',
        'platformAction',
        'platformActionSummary',
        'platformActionEvents',
        'platformActionAssignees',
        'platformTenantActions',
      ]),
    );
  });

  it('exposes every mutation the frontend seam consumes', () => {
    const mutations = Object.keys(schema.getMutationType()?.getFields() ?? {});
    expect(mutations).toEqual(
      expect.arrayContaining([
        'createStudent',
        'createLead',
        'updateLeadStatus',
        'createLesson',
        'initiateStk',
        'createEnquiry',
        'createApplication',
        'login',
        'logout',
        'requestPasswordReset',
        'resetPassword',
        'createPlatformAction',
        'acknowledgePlatformAction',
        'startPlatformAction',
        'assignPlatformAction',
        'snoozePlatformAction',
        'escalatePlatformAction',
        'resolvePlatformAction',
        'reopenPlatformAction',
        'cancelPlatformAction',
        'addPlatformActionNote',
        'reconcilePlatformActions',
        'reconcilePlatformTenantActions',
      ]),
    );
  });

  it('restricts tenant profile and publishing mutations to owner/admin roles', () => {
    expect(Reflect.getMetadata(ROLES_KEY, TenantResolver.prototype.updateTenantProfile)).toEqual([
      StaffRole.OWNER,
      StaffRole.ADMIN,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, TenantResolver.prototype.updateTenantPublishing)).toEqual([
      StaffRole.OWNER,
      StaffRole.ADMIN,
    ]);
  });

  it('keeps the mock.js contract: snake_case fields, money as String', () => {
    // Money must never be Float — pg numeric strings survive end-to-end.
    expect(sdl).toContain('total_fee_kes: String!');
    expect(sdl).toContain('balance_kes: String!');
    expect(sdl).toContain('amount_due_kes: String!');
    expect(sdl).toContain('today_total_kes: String!');
    expect(sdl).not.toMatch(/_kes: Float/);
  });

  it('keeps STK payment states distinguishable in the status shape', () => {
    expect(sdl).toContain('type StkStatus');
    expect(sdl).toContain('mpesa_receipt_number: String');
    expect(sdl).toContain('result_desc: String');
  });

  it('validates frontend BFF GraphQL operation strings against the backend schema', () => {
    const queriesFile = ['queries.ts', 'queries.js']
      .map((file) => path.resolve(__dirname, '../../../frontend/lib/api', file))
      .find((file) => fs.existsSync(file));
    expect(queriesFile).toBeDefined();
    if (!queriesFile) return;
    const source = fs.readFileSync(queriesFile, 'utf8');
    const constants = extractGraphqlConstants(source);
    const exportedNames = Array.from(source.matchAll(/export const (\w+)\s*=\s*gql`/g)).map(
      (match) => match[1],
    );

    expect(exportedNames.length).toBeGreaterThan(0);

    for (const name of exportedNames) {
      const operation = resolveTemplate(constants[name], constants);
      const errors = validate(schema, parse(operation));
      expect(errors.map((error) => error.message)).toEqual([]);
    }
  });
});

function extractGraphqlConstants(source: string): Record<string, string> {
  const constants: Record<string, string> = {};
  const pattern = /(?:export\s+)?const\s+(\w+)\s*=\s*(?:gql)?`([\s\S]*?)`;/g;
  for (const match of source.matchAll(pattern)) {
    constants[match[1]] = match[2];
  }
  return constants;
}

function resolveTemplate(value: string, constants: Record<string, string>): string {
  let resolved = value;
  let changed = true;
  while (changed) {
    changed = false;
    resolved = resolved.replace(/\$\{(\w+)\}/g, (_match, name: string) => {
      if (!(name in constants)) return '';
      changed = true;
      return constants[name];
    });
  }
  return resolved;
}
