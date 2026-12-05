// Engine-isolated worker for the PGlite migration. Each invocation imports
// exactly one engine so the legacy (0.4, PostgreSQL 17) and target (0.5,
// PostgreSQL 18) builds never share a process — loading both in one process
// produced inconsistent reads during development.
//
// Commands (all print a single JSON object on stdout):
//   probe   <legacy|target> <dataDir> [database]
//   dump    <dataDir> <database> <outFile>
//   restore <dataDir> <dumpFile>
//   counts  <legacy|target> <dataDir> <database>
//
// `legacy` is pglite-legacy (0.4.6): it reads both the PostgreSQL 17 data
// directory formats — 0.3 keeps the app database in `template1`, 0.4 in
// `postgres`. `target` is @electric-sql/pglite (0.5.x, PostgreSQL 18).

import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ENGINE_PACKAGES = {
  legacy: "pglite-legacy",
  target: "@electric-sql/pglite",
};

const command = process.argv[2];

function fail(message, error) {
  console.log(
    JSON.stringify({
      ok: false,
      error: message,
      detail: error instanceof Error ? error.message : String(error ?? ""),
    }),
  );
  process.exit(1);
}

async function openEngine(kind, dataDir, database) {
  const packageName = ENGINE_PACKAGES[kind];
  if (!packageName) fail(`Unknown engine "${kind}"`);

  // The staging copy can carry a stale lock from the previous container.
  // Removing it here is safe: the migration owns this copied directory.
  const pidPath = join(dataDir, "postmaster.pid");
  if (existsSync(pidPath)) rmSync(pidPath, { force: true });

  const { PGlite } = await import(packageName);
  return new PGlite(dataDir, database ? { database } : undefined);
}

function quoteIdent(name) {
  return `"${name.replaceAll('"', '""')}"`;
}

async function inspect(client) {
  const version = await client.query(
    "select current_setting('server_version_num')::int as num",
  );
  const current = await client.query("select current_database() as d");
  const ledgerTable = await client.query(
    "select to_regclass('public._mitch_dojo_migrations') as table_name",
  );
  let ledger = 0;
  if (ledgerTable.rows[0].table_name) {
    const counted = await client.query(
      "select count(*)::int as n from public._mitch_dojo_migrations",
    );
    ledger = counted.rows[0].n;
  }
  const tables = await client.query(
    "select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' order by c.relname",
  );

  const rows = [];
  for (const table of tables.rows) {
    const name = table.name;
    const counted = await client.query(
      `select count(*)::int as n from public.${quoteIdent(name)}`,
    );
    rows.push({ name, rows: counted.rows[0].n });
  }

  const sequences = await client.query(
    "select sequencename as name, last_value::text as last_value from pg_sequences where schemaname = 'public' order by sequencename",
  );

  return {
    ok: true,
    versionNumber: version.rows[0].num,
    pgMajor: Math.floor(version.rows[0].num / 10000),
    database: current.rows[0].d,
    ledger,
    tables: rows,
    sequences: sequences.rows.map((row) => ({
      name: row.name,
      lastValue: row.last_value,
    })),
  };
}

async function main() {
  if (command === "probe") {
    const [, , , kind, dataDir, database] = process.argv;
    const candidates = database
      ? [database]
      : kind === "legacy"
        ? ["template1", "postgres"]
        : ["postgres"];

    let fallback = null;
    for (const candidate of candidates) {
      const client = await openEngine(kind, dataDir, candidate);
      try {
        const info = await inspect(client);
        if (!fallback) fallback = info;
        if (info.ledger > 0 && info.tables.length > 0) {
          console.log(JSON.stringify(info));
          return;
        }
      } finally {
        await client.close();
      }
    }
    console.log(JSON.stringify(fallback ?? { ok: false, error: "unreadable" }));
    return;
  }

  if (command === "dump") {
    const [, , , dataDir, database, outFile] = process.argv;
    const client = await openEngine("legacy", dataDir, database);
    try {
      const { pgDump } = await import("pglite-legacy-tools");
      const dump = await pgDump({ pg: client, database });
      const sql = await dump.text();
      writeFileSync(outFile, sql, "utf8");
      console.log(JSON.stringify({ ok: true, bytes: sql.length }));
    } finally {
      await client.close();
    }
    return;
  }

  if (command === "restore") {
    const [, , , dataDir, dumpFile] = process.argv;
    const sql = readFileSync(dumpFile, "utf8");
    const client = await openEngine("target", dataDir);
    try {
      await client.exec(sql);
      console.log(JSON.stringify({ ok: true }));
    } finally {
      await client.close();
    }
    return;
  }

  if (command === "counts") {
    const [, , , kind, dataDir, database] = process.argv;
    const client = await openEngine(kind, dataDir, database);
    try {
      console.log(JSON.stringify(await inspect(client)));
    } finally {
      await client.close();
    }
    return;
  }

  fail(`Unknown command "${command}"`);
}

main().catch((error) => {
  fail("PGlite migration worker failed", error);
});
