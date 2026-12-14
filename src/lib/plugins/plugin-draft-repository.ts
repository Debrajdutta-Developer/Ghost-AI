import type { Pool, PoolClient } from 'pg';
import type { PluginManifest } from './plugin-manifest.ts';
import type { PluginScaffold } from './plugin-scaffold.ts';

export interface PluginDraft {
  id: string;
  name: string;
  manifest: PluginManifest;
  status: 'draft';
  createdAt: string;
  updatedAt: string;
  scaffold?: PluginScaffold;
}

export interface PluginDraftRepository {
  list(userId: string): Promise<PluginDraft[]>;
  create(userId: string, manifest: PluginManifest, scaffold: PluginScaffold): Promise<PluginDraft>;
  get(userId: string, id: string): Promise<PluginDraft | null>;
  remove(userId: string, id: string): Promise<boolean>;
}

export class PostgresPluginDraftRepository implements PluginDraftRepository {
  constructor(private readonly pool: Pool) {}

  private async scoped<T>(userId: string, work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.ghost_user_id', $1, true)", [userId]);
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  list(userId: string): Promise<PluginDraft[]> {
    return this.scoped(userId, async (client) => {
      const result = await client.query(
        'SELECT id, name, manifest, status, scaffold, created_at AS "createdAt", updated_at AS "updatedAt" FROM public.ghost_plugin_drafts ORDER BY updated_at DESC LIMIT 100',
      );
      return result.rows as PluginDraft[];
    });
  }

  create(userId: string, manifest: PluginManifest, scaffold: PluginScaffold): Promise<PluginDraft> {
    return this.scoped(userId, async (client) => {
      const result = await client.query(
        'INSERT INTO public.ghost_plugin_drafts(owner_id, name, manifest, scaffold) VALUES ($1, $2, $3::jsonb, $4::jsonb) RETURNING id, name, manifest, status, scaffold, created_at AS "createdAt", updated_at AS "updatedAt"',
        [userId, manifest.name, JSON.stringify(manifest), JSON.stringify(scaffold)],
      );
      return result.rows[0] as PluginDraft;
    });
  }

  get(userId: string, id: string): Promise<PluginDraft | null> {
    return this.scoped(userId, async (client) => {
      const result = await client.query(
        'SELECT id, name, manifest, status, scaffold, created_at AS "createdAt", updated_at AS "updatedAt" FROM public.ghost_plugin_drafts WHERE id=$1',
        [id],
      );
      return (result.rows[0] as PluginDraft | undefined) ?? null;
    });
  }
  remove(userId: string, id: string): Promise<boolean> {
    return this.scoped(userId, async (client) => {
      const result = await client.query('DELETE FROM public.ghost_plugin_drafts WHERE id=$1 RETURNING id', [id]);
      return result.rowCount === 1;
    });
  }
}
