-- Central de notificações do Treino (SPEC 08/12/2026): aviso ao
-- profissional quando o relatório semanal de treino fica pronto. Um aviso
-- por relatório e destinatário (dedup_key), então reprocessar o fechamento
-- da semana não duplica. Só amplia a lista de tipos (migração 039).

ALTER TABLE public.notificacoes_profissionais DROP CONSTRAINT IF EXISTS notificacoes_profissionais_tipo_check;
ALTER TABLE public.notificacoes_profissionais ADD CONSTRAINT notificacoes_profissionais_tipo_check
    CHECK (tipo = ANY (ARRAY['desconforto', 'anamnese', 'relatorio', 'exames', 'renovacao', 'renovacao_treino',
                             'pagamento_treino', 'vinculo', 'encerramento', 'encerramento_treino', 'relatorio_treino']));
