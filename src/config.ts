import type { MigrationConfig } from "drizzle-orm/migrator";

process.loadEnvFile();

function envOrThrow(key: string): string {
  const val = process.env[key];
  if (!val) {
    throw new Error(`Missing environment variable: ${key}`);
  }
  return val;
}

const migrationConfig: MigrationConfig = {
  migrationsFolder: "./src/db/migrations",
};

type DBConfig = {
  url: string;
  migrationConfig: MigrationConfig;
};

type BaseAPIConfig = {
  port: string;
  platform: string;
  db: DBConfig;
  jwtSecret: string;   
};

export type MemoryAPIConfig = {
  fileserverHits: number;
};

export const baseConfig: BaseAPIConfig = {
  port: envOrThrow("PORT"),
  platform: envOrThrow("PLATFORM"),
  db: {
    url: envOrThrow("DB_URL"),
    migrationConfig,
  },
  jwtSecret: envOrThrow("JWT_SECRET"),
};

export const memoryConfig: MemoryAPIConfig = {
  fileserverHits: 0,
};

export const apiConfig = {
  POLKA_KEY: process.env.POLKA_KEY || "",
};