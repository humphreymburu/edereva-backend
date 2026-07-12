import { MigrationInterface, QueryRunner } from 'typeorm';

// Additive, idempotent migration creating the token-hardening tables for both
// the tenant (StaffRole) and platform (PlatformRole) auth tiers:
//   - staff_token_revocation / staff_refresh_tokens (tenant tier)
//   - platform_token_revocation / platform_refresh_tokens (platform tier)
// Safe to run on a database where these tables already exist via synchronize.
export class AddAuthTokenTables1748000000000 implements MigrationInterface {
  name = 'AddAuthTokenTables1748000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS staff_token_revocation (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        jti text NOT NULL,
        expires_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uq_staff_token_revocation_jti ON staff_token_revocation (jti)`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS staff_refresh_tokens (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "staffUserId" uuid NOT NULL,
        "tokenHash" text NOT NULL,
        "familyId" text NOT NULL,
        "accessJti" text NOT NULL,
        "expiresAt" timestamptz NOT NULL,
        "revokedAt" timestamptz,
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uq_staff_refresh_tokens_token_hash ON staff_refresh_tokens ("tokenHash")`,
    );
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'fk_staff_refresh_tokens_user'
        ) THEN
          ALTER TABLE staff_refresh_tokens
            ADD CONSTRAINT fk_staff_refresh_tokens_user
            FOREIGN KEY ("staffUserId") REFERENCES staff_users (id) ON DELETE CASCADE;
        END IF;
      END $$
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS platform_token_revocation (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        jti text NOT NULL,
        expires_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uq_platform_token_revocation_jti ON platform_token_revocation (jti)`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS platform_refresh_tokens (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "platformUserId" uuid NOT NULL,
        "tokenHash" text NOT NULL,
        "familyId" text NOT NULL,
        "accessJti" text NOT NULL,
        "expiresAt" timestamptz NOT NULL,
        "revokedAt" timestamptz,
        "createdAt" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uq_platform_refresh_tokens_token_hash ON platform_refresh_tokens ("tokenHash")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS platform_refresh_tokens`);
    await queryRunner.query(`DROP TABLE IF EXISTS platform_token_revocation`);
    await queryRunner.query(`DROP TABLE IF EXISTS staff_refresh_tokens`);
    await queryRunner.query(`DROP TABLE IF EXISTS staff_token_revocation`);
  }
}
