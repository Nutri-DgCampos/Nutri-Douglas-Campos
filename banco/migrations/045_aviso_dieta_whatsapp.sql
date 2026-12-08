-- Aviso de dieta disponível pelo WhatsApp (SPEC 05/12/2026).
--
-- Um aviso por entrega publicada (diet_deliveries), separado da publicação:
-- publicar a dieta cria o aviso "pendente"; abrir o WhatsApp passa a
-- "aguardando_confirmacao"; só a confirmação do nutricionista
-- ("envio informado pelo profissional") conclui. Não há "entregue" nem
-- "lido": o link do WhatsApp não informa isso ao sistema.
--
-- Nova publicação do mesmo paciente marca o aviso ainda não confirmado como
-- "substituido" (sem marcá-lo como enviado). A senha provisória e o texto da
-- mensagem com credenciais nunca são gravados; fica só a versão do modelo.
--
-- Sem carga retroativa: entregas anteriores à implantação não ganham aviso.

CREATE TABLE IF NOT EXISTS public.dieta_avisos_whatsapp (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    patient_id uuid NOT NULL,
    entrega_id uuid NOT NULL,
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
    CONSTRAINT dieta_avisos_whatsapp_pkey PRIMARY KEY (id),
    CONSTRAINT dieta_avisos_whatsapp_entrega_unica UNIQUE (entrega_id),
    CONSTRAINT dieta_avisos_whatsapp_patient_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id) ON DELETE CASCADE,
    CONSTRAINT dieta_avisos_whatsapp_entrega_fkey FOREIGN KEY (entrega_id) REFERENCES public.diet_deliveries(id) ON DELETE CASCADE,
    CONSTRAINT dieta_avisos_whatsapp_aberto_por_fkey FOREIGN KEY (aberto_por) REFERENCES public.users(id) ON DELETE SET NULL,
    CONSTRAINT dieta_avisos_whatsapp_confirmado_por_fkey FOREIGN KEY (confirmado_por) REFERENCES public.users(id) ON DELETE SET NULL,
    CONSTRAINT dieta_avisos_whatsapp_substituido_fkey FOREIGN KEY (substituido_por) REFERENCES public.dieta_avisos_whatsapp(id) ON DELETE SET NULL,
    CONSTRAINT dieta_avisos_whatsapp_estado_check CHECK (estado = ANY (ARRAY['pendente', 'aguardando_confirmacao', 'confirmado', 'substituido'])),
    CONSTRAINT dieta_avisos_whatsapp_canal_check CHECK (canal = 'whatsapp'),
    CONSTRAINT dieta_avisos_whatsapp_confirmado_check CHECK (estado <> 'confirmado' OR (confirmado_em IS NOT NULL AND confirmado_por IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_dieta_avisos_whatsapp_abertos
    ON public.dieta_avisos_whatsapp USING btree (patient_id)
    WHERE estado = ANY (ARRAY['pendente', 'aguardando_confirmacao']);
