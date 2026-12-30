export const TARGET_POSTGRES_MAJOR: number;
export const MARKER_FILE: string;
export const MARKER_SCHEMA_VERSION: number;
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

export type MarkerState =
  | { status: "absent" }
  | { status: "present"; marker: unknown }
  | { status: "unreadable" };

export function readPgVersion(dataDir: string): string | null;
export function readMarkerState(dataDir: string): MarkerState;
export function readMarker(dataDir: string): unknown;
export function writeMarker(dataDir: string, marker: EngineMarker): void;
export function readInstalledEngineVersion(rootDir?: string): string;

export function parseAutoMigrate(value: string | undefined): "pg18" | null;

export function markerMismatchReason(
  marker: unknown,
  installedEngine: string,
): string | null;

export function planStartup(options: {
  marker?: unknown;
  markerUnreadable?: boolean;
  pgVersion: string | null;
  autoMigrate: "pg18" | null;
  installedEngine: string;
}):
  | "fresh"
  | "ok"
  | "migrate"
  | "refuse-legacy"
  | "refuse-newer"
  | "refuse-marker";

export function formatMarkerRefusal(options: {
  dataDir: string;
  marker?: unknown;
  markerUnreadable?: boolean;
  installedEngine: string;
}): string;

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
