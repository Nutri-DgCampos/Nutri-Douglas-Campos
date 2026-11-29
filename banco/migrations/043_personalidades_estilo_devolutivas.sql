-- SPEC Personalidades e aprendizado de escrita nas devolutivas (28/11/2026).
--
-- - devolutiva_preferencias: personalidade padrão de cada profissional em
--   cada módulo (nutricao, treino). Sem linha = Acolhedora.
-- - devolutiva_geracoes: cada geração da IA, com o texto ORIGINAL imutável
--   (corpo sem o rodapé fixo do sistema), personalidade, autor, versão do
--   script e revisão da memória usada. É a única origem aceita para
--   comparar uma revisão (o navegador nunca envia o original).
-- - devolutivas_rascunho/devolutivas_versoes (Nutrição) e treino_relatorios
--   (Treino) passam a apontar a geração de origem do rascunho. Textos
--   antigos ficam sem origem (null) e não alimentam aprendizado.
-- - estilo_memorias: preferências de escrita ativas por profissional +
--   módulo + personalidade, com revisão (controle de concorrência).
-- - estilo_eventos: cada aprendizado autorizado (clique explícito), exclusão
--   de regra, limpeza e desfazer, na ordem de submissão (sequencia), com
--   idempotência (chave) e o efeito aplicado, para desfazer sem apagar
--   aprendizados posteriores.
-- - ia_uso aceita o recurso "aprendizado_estilo_devolutiva".
--
-- Só acrescenta; nada muda em devolutivas já geradas ou enviadas.
-- Reversão:
--   alter table public.devolutivas_rascunho drop column geracao_id;
--   alter table public.devolutivas_versoes drop column geracao_id;
--   alter table public.treino_relatorios drop column rascunho_geracao_id;
--   drop table public.estilo_eventos, public.estilo_memorias, public.devolutiva_geracoes, public.devolutiva_preferencias;
--   drop function public.devolutiva_geracao_imutavel;
--   (e o check de ia_uso volta à lista da 027)

CREATE TABLE IF NOT EXISTS public.devolutiva_preferencias (
    usuario_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    modulo text NOT NULL CHECK (modulo IN ('nutricao', 'treino')),
    personalidade text NOT NULL CHECK (personalidade IN ('acolhedora', 'motivadora', 'direta_objetiva', 'educativa', 'firme_desafiadora', 'intima')),
    revisao integer NOT NULL DEFAULT 1,
    atualizado_em timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (usuario_id, modulo)
);

CREATE TABLE IF NOT EXISTS public.devolutiva_geracoes (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    modulo text NOT NULL CHECK (modulo IN ('nutricao', 'treino')),
    report_id uuid REFERENCES public.patient_reports(id) ON DELETE CASCADE,
    treino_relatorio_id uuid REFERENCES public.treino_relatorios(id) ON DELETE CASCADE,
    autor_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
    personalidade text NOT NULL CHECK (personalidade IN ('acolhedora', 'motivadora', 'direta_objetiva', 'educativa', 'firme_desafiadora', 'intima')),
    texto_original text NOT NULL,
    rodape text NOT NULL DEFAULT '',
    versao_script text NOT NULL,
    memoria_revisao integer,
    memoria_aplicada boolean NOT NULL DEFAULT false,
    motivo text NOT NULL DEFAULT 'pedido' CHECK (motivo IN ('pedido', 'remocao')),
    criada_em timestamptz NOT NULL DEFAULT now(),
    CHECK ((modulo = 'nutricao' AND report_id IS NOT NULL AND treino_relatorio_id IS NULL)
        OR (modulo = 'treino' AND treino_relatorio_id IS NOT NULL AND report_id IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_devolutiva_geracoes_report ON public.devolutiva_geracoes (report_id) WHERE report_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_devolutiva_geracoes_treino ON public.devolutiva_geracoes (treino_relatorio_id) WHERE treino_relatorio_id IS NOT NULL;

-- A origem é imutável: só a exclusão em cascata do relatório a remove.
CREATE OR REPLACE FUNCTION public.devolutiva_geracao_imutavel() RETURNS trigger
    LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'A geração de devolutiva é imutável.';
END;
$$;
DROP TRIGGER IF EXISTS devolutiva_geracao_imutavel ON public.devolutiva_geracoes;
CREATE TRIGGER devolutiva_geracao_imutavel BEFORE UPDATE ON public.devolutiva_geracoes
    FOR EACH ROW EXECUTE FUNCTION public.devolutiva_geracao_imutavel();

ALTER TABLE public.devolutivas_rascunho
    ADD COLUMN IF NOT EXISTS geracao_id uuid REFERENCES public.devolutiva_geracoes(id) ON DELETE SET NULL;
ALTER TABLE public.devolutivas_versoes
    ADD COLUMN IF NOT EXISTS geracao_id uuid REFERENCES public.devolutiva_geracoes(id) ON DELETE SET NULL;
ALTER TABLE public.treino_relatorios
    ADD COLUMN IF NOT EXISTS rascunho_geracao_id uuid REFERENCES public.devolutiva_geracoes(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.estilo_memorias (
    usuario_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    modulo text NOT NULL CHECK (modulo IN ('nutricao', 'treino')),
    personalidade text NOT NULL CHECK (personalidade IN ('acolhedora', 'motivadora', 'direta_objetiva', 'educativa', 'firme_desafiadora', 'intima')),
    -- [{id, categoria, texto, evento_id, criada_em}]
    regras jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(regras) = 'array'),
    revisao integer NOT NULL DEFAULT 0,
    atualizado_em timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (usuario_id, modulo, personalidade)
);

CREATE TABLE IF NOT EXISTS public.estilo_eventos (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    sequencia bigserial NOT NULL,
    usuario_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    modulo text NOT NULL CHECK (modulo IN ('nutricao', 'treino')),
    personalidade text NOT NULL CHECK (personalidade IN ('acolhedora', 'motivadora', 'direta_objetiva', 'educativa', 'firme_desafiadora', 'intima')),
    tipo text NOT NULL CHECK (tipo IN ('aprendizado', 'exclusao_regra', 'limpeza', 'desfazer')),
    estado text NOT NULL CHECK (estado IN ('analisando', 'aplicado', 'sem_preferencias', 'falha')),
    -- Aprendizado: origem e o par de textos comparado (rastreabilidade; nunca
    -- vai para logs nem para a memória).
    geracao_id uuid REFERENCES public.devolutiva_geracoes(id) ON DELETE SET NULL,
    relatorio_id uuid,
    chave text,
    rascunho_revisao integer,
    texto_base text,
    texto_revisado text,
    hash_base text,
    hash_revisado text,
    -- Ids das regras existentes no pedido (só elas podem ser substituídas).
    regras_no_pedido jsonb,
    regras_propostas jsonb,
    regras_aplicadas jsonb,
    regras_removidas jsonb,
    memoria_revisao integer,
    evento_alvo uuid REFERENCES public.estilo_eventos(id) ON DELETE SET NULL,
    desfeito_em timestamptz,
    criado_em timestamptz NOT NULL DEFAULT now(),
    concluido_em timestamptz,
    UNIQUE (usuario_id, chave)
);
CREATE INDEX IF NOT EXISTS idx_estilo_eventos_escopo ON public.estilo_eventos (usuario_id, modulo, personalidade, sequencia DESC);
CREATE INDEX IF NOT EXISTS idx_estilo_eventos_geracao ON public.estilo_eventos (geracao_id, sequencia DESC) WHERE geracao_id IS NOT NULL;

ALTER TABLE public.ia_uso DROP CONSTRAINT IF EXISTS ia_uso_recurso_check;
ALTER TABLE public.ia_uso ADD CONSTRAINT ia_uso_recurso_check CHECK (recurso = ANY (ARRAY[
    'assistente_dieta', 'resumo_anamnese', 'exame', 'treino', 'bioimpedancia', 'devolutiva', 'devolutiva_treino',
    'assistente_treino', 'importacao_treino', 'aprendizado_estilo_devolutiva']));
