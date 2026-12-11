import { Client } from 'pg';

type ProbeResult = { rows: Array<{ probe?: unknown }> };
type ProbeClient = {
  connect(): Promise<void>;
  query(sql: string): Promise<ProbeResult>;
  end(): Promise<void>;
};
type ProbeClientFactory = (config: {
  connectionString: string;
  connectionTimeoutMillis: number;
  query_timeout: number;
  statement_timeout: number;
}) => ProbeClient;

export async function probeHyperdrive(
  connectionString: string,
  options: { timeoutMs?: number; clientFactory?: ProbeClientFactory } = {},
): Promise<boolean> {
  if (!connectionString) return false;

  const timeoutMs = options.timeoutMs ?? 5_000;
  const factory = options.clientFactory ?? ((config) => new Client(config) as unknown as ProbeClient);
  const client = factory({
    connectionString,
    connectionTimeoutMillis: timeoutMs,
    query_timeout: timeoutMs,
    statement_timeout: timeoutMs,
  });

  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const probe = (async () => {
      await client.connect();
      const result = await client.query('SELECT 1 AS probe');
      return result.rows[0]?.probe === 1;
    })();
    const deadline = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error('database_probe_timeout')), timeoutMs);
    });
    return await Promise.race([probe, deadline]).catch(() => false);
  } catch {
    return false;
  } finally {
    if (timeout) clearTimeout(timeout);
    void client.end().catch(() => undefined);
  }
}
