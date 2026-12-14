import { getNeonBearerToken } from '../../cloud-mesh/client/neon-auth-client';
import type { Conversation, ChatMessage } from '../../features/chat/chat-service';
import type { ResearchDomain } from '../../types/domain';
import type { ResearchAnalysisMode } from '../../lib/ai/provider';

type StoredConversation = { id: string; title: string; createdAt: string; updatedAt: string; domain: ResearchDomain; mode: ResearchAnalysisMode };
type StoredMessage = { id: string; conversationId: string; role: 'user' | 'assistant'; content: string; createdAt: string; domain: ResearchDomain; mode: ResearchAnalysisMode };

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getNeonBearerToken();
  const response = await fetch(`/api/conversations${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'x-ghost-session': token,
      ...init.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(body.error || `Conversation request failed (${response.status}).`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function toChatMessage(message: StoredMessage): ChatMessage {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    createdAt: message.createdAt,
    domain: message.domain,
    mode: message.mode,
  };
}

export async function listCloudConversations(): Promise<Conversation[]> {
  const result = await request<{ conversations: StoredConversation[] }>('');
  return Promise.all(result.conversations.map(async (item) => {
    const messages = await request<{ messages: StoredMessage[] }>(`/${item.id}/messages`);
    return {
      id: item.id,
      title: item.title,
      updatedAt: item.updatedAt,
      domain: item.domain,
      mode: item.mode,
      messages: messages.messages.map(toChatMessage),
    };
  }));
}

export async function createCloudConversation(title: string, domain: ResearchDomain, mode: ResearchAnalysisMode): Promise<StoredConversation> {
  const result = await request<{ conversation: StoredConversation }>('', {
    method: 'POST',
    body: JSON.stringify({ title, domain, mode }),
  });
  return result.conversation;
}

export async function addCloudMessage(conversationId: string, message: Pick<ChatMessage, 'role' | 'content' | 'domain' | 'mode'>): Promise<void> {
  await request<{ message: StoredMessage }>(`/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ role: message.role, content: message.content, domain: message.domain, mode: message.mode }),
  });
}

export async function deleteCloudConversation(conversationId: string): Promise<void> {
  await request<void>(`/${conversationId}`, { method: 'DELETE' });
}
