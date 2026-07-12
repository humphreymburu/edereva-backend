import 'dotenv/config';
import { DataSource } from 'typeorm';

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/edereva',
  entities: ['src/**/*.entities.ts'],
  migrations: ['src/database/migrations/*.ts'],
});
