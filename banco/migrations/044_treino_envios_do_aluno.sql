-- Envio de treino e fotos pelo aluno no Módulo de Treino (SPEC 04/12/2026).
-- Só acrescenta colunas: envios antigos continuam válidos e não são
-- reanalisados nem copiados.
--
-- - contexto_envio: área de onde o aluno enviou ('nutricao' ou 'treino');
--   nulo nos envios anteriores.
-- - peso_usado/peso_origem/peso_data: o peso efetivamente usado na
--   estimativa de kcal, com a origem, para que uma mudança posterior do
--   cadastro não reescreva a análise antiga.
-- - dias_estimados: a IA distribuiu A/B/C na semana por convenção (o
--   original não indicava os dias).
-- - lacunas: o que a leitura não conseguiu identificar (trechos ilegíveis,
--   dados ausentes), em frases curtas.
-- - tentativa e processando_desde: controle das leituras. Cada leitura
--   reserva uma tentativa nova; o resultado só grava se ainda for a última
--   (resposta atrasada de uma tentativa antiga não sobrescreve a nova).
--   Leitura interrompida (servidor reiniciado) pode ser refeita depois de
--   10 minutos.

ALTER TABLE public.treinos
    ADD COLUMN IF NOT EXISTS contexto_envio text,
    ADD COLUMN IF NOT EXISTS peso_usado numeric(5,1),
    ADD COLUMN IF NOT EXISTS peso_origem text,
    ADD COLUMN IF NOT EXISTS peso_data date,
    ADD COLUMN IF NOT EXISTS dias_estimados boolean,
    ADD COLUMN IF NOT EXISTS lacunas text[],
    ADD COLUMN IF NOT EXISTS tentativa integer DEFAULT 0 NOT NULL,
    ADD COLUMN IF NOT EXISTS processando_desde timestamp with time zone;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'treinos_contexto_envio_check') THEN
    ALTER TABLE public.treinos
      ADD CONSTRAINT treinos_contexto_envio_check CHECK (contexto_envio IS NULL OR contexto_envio = ANY (ARRAY['nutricao', 'treino']));
  END IF;
END $$;
