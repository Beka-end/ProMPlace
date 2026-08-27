#!/usr/bin/env node
/**
 * Generates src/lib/database.types.ts by introspecting a live PostgreSQL
 * database, so the TypeScript types can never drift from the SQL migrations.
 *
 *   npm run db:types            # uses the local verification database
 *   DATABASE_URL=... node scripts/gen-types.mjs
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const URL_ = process.env.DATABASE_URL ?? "postgres://postgres@127.0.0.1:55432/devmarket_test";
const OUT = join(ROOT, "src/lib/database.types.ts");

const SCALARS = {
  uuid: "string", text: "string", varchar: "string", bpchar: "string", name: "string",
  date: "string", timestamptz: "string", timestamp: "string", time: "string", timetz: "string",
  int2: "number", int4: "number", int8: "number", float4: "number", float8: "number", numeric: "number",
  bool: "boolean", json: "Json", jsonb: "Json", void: "void", record: "Json",
};

function tsType(udtName, enums) {
  if (udtName.startsWith("_")) {
    const inner = tsType(udtName.slice(1), enums);
    return `${inner}[]`;
  }
  if (enums.has(udtName)) return `Database["public"]["Enums"]["${udtName}"]`;
  return SCALARS[udtName] ?? "unknown";
}

const db = new pg.Client({ connectionString: URL_ });
await db.connect();

const enumRows = (
  await db.query(`
    select t.typname::text as typname, array_agg(e.enumlabel::text order by e.enumsortorder)::text[] as labels
      from pg_type t
      join pg_enum e on e.enumtypid = t.oid
      join pg_namespace n on n.oid = t.typnamespace
     where n.nspname = 'public'
     group by t.typname order by t.typname`)
).rows;
const enums = new Set(enumRows.map((r) => r.typname));

const columns = (
  await db.query(`
    select c.relname::text as table_name,
           a.attname::text as column_name,
           t.typname::text as udt_name,
           not a.attnotnull as is_nullable,
           (a.atthasdef and not a.attgenerated <> '') as has_default,
           a.attgenerated <> '' as is_generated
      from pg_attribute a
      join pg_class c on c.oid = a.attrelid
      join pg_namespace n on n.oid = c.relnamespace
      join pg_type t on t.oid = a.atttypid
     where n.nspname = 'public' and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
     order by c.relname, a.attnum`)
).rows;

const relationships = (
  await db.query(`
    select con.conname::text as fk_name,
           child.relname::text as table_name,
           parent.relname::text as referenced_relation,
           (select array_agg(a.attname::text order by k.ord)
              from unnest(con.conkey) with ordinality as k(attnum, ord)
              join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum) as columns,
           (select array_agg(a.attname::text order by k.ord)
              from unnest(con.confkey) with ordinality as k(attnum, ord)
              join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.attnum) as referenced_columns,
           exists (
             select 1 from pg_index i
              where i.indrelid = con.conrelid and i.indisunique
                and i.indnatts = array_length(con.conkey, 1)
                and i.indkey::int2[] @> con.conkey and con.conkey @> i.indkey::int2[]
           ) as is_one_to_one
      from pg_constraint con
      join pg_class child on child.oid = con.conrelid
      join pg_class parent on parent.oid = con.confrelid
      join pg_namespace n on n.oid = child.relnamespace
     where con.contype = 'f' and n.nspname = 'public'
     order by child.relname, con.conname`)
).rows;

const functions = (
  await db.query(`
    select p.proname::text as proname,
           coalesce(array_agg(pt.typname::text order by at.ord) filter (where pt.typname is not null), '{}')::text[] as arg_types,
           coalesce(array_agg(coalesce(p.proargnames[at.ord], 'arg' || at.ord) order by at.ord) filter (where pt.typname is not null), '{}')::text[] as arg_names,
           rt.typname::text as return_type,
           p.proretset as returns_set
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      join pg_type rt on rt.oid = p.prorettype
      left join lateral unnest(p.proargtypes) with ordinality as at(oid, ord) on true
      left join pg_type pt on pt.oid = at.oid
     where n.nspname = 'public' and p.prokind = 'f'
       -- skip functions that belong to an extension (pgcrypto, pg_trgm, ...)
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
       and p.proname not in ('set_updated_at','handle_new_user','sync_proposals_count',
                             'guard_profile_columns','enforce_message_policy','notify_user','seed_user',
                             'test_signup','is_privileged_session','setting_int')
     group by p.proname, rt.typname, p.proretset
     order by p.proname`)
).rows;

const byTable = new Map();
for (const col of columns) {
  if (!byTable.has(col.table_name)) byTable.set(col.table_name, []);
  byTable.get(col.table_name).push(col);
}

const lines = [];
lines.push("// AUTO-GENERATED by scripts/gen-types.mjs — do not edit by hand.");
lines.push("// Regenerate with `npm run db:types` after changing supabase/migrations.");
lines.push("");
lines.push("export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];");
lines.push("");
lines.push("export interface Database {");
lines.push("  public: {");
lines.push("    Tables: {");

for (const [table, cols] of [...byTable.entries()].sort()) {
  lines.push(`      ${table}: {`);
  lines.push("        Row: {");
  for (const c of cols) {
    lines.push(`          ${c.column_name}: ${tsType(c.udt_name, enums)}${c.is_nullable ? " | null" : ""};`);
  }
  lines.push("        };");
  lines.push("        Insert: {");
  for (const c of cols) {
    if (c.is_generated) continue;
    const optional = c.is_nullable || c.has_default;
    lines.push(`          ${c.column_name}${optional ? "?" : ""}: ${tsType(c.udt_name, enums)}${c.is_nullable ? " | null" : ""};`);
  }
  lines.push("        };");
  lines.push("        Update: {");
  for (const c of cols) {
    if (c.is_generated) continue;
    lines.push(`          ${c.column_name}?: ${tsType(c.udt_name, enums)}${c.is_nullable ? " | null" : ""};`);
  }
  lines.push("        };");
  const rels = relationships.filter((r) => r.table_name === table);
  if (rels.length === 0) {
    lines.push("        Relationships: [];");
  } else {
    lines.push("        Relationships: [");
    for (const r of rels) {
      lines.push("          {");
      lines.push(`            foreignKeyName: ${JSON.stringify(r.fk_name)};`);
      lines.push(`            columns: [${r.columns.map((c) => JSON.stringify(c)).join(", ")}];`);
      lines.push(`            isOneToOne: ${r.is_one_to_one ? "true" : "false"};`);
      lines.push(`            referencedRelation: ${JSON.stringify(r.referenced_relation)};`);
      lines.push(`            referencedColumns: [${r.referenced_columns.map((c) => JSON.stringify(c)).join(", ")}];`);
      lines.push("          },");
    }
    lines.push("        ];");
  }
  lines.push("      };");
}

lines.push("    };");
lines.push("    Views: Record<string, never>;");
lines.push("    Functions: {");
for (const fn of functions) {
  const args = fn.arg_types.map((t, i) => {
    const name = fn.arg_names?.[i] ?? `arg${i + 1}`;
    return `        ${name}: ${tsType(t, enums)};`;
  });
  const ret = tsType(fn.return_type, enums);
  lines.push(`      ${fn.proname}: {`);
  lines.push(args.length ? `        Args: {\n${args.map((a) => "  " + a).join("\n")}\n        };` : "        Args: Record<string, never>;");
  lines.push(`        Returns: ${fn.returns_set ? `${ret}[]` : ret};`);
  lines.push("      };");
}
lines.push("    };");
lines.push("    Enums: {");
for (const e of enumRows) {
  lines.push(`      ${e.typname}: ${e.labels.map((l) => JSON.stringify(l)).join(" | ")};`);
}
lines.push("    };");
lines.push("    CompositeTypes: Record<string, never>;");
lines.push("  };");
lines.push("}");
lines.push("");
lines.push("type PublicSchema = Database[\"public\"];");
lines.push("export type Tables<T extends keyof PublicSchema[\"Tables\"]> = PublicSchema[\"Tables\"][T][\"Row\"];");
lines.push("export type TablesInsert<T extends keyof PublicSchema[\"Tables\"]> = PublicSchema[\"Tables\"][T][\"Insert\"];");
lines.push("export type TablesUpdate<T extends keyof PublicSchema[\"Tables\"]> = PublicSchema[\"Tables\"][T][\"Update\"];");
lines.push("export type Enums<T extends keyof PublicSchema[\"Enums\"]> = PublicSchema[\"Enums\"][T];");
lines.push("");

writeFileSync(OUT, lines.join("\n"));
await db.end();
console.log(`Wrote ${OUT} (${byTable.size} tables, ${functions.length} functions, ${enumRows.length} enums)`);
