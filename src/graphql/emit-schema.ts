import { NestFactory } from '@nestjs/core';
import { GraphQLSchemaBuilderModule, GraphQLSchemaFactory } from '@nestjs/graphql';
import { printSchema } from 'graphql';
import * as fs from 'fs';
import * as path from 'path';
import { AuthResolver } from '../auth/auth.resolver';
import { PlatformAdminResolver } from '../platform-admin/platform-admin.resolver';
import { TenantActionsResolver } from '../tenant-actions/tenant-action.resolver';
import { ALL_RESOLVERS } from './resolvers';

async function main() {
  const app = await NestFactory.create(GraphQLSchemaBuilderModule, { logger: false });
  await app.init();
  const factory = app.get(GraphQLSchemaFactory);
  const schema = await factory.create([AuthResolver, PlatformAdminResolver, TenantActionsResolver, ...ALL_RESOLVERS]);
  const sdl = `${printSchema(schema)}\n`;
  const output = path.resolve(__dirname, '../../../frontend/schema.graphql');
  const backendOutput = path.resolve(__dirname, '../schema.gql');
  fs.writeFileSync(output, sdl);
  fs.writeFileSync(backendOutput, sdl);
  await app.close();
  console.log(`Wrote ${output}`);
  console.log(`Wrote ${backendOutput}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
