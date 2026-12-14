import { Pool, type PoolClient } from 'pg';

export type StoredConversation = {
  id: string; title: string; createdAt: string; updatedAt: string;
  domain: string; mode: string;
};
export type StoredMessage = {
  id: string; conversationId: string; role: 'user' | 'assistant'; content: string; createdAt: string;
  domain: string; mode: string;
};

export interface ConversationRepository {
  list(userId: string): Promise<StoredConversation[]>;
  create(userId: string, title: string, domain?: string, mode?: string): Promise<StoredConversation>;
  rename(userId: string, id: string, title: string): Promise<StoredConversation | null>;
  remove(userId: string, id: string): Promise<boolean>;
  listMessages(userId: string, conversationId: string): Promise<StoredMessage[] | null>;
  addMessage(userId: string, conversationId: string, role: 'user' | 'assistant', content: string, domain?: string, mode?: string): Promise<StoredMessage | null>;
}

export class PostgresConversationRepository implements ConversationRepository {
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

  list(userId: string) {
    return this.scoped(userId, async client => {
      const result = await client.query(
        'SELECT id, title, domain, mode, created_at AS "createdAt", updated_at AS "updatedAt" FROM public.ghost_conversations ORDER BY updated_at DESC LIMIT 200',
      );
      return result.rows as StoredConversation[];
    });
  }

  create(userId: string, title: string, domain = 'computer_science_algorithms', mode = 'propose_hypothesis') {
    return this.scoped(userId, async client => {
      const result = await client.query(
        'INSERT INTO public.ghost_conversations(owner_id, title, domain, mode) VALUES ($1, $2, $3, $4) RETURNING id, title, domain, mode, created_at AS "createdAt", updated_at AS "updatedAt"',
        [userId, title, domain, mode],
      );
      return result.rows[0] as StoredConversation;
    });
  }

  rename(userId: string, id: string, title: string) {
    return this.scoped(userId, async client => {
      const result = await client.query(
        'UPDATE public.ghost_conversations SET title=$2, updated_at=now() WHERE id=$1 RETURNING id, title, created_at AS "createdAt", updated_at AS "updatedAt"',
        [id, title],
      );
      return (result.rows[0] as StoredConversation | undefined) ?? null;
    });
  }

  remove(userId: string, id: string) {
    return this.scoped(userId, async client => {
      const result = await client.query('DELETE FROM public.ghost_conversations WHERE id=$1 RETURNING id', [id]);
      return result.rowCount === 1;
    });
  }

  listMessages(userId: string, conversationId: string) {
    return this.scoped(userId, async client => {
      const owned = await client.query('SELECT id FROM public.ghost_conversations WHERE id=$1', [conversationId]);
      if (!owned.rowCount) return null;
      const result = await client.query(
        'SELECT id, conversation_id AS "conversationId", role, content, created_at AS "createdAt" FROM public.ghost_messages WHERE conversation_id=$1 ORDER BY created_at ASC LIMIT 1000',
        [conversationId],
      );
      return result.rows as StoredMessage[];
    });
  }

  addMessage(userId: string, conversationId: string, role: 'user' | 'assistant', content: string, domain = 'computer_science_algorithms', mode = 'propose_hypothesis') {
    return this.scoped(userId, async client => {
      const result = await client.query(
        'INSERT INTO public.ghost_messages(conversation_id, owner_id, role, content, domain, mode) SELECT c.id, c.owner_id, $2, $3, $4, $5 FROM public.ghost_conversations c WHERE c.id=$1 RETURNING id, conversation_id AS "conversationId", role, content, domain, mode, created_at AS "createdAt"',
        [conversationId, role, content, domain, mode],
      );
      if (!result.rowCount) return null;
      await client.query('UPDATE public.ghost_conversations SET updated_at=now(), domain=$2, mode=$3 WHERE id=$1', [conversationId, domain, mode]);
      return result.rows[0] as StoredMessage;
    });
  }
}

export function createConversationPool(connectionString: string): Pool {
    return new Pool({
    connectionString, ssl: { rejectUnauthorized: true }, max: 4,
    connectionTimeoutMillis: 5000, idleTimeoutMillis: 10000,
    application_name: 'ghost-ai-conversations',
  });
}
