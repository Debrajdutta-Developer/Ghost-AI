-- Authenticated, owner-scoped conversation storage.
-- Existing browser localStorage histories are intentionally untouched.
CREATE TABLE IF NOT EXISTS public.ghost_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL CHECK (length(owner_id) BETWEEN 1 AND 256),
  title text NOT NULL DEFAULT 'New chat' CHECK (length(title) BETWEEN 1 AND 200),
  domain text NOT NULL DEFAULT 'computer_science_algorithms' CHECK (domain IN ('mathematics_theoretical','physics_quantum','chemistry_biology','ai_ml','computer_science_algorithms','robotics_engineering','cybersecurity_defense')),
  mode text NOT NULL DEFAULT 'propose_hypothesis' CHECK (mode IN ('propose_hypothesis','critique_evidence','design_experiment')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ghost_conversations_owner_updated_idx
  ON public.ghost_conversations (owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.ghost_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.ghost_conversations(id) ON DELETE CASCADE,
  owner_id text NOT NULL CHECK (length(owner_id) BETWEEN 1 AND 256),
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (length(content) BETWEEN 1 AND 40000),
  domain text NOT NULL DEFAULT 'computer_science_algorithms' CHECK (domain IN ('mathematics_theoretical','physics_quantum','chemistry_biology','ai_ml','computer_science_algorithms','robotics_engineering','cybersecurity_defense')),
  mode text NOT NULL DEFAULT 'propose_hypothesis' CHECK (mode IN ('propose_hypothesis','critique_evidence','design_experiment')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ghost_messages_conversation_created_idx
  ON public.ghost_messages (conversation_id, created_at ASC);

ALTER TABLE public.ghost_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ghost_conversations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.ghost_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ghost_messages FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ghost_conversations_owner_policy ON public.ghost_conversations;
CREATE POLICY ghost_conversations_owner_policy ON public.ghost_conversations
  USING (owner_id = current_setting('app.ghost_user_id', true))
  WITH CHECK (owner_id = current_setting('app.ghost_user_id', true));

DROP POLICY IF EXISTS ghost_messages_owner_policy ON public.ghost_messages;
CREATE POLICY ghost_messages_owner_policy ON public.ghost_messages
  USING (
    owner_id = current_setting('app.ghost_user_id', true)
    AND EXISTS (
      SELECT 1 FROM public.ghost_conversations c
      WHERE c.id = conversation_id AND c.owner_id = current_setting('app.ghost_user_id', true)
    )
  )
  WITH CHECK (
    owner_id = current_setting('app.ghost_user_id', true)
    AND EXISTS (
      SELECT 1 FROM public.ghost_conversations c
      WHERE c.id = conversation_id AND c.owner_id = current_setting('app.ghost_user_id', true)
    )
  );

REVOKE ALL ON public.ghost_conversations, public.ghost_messages FROM PUBLIC;
