export function createSink(
  pool,
  { concurrency = 3, batchRows = 3000, batchBytes = 6_000_000 } = {},
) {
  const buffers = new Map();
  const written = {};
  const inflight = new Set();
  let failure = null;

  async function ship(table, rows) {
    written[table] = (written[table] ?? 0) + rows.length;
    if (!pool) return;
    const columns = Object.keys(rows[0]);
    const list = columns.map((column) => `"${column}"`).join(", ");
    const text = `insert into public.${table} (${list}) select ${list} from jsonb_populate_recordset(null::public.${table}, $1::jsonb)`;
    try {
      await pool.query(text, [JSON.stringify(rows)]);
    } catch (error) {
      throw new Error(
        `${table}: ${error.message}${error.detail ? ` (${error.detail})` : ""}`,
        { cause: error },
      );
    }
  }

  function flush(table) {
    const buffer = buffers.get(table);
    if (!buffer || buffer.rows.length === 0) return;
    buffers.set(table, { bytes: 0, rows: [] });
    const job = ship(table, buffer.rows).catch((error) => {
      failure ??= error;
    });
    inflight.add(job);
    job.finally(() => inflight.delete(job));
  }

  return {
    written,
    emit(table, row) {
      let buffer = buffers.get(table);
      if (!buffer) buffers.set(table, (buffer = { bytes: 0, rows: [] }));
      buffer.rows.push(row);
      buffer.bytes += 64;
      if (buffer.rows.length >= batchRows) flush(table);
    },
    async settle() {
      if (failure) throw failure;
      while (inflight.size >= concurrency) await Promise.race(inflight);
      if (failure) throw failure;
    },
    async drain() {
      for (const table of buffers.keys()) flush(table);
      await Promise.all(inflight);
      if (failure) throw failure;
    },
    pending: () =>
      [...buffers.values()].reduce(
        (sum, buffer) => sum + buffer.rows.length,
        0,
      ) +
      inflight.size * batchRows,
    batchBytes,
  };
}
