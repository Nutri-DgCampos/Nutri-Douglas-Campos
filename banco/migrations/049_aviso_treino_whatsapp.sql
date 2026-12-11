-- Aviso de treino disponível pelo WhatsApp (SPEC 08/12/2026), no padrão do
-- aviso de dieta (migração 045).
--
-- Um aviso por versão publicada (treino_prescricoes publicada, de qualquer
-- modalidade). Publicar cria o aviso "pendente"; abrir o WhatsApp passa a
-- "aguardando_confirmacao"; só a confirmação do profissional conclui. Nova
-- versão do mesmo programa marca o aviso ainda não confirmado da anterior
-- como "substituido". Senha e texto com credenciais nunca são gravados.
-- Sem carga retroativa.

CREATE TABLE IF NOT EXISTS public.treino_avisos_whatsapp (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    patient_id uuid NOT NULL,
    prescricao_id uuid NOT NULL,
    programa_id uuid,
    modalidade text NOT NULL,
    versao integer NOT NULL,
    profissional_id uuid,
    estado text DEFAULT 'pendente' NOT NULL,
    canal text DEFAULT 'whatsapp' NOT NULL,
    modelo_mensagem text,
    aberto_em timestamp with time zone,
    aberto_por uuid,
    confirmado_em timestamp with time zone,
    confirmado_por uuid,
    substituido_por uuid,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT treino_avisos_whatsapp_pkey PRIMARY KEY (id),
    CONSTRAINT treino_avisos_whatsapp_prescricao_unica UNIQUE (prescricao_id),
    CONSTRAINT treino_avisos_whatsapp_patient_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id) ON DELETE CASCADE,
    CONSTRAINT treino_avisos_whatsapp_prescricao_fkey FOREIGN KEY (prescricao_id) REFERENCES public.treino_prescricoes(id) ON DELETE CASCADE,
    CONSTRAINT treino_avisos_whatsapp_profissional_fkey FOREIGN KEY (profissional_id) REFERENCES public.users(id) ON DELETE SET NULL,
    CONSTRAINT treino_avisos_whatsapp_aberto_por_fkey FOREIGN KEY (aberto_por) REFERENCES public.users(id) ON DELETE SET NULL,
    CONSTRAINT treino_avisos_whatsapp_confirmado_por_fkey FOREIGN KEY (confirmado_por) REFERENCES public.users(id) ON DELETE SET NULL,
    CONSTRAINT treino_avisos_whatsapp_substituido_fkey FOREIGN KEY (substituido_por) REFERENCES public.treino_avisos_whatsapp(id) ON DELETE SET NULL,
    CONSTRAINT treino_avisos_whatsapp_modalidade_check CHECK (modalidade = ANY (ARRAY['musculacao', 'corrida', 'ciclismo'])),
    CONSTRAINT treino_avisos_whatsapp_estado_check CHECK (estado = ANY (ARRAY['pendente', 'aguardando_confirmacao', 'confirmado', 'substituido'])),
    CONSTRAINT treino_avisos_whatsapp_canal_check CHECK (canal = 'whatsapp'),
    CONSTRAINT treino_avisos_whatsapp_confirmado_check CHECK (estado <> 'confirmado' OR (confirmado_em IS NOT NULL AND confirmado_por IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_treino_avisos_whatsapp_programa ON public.treino_avisos_whatsapp USING btree (programa_id, versao DESC);
