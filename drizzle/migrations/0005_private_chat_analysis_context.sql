CREATE TABLE public.chat_analysis_context (
 user_id uuid NOT NULL,
 source text NOT NULL CHECK (source IN ('results','advisor','bill')),
 payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object' AND octet_length(payload::text) <= 60000),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, source)
);
GRANT SELECT, INSERT, UPDATE ON public.chat_analysis_context TO authenticated;
GRANT ALL ON public.chat_analysis_context TO service_role;
ALTER TABLE public.chat_analysis_context ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read analysis context" ON public.chat_analysis_context FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Owners insert analysis context" ON public.chat_analysis_context FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Owners update analysis context" ON public.chat_analysis_context FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);