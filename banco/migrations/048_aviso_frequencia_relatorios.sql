-- Frequência dos relatórios (SPEC 09/12/2026): aviso ao nutricionista
-- quando o paciente efetivamente troca a frequência (Semanal, Quinzenal,
-- Mensal) no pedido de renovação. Só amplia a lista de tipos (migração 046).

ALTER TABLE public.notificacoes_profissionais DROP CONSTRAINT IF EXISTS notificacoes_profissionais_tipo_check;
ALTER TABLE public.notificacoes_profissionais ADD CONSTRAINT notificacoes_profissionais_tipo_check
    CHECK (tipo = ANY (ARRAY['desconforto', 'anamnese', 'relatorio', 'exames', 'renovacao', 'renovacao_treino',
                             'pagamento_treino', 'vinculo', 'encerramento', 'encerramento_treino', 'relatorio_treino',
                             'frequencia']));
