import { DatabaseAdapter, SqlParam, SqlRunResult } from './adapter';

type RowObject = Record<string, unknown>;
type TableStore = Record<string, RowObject[]>;

const STORAGE_KEY = 'pulso_web_sqlite_preview_v1';

const PRIMARY_KEYS: Record<string, string> = {
  schema_migrations: 'version',
  categories: 'id',
  clients: 'id',
  activities: 'id',
  sync_queue: 'id',
  sync_conflicts: 'id',
  notion_page_mappings: 'id',
  scheduled_notifications: 'notification_id',
  sync_logs: 'id',
  app_settings: 'key',
};

function loadStore(): TableStore {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as TableStore;
    }
  } catch {
    // Fallback en memoria
  }
  return {};
}

function persistStore(store: TableStore): void {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    }
  } catch {
    // Ignorar cuota excedida en modo privado
  }
}

function normalizeSql(sql: string): string {
  return sql.replace(/\s+/g, ' ').trim();
}

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let inSingle = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "'" && input[i - 1] !== '\\') {
      inSingle = !inSingle;
      current += ch;
    } else if (!inSingle && ch === '(') {
      depth += 1;
      current += ch;
    } else if (!inSingle && ch === ')') {
      depth -= 1;
      current += ch;
    } else if (!inSingle && depth === 0 && ch === ',') {
      parts.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function parseSqlLiteral(expr: string, params: SqlParam[], cursor: { idx: number }): unknown {
  const trimmed = expr.trim();
  if (trimmed === '?') {
    return params[cursor.idx++];
  }
  if (/^NULL$/i.test(trimmed)) return null;
  if (/^'[\s\S]*'$/.test(trimmed)) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

function matchLike(value: unknown, pattern: unknown): boolean {
  if (typeof value !== 'string' || typeof pattern !== 'string') return false;
  const escaped = pattern
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/%/g, '.*')
    .replace(/_/g, '.');
  return new RegExp(`^${escaped}$`, 'i').test(value);
}

function evaluateCondition(
  row: RowObject,
  clause: string,
  params: SqlParam[],
  cursor: { idx: number }
): boolean {
  const c = clause.trim();
  if (!c) return true;

  // Paréntesis exteriores balanceados
  if (c.startsWith('(') && c.endsWith(')')) {
    let depth = 0;
    let wrapsWhole = true;
    for (let i = 0; i < c.length - 1; i++) {
      if (c[i] === '(') depth++;
      if (c[i] === ')') depth--;
      if (depth === 0) {
        wrapsWhole = false;
        break;
      }
    }
    if (wrapsWhole) {
      return evaluateCondition(row, c.slice(1, -1), params, cursor);
    }
  }

  // Separar por AND de nivel superior
  const andParts = splitLogical(c, 'AND');
  if (andParts.length > 1) {
    let ok = true;
    for (const part of andParts) {
      const subRes = evaluateCondition(row, part, params, cursor);
      ok = ok && subRes;
    }
    return ok;
  }

  // Separar por OR de nivel superior
  const orParts = splitLogical(c, 'OR');
  if (orParts.length > 1) {
    let ok = false;
    for (const part of orParts) {
      const subRes = evaluateCondition(row, part, params, cursor);
      ok = ok || subRes;
    }
    return ok;
  }

  // `col IS NULL` / `col IS NOT NULL`
  const isNullMatch = c.match(/^([a-zA-Z0-9_]+)\s+IS\s+(NOT\s+)?NULL$/i);
  if (isNullMatch) {
    const val = row[isNullMatch[1]];
    const isNull = val === null || val === undefined;
    return isNullMatch[2] ? !isNull : isNull;
  }

  // `col NOT IN ('a', 'b')`
  const notInMatch = c.match(/^([a-zA-Z0-9_]+)\s+NOT\s+IN\s*\((.+)\)$/i);
  if (notInMatch) {
    const colVal = row[notInMatch[1]];
    const vals = splitTopLevelCommas(notInMatch[2]).map((v) =>
      parseSqlLiteral(v, params, cursor)
    );
    return !vals.includes(colVal);
  }

  // `col LIKE ?`
  const likeMatch = c.match(/^([a-zA-Z0-9_]+)\s+LIKE\s+(.+)$/i);
  if (likeMatch) {
    const val = parseSqlLiteral(likeMatch[2], params, cursor);
    return matchLike(row[likeMatch[1]], val);
  }

  // Operadores binarios: <=, >=, !=, <>, <, >, =
  const cmpMatch = c.match(/^([a-zA-Z0-9_]+)\s*(<=|>=|!=|<>|=|<|>)\s*(.+)$/);
  if (cmpMatch) {
    const col = cmpMatch[1];
    const op = cmpMatch[2];
    const rhsRaw = cmpMatch[3].trim();
    const lhs = row[col];
    const rhs =
      rhsRaw in row && !/^['?\d-]/.test(rhsRaw) && !/^NULL$/i.test(rhsRaw)
        ? row[rhsRaw]
        : parseSqlLiteral(rhsRaw, params, cursor);

    switch (op) {
      case '=':
        return lhs === rhs;
      case '!=':
      case '<>':
        return lhs !== rhs;
      case '<':
        return (lhs as number | string) < (rhs as number | string);
      case '<=':
        return (lhs as number | string) <= (rhs as number | string);
      case '>':
        return (lhs as number | string) > (rhs as number | string);
      case '>=':
        return (lhs as number | string) >= (rhs as number | string);
    }
  }

  return true;
}

function splitLogical(clause: string, keyword: 'AND' | 'OR'): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let inSingle = false;
  const upper = clause.toUpperCase();
  const token = ` ${keyword} `;

  for (let i = 0; i < clause.length; ) {
    const ch = clause[i];
    if (ch === "'" && clause[i - 1] !== '\\') {
      inSingle = !inSingle;
      current += ch;
      i++;
      continue;
    }
    if (!inSingle) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (depth === 0 && upper.startsWith(token, i)) {
        parts.push(current.trim());
        current = '';
        i += token.length;
        continue;
      }
    }
    current += ch;
    i++;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function ensureTable(store: TableStore, table: string): RowObject[] {
  if (!store[table]) store[table] = [];
  return store[table];
}

/**
 * Adaptador SQLite ligero persistido en `localStorage` exclusivamente para la
 * vista previa en navegador Web (`Platform.OS === 'web'`).
 * En iOS y Android siempre se utiliza `expo-sqlite` nativo.
 */
export function createWebStorageSqliteAdapter(): DatabaseAdapter {
  const store = loadStore();

  return {
    async execAsync(sql: string): Promise<void> {
      // Crear tablas declaradas en migraciones
      const matches = sql.matchAll(/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([a-zA-Z0-9_]+)/gi);
      for (const m of matches) {
        ensureTable(store, m[1]);
      }
      persistStore(store);
    },

    async runAsync(sql: string, params: SqlParam[] = []): Promise<SqlRunResult> {
      const clean = normalizeSql(sql);

      // INSERT [OR IGNORE | OR REPLACE] INTO table (cols) VALUES (vals)
      const insertMatch = clean.match(
        /^INSERT\s+(OR\s+(IGNORE|REPLACE)\s+)?INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*VALUES\s*\((.+)\)$/i
      );
      if (insertMatch) {
        const mode = insertMatch[2]?.toUpperCase() ?? null;
        const table = insertMatch[3];
        const cols = splitTopLevelCommas(insertMatch[4]);
        const valExprs = splitTopLevelCommas(insertMatch[5]);
        const cursor = { idx: 0 };
        const row: RowObject = {};
        cols.forEach((col, i) => {
          row[col] = parseSqlLiteral(valExprs[i] ?? 'NULL', params, cursor);
        });

        const rows = ensureTable(store, table);
        const pk = PRIMARY_KEYS[table] ?? 'id';
        const existingIdx = rows.findIndex((r) => r[pk] === row[pk]);

        if (existingIdx >= 0) {
          if (mode === 'IGNORE') return { changes: 0 };
          rows[existingIdx] = row;
        } else {
          rows.push(row);
        }
        persistStore(store);
        return { changes: 1 };
      }

      // UPDATE table SET ... [WHERE ...]
      const updateMatch = clean.match(
        /^UPDATE\s+([a-zA-Z0-9_]+)\s+SET\s+(.+?)(?:\s+WHERE\s+(.+))?$/i
      );
      if (updateMatch) {
        const table = updateMatch[1];
        const setExprs = splitTopLevelCommas(updateMatch[2]);
        const whereClause = updateMatch[3] ?? '';
        const rows = ensureTable(store, table);

        // Evaluar valores SET primero (consumen los primeros ? de params)
        const setCursor = { idx: 0 };
        const assignments = setExprs.map((expr) => {
          const eqIdx = expr.indexOf('=');
          const col = expr.slice(0, eqIdx).trim();
          const valRaw = expr.slice(eqIdx + 1).trim();
          return { col, value: parseSqlLiteral(valRaw, params, setCursor) };
        });

        const whereParams = params.slice(setCursor.idx);
        let changes = 0;

        for (const row of rows) {
          const matches = whereClause
            ? evaluateCondition(row, whereClause, whereParams, { idx: 0 })
            : true;
          if (matches) {
            for (const a of assignments) {
              row[a.col] = a.value;
            }
            changes += 1;
          }
        }
        persistStore(store);
        return { changes };
      }

      // DELETE FROM table [WHERE ...]
      const deleteMatch = clean.match(
        /^DELETE\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+WHERE\s+(.+))?$/i
      );
      if (deleteMatch) {
        const table = deleteMatch[1];
        const whereClause = deleteMatch[2] ?? '';
        const rows = ensureTable(store, table);

        // Caso especial de retención de logs: mantener los 100 más recientes
        if (table === 'sync_logs' && /NOT\s+IN\s*\(\s*SELECT/i.test(whereClause)) {
          rows.sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));
          const removed = Math.max(0, rows.length - 100);
          store[table] = rows.slice(0, 100);
          persistStore(store);
          return { changes: removed };
        }

        if (!whereClause) {
          const count = rows.length;
          store[table] = [];
          persistStore(store);
          return { changes: count };
        }

        const before = rows.length;
        store[table] = rows.filter(
          (row) => !evaluateCondition(row, whereClause, params, { idx: 0 })
        );
        persistStore(store);
        return { changes: before - store[table].length };
      }

      return { changes: 0 };
    },

    async getFirstAsync<T>(sql: string, params: SqlParam[] = []): Promise<T | null> {
      const rows = await this.getAllAsync<T>(sql, params);
      return rows[0] ?? null;
    },

    async getAllAsync<T>(sql: string, params: SqlParam[] = []): Promise<T[]> {
      const clean = normalizeSql(sql);
      const selectMatch = clean.match(
        /^SELECT\s+(.+?)\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+WHERE\s+(.+?))?(?:\s+ORDER\s+BY\s+(.+?))?(?:\s+LIMIT\s+(\?|\d+))?$/i
      );
      if (!selectMatch) return [];

      const selectCols = selectMatch[1].trim();
      const table = selectMatch[2];
      const whereClause = selectMatch[3] ?? '';
      const orderClause = selectMatch[4] ?? '';
      const limitRaw = selectMatch[5] ?? null;

      let rows = [...ensureTable(store, table)];

      // Contar cuántos ? pertenecen a WHERE vs LIMIT
      const limitParamCount = limitRaw === '?' ? 1 : 0;
      const whereParams = params.slice(0, params.length - limitParamCount);
      const limitVal =
        limitRaw === '?'
          ? Number(params[params.length - 1])
          : limitRaw
            ? Number(limitRaw)
            : null;

      if (whereClause) {
        rows = rows.filter((row) =>
          evaluateCondition(row, whereClause, whereParams, { idx: 0 })
        );
      }

      if (/^COUNT\(\*\)\s+as\s+count$/i.test(selectCols)) {
        return [{ count: rows.length } as unknown as T];
      }

      if (orderClause) {
        const orderSpecs = splitTopLevelCommas(orderClause).map((part) => {
          const [col, dir] = part.trim().split(/\s+/);
          return { col, desc: (dir ?? 'ASC').toUpperCase() === 'DESC' };
        });

        rows.sort((a, b) => {
          for (const spec of orderSpecs) {
            const av = a[spec.col];
            const bv = b[spec.col];
            if (av === bv) continue;
            if (av === null || av === undefined) return 1;
            if (bv === null || bv === undefined) return -1;
            const cmp =
              typeof av === 'number' && typeof bv === 'number'
                ? av - bv
                : String(av).localeCompare(String(bv));
            if (cmp !== 0) return spec.desc ? -cmp : cmp;
          }
          return 0;
        });
      }

      if (limitVal !== null && !Number.isNaN(limitVal)) {
        rows = rows.slice(0, limitVal);
      }

      return rows.map((r) => ({ ...r })) as T[];
    },

    async withTransactionAsync<T>(task: () => Promise<T>): Promise<T> {
      const result = await task();
      persistStore(store);
      return result;
    },
  };
}
