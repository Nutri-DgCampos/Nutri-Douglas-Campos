-- SPEC Consulta da anamnese pela IA de treino (versão 1.1, 24/11/2026).
--
-- Rastreabilidade do auxílio da IA: metadados de cada pedido junto ao
-- registro de uso que já existe (ia_uso). Guarda só identificadores e
-- marcações (pedido, modalidade, programa, se a anamnese foi incluída, a
-- ficha usada, a versão das respostas e um hash do texto enviado); nunca o
-- conteúdo de saúde.
--
-- Só acrescenta uma coluna opcional; os registros antigos ficam com null.
--
-- Reversão:
--   alter table public.ia_uso drop column detalhes;

ALTER TABLE public.ia_uso
    ADD COLUMN IF NOT EXISTS detalhes jsonb;

COMMENT ON COLUMN public.ia_uso.detalhes IS
    'Metadados do pedido (sem conteúdo de saúde): pedido, modalidade, programa e a fonte da anamnese incluída.';
