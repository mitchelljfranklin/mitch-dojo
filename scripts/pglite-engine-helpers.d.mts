export const TARGET_POSTGRES_MAJOR: number;
export const MARKER_FILE: string;
export const FAILURE_FILE: string;

export type EngineMarker = {
  schemaVersion?: number;
  engine?: string;
  postgresMajor?: number;
  database?: string;
  sourceEngine?: string;
  sourceDatabase?: string;
  sourcePostgresMajor?: number;
  migratedAt?: string;
  updatedAt?: string;
  tables?: number;
  [key: string]: unknown;
};

export function readPgVersion(dataDir: string): string | null;
export function readMarker(dataDir: string): EngineMarker | null;
export function writeMarker(dataDir: string, marker: EngineMarker): void;

export function parseAutoMigrate(value: string | undefined): "pg18" | null;

export function planStartup(options: {
  marker: EngineMarker | null;
  pgVersion: string | null;
  autoMigrate: "pg18" | null;
}): "fresh" | "ok" | "migrate" | "refuse-legacy" | "refuse-newer";

export function gateInstructions(options: {
  dataDir: string;
  backupDir?: string;
}): string;

export function formatFailure(
  failure: {
    at?: string;
    error?: string;
    backupPath?: string | null;
  } | null,
): string;
