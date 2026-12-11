-- Cliques nos telefones dos parceiros (SPEC 08/12/2026, Parceiros no
-- WhatsApp). Um registro por acionamento real: o id é gerado no aparelho a
-- cada toque, então reenviar a mesma requisição não duplica, e cada novo
-- toque conta (inclusive repetido). Mede cliques, não mensagens enviadas.
--
-- O histórico fica: excluir o parceiro ou o paciente não apaga a contagem
-- dos meses (as chaves viram nulas). A apuração mensal usa a hora do
-- servidor (clicado_em) no fuso America/Sao_Paulo.

CREATE TABLE IF NOT EXISTS public.parceiros_cliques (
    id uuid NOT NULL,
    parceiro_id uuid,
    patient_id uuid,
    clicado_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT parceiros_cliques_pkey PRIMARY KEY (id),
    CONSTRAINT parceiros_cliques_parceiro_fkey FOREIGN KEY (parceiro_id) REFERENCES public.parceiros(id) ON DELETE SET NULL,
    CONSTRAINT parceiros_cliques_patient_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_parceiros_cliques_mes ON public.parceiros_cliques USING btree (clicado_em);
