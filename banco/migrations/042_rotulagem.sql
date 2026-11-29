-- Módulo Tabela Nutricional (SPEC Implementação completa, 24/11/2026).
--
-- Tabelas próprias de rotulagem, separadas da parte clínica: nada aqui usa
-- a tabela "receitas" dos anexos da consulta, os pacientes ou as dietas.
--
-- - rotulagem_clientes: cliente comercial opcional (sem histórico clínico).
-- - rotulagem_receitas: produto ou receita em edição. A formulação
--   (ingredientes, quantidades, complementos de composição, enquadramento,
--   porção, embalagem, declarações e layout) fica em "dados", validada no
--   servidor e com controle de revisão contra edição concorrente.
-- - rotulagem_versoes: versão finalizada, numerada e imutável, com a cópia
--   da formulação, da composição usada, do resultado do cálculo, das regras
--   (versão do catálogo normativo), das declarações e do PDF emitido (caminho
--   privado e hash). Só a situação (emitida, substituída, revogada) muda.
--
-- Só acrescenta. Reversão (preserva os PDFs no disco, em
-- <ARQUIVOS_DIR>/rotulagem):
--   drop table public.rotulagem_versoes, public.rotulagem_receitas, public.rotulagem_clientes;
--   drop function public.rotulagem_versao_imutavel;

CREATE TABLE IF NOT EXISTS public.rotulagem_clientes (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    nome text NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 1 AND 200),
    documento text CHECK (documento IS NULL OR char_length(documento) <= 30),
    contato text CHECK (contato IS NULL OR char_length(contato) <= 200),
    email text CHECK (email IS NULL OR char_length(email) <= 200),
    telefone text CHECK (telefone IS NULL OR char_length(telefone) <= 40),
    observacoes text CHECK (observacoes IS NULL OR char_length(observacoes) <= 2000),
    arquivado_em timestamptz,
    criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
    criado_em timestamptz DEFAULT now() NOT NULL,
    atualizado_em timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.rotulagem_receitas (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    cliente_id uuid REFERENCES public.rotulagem_clientes(id) ON DELETE RESTRICT,
    nome text NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 1 AND 200),
    dados jsonb DEFAULT '{}'::jsonb NOT NULL CHECK (jsonb_typeof(dados) = 'object'),
    revisao integer DEFAULT 1 NOT NULL,
    -- Copiada de outra receita ("Duplicar"), só para rastreio.
    duplicada_de uuid REFERENCES public.rotulagem_receitas(id) ON DELETE SET NULL,
    arquivada_em timestamptz,
    criado_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
    criado_em timestamptz DEFAULT now() NOT NULL,
    atualizado_em timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS rotulagem_receitas_cliente_idx ON public.rotulagem_receitas (cliente_id);
CREATE INDEX IF NOT EXISTS rotulagem_receitas_atualizado_idx ON public.rotulagem_receitas (atualizado_em DESC);

CREATE TABLE IF NOT EXISTS public.rotulagem_versoes (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    receita_id uuid NOT NULL REFERENCES public.rotulagem_receitas(id) ON DELETE RESTRICT,
    numero integer NOT NULL CHECK (numero >= 1),
    -- Revisão da receita que gerou a versão (protege contra duplo clique).
    revisao_da_receita integer NOT NULL,
    snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
    versao_do_catalogo text NOT NULL,
    pdf_caminho text NOT NULL,
    pdf_sha256 text NOT NULL CHECK (pdf_sha256 ~ '^[0-9a-f]{64}$'),
    pdf_bytes integer NOT NULL CHECK (pdf_bytes > 0),
    situacao text DEFAULT 'emitida' NOT NULL CHECK (situacao IN ('emitida', 'substituida', 'revogada')),
    motivo_da_situacao text CHECK (motivo_da_situacao IS NULL OR char_length(motivo_da_situacao) <= 1000),
    situacao_alterada_em timestamptz,
    situacao_alterada_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
    finalizada_por uuid REFERENCES public.users(id) ON DELETE SET NULL,
    finalizada_em timestamptz DEFAULT now() NOT NULL,
    UNIQUE (receita_id, numero),
    UNIQUE (receita_id, revisao_da_receita)
);

-- Versão finalizada não muda: só a situação (e quem/quando/motivo).
CREATE OR REPLACE FUNCTION public.rotulagem_versao_imutavel() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Versão de rotulagem finalizada não pode ser excluída.';
  END IF;
  IF NEW.receita_id IS DISTINCT FROM OLD.receita_id
     OR NEW.numero IS DISTINCT FROM OLD.numero
     OR NEW.revisao_da_receita IS DISTINCT FROM OLD.revisao_da_receita
     OR NEW.snapshot IS DISTINCT FROM OLD.snapshot
     OR NEW.versao_do_catalogo IS DISTINCT FROM OLD.versao_do_catalogo
     OR NEW.pdf_caminho IS DISTINCT FROM OLD.pdf_caminho
     OR NEW.pdf_sha256 IS DISTINCT FROM OLD.pdf_sha256
     OR NEW.pdf_bytes IS DISTINCT FROM OLD.pdf_bytes
     OR NEW.finalizada_por IS DISTINCT FROM OLD.finalizada_por
     OR NEW.finalizada_em IS DISTINCT FROM OLD.finalizada_em THEN
    RAISE EXCEPTION 'Versão de rotulagem finalizada é imutável (só a situação pode mudar).';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS rotulagem_versao_imutavel ON public.rotulagem_versoes;
CREATE TRIGGER rotulagem_versao_imutavel
    BEFORE UPDATE OR DELETE ON public.rotulagem_versoes
    FOR EACH ROW EXECUTE FUNCTION public.rotulagem_versao_imutavel();
