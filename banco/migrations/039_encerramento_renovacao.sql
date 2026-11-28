-- SPEC Fluxo de renovação e encerramento da Nutrição e do Treino (24/11/2026).
--
-- Nutrição: antes do último relatório do ciclo, o paciente informa se deseja
-- renovar (nutricao_encerramentos, uma decisão por ciclo). A intenção é
-- salva ao escolher; o envio do último relatório conclui a decisão, na mesma
-- transação: se for "renovar", cria (ou associa) um único pedido em
-- renewal_requests; se for "não renovar", avisa os nutricionistas. Sem
-- decisão, o último relatório é recusado (validação no servidor).
--
-- Treino: formulário de encerramento por contrato (treino_encerramentos), com
-- observações livres e a decisão, enviados juntos. O aviso vai só para o
-- profissional do contrato.
--
-- Nada aqui renova, cobra, cancela ou altera vigência; "sem resposta" é a
-- ausência de linha, nunca "não renovar". Migração só acrescenta.
--
-- Reversão:
--   drop trigger nutricao_concluir_encerramento on public.patient_reports;
--   drop function public.nutricao_concluir_encerramento, public.nutricao_relatorio_permitido,
--     public.nutricao_ultima_semana, public.nutricao_ultima_semana_de;
--   drop table public.treino_encerramentos, public.nutricao_encerramentos;
--   restaurar o CHECK de notificacoes_profissionais.tipo (migração 037).

CREATE TABLE IF NOT EXISTS public.nutricao_encerramentos (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    patient_id uuid NOT NULL,
    cycle_id uuid NOT NULL,
    decisao text NOT NULL,
    -- Preenchidos quando o último relatório é enviado.
    relatorio_id uuid,
    renewal_request_id uuid,
    enviado_em timestamp with time zone,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    atualizado_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT nutricao_encerramentos_pkey PRIMARY KEY (id),
    CONSTRAINT nutricao_encerramentos_ciclo_unico UNIQUE (cycle_id),
    CONSTRAINT nutricao_encerramentos_patient_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id) ON DELETE CASCADE,
    CONSTRAINT nutricao_encerramentos_cycle_fkey FOREIGN KEY (cycle_id) REFERENCES public.diet_cycles(id) ON DELETE CASCADE,
    CONSTRAINT nutricao_encerramentos_relatorio_fkey FOREIGN KEY (relatorio_id) REFERENCES public.patient_reports(id) ON DELETE SET NULL,
    CONSTRAINT nutricao_encerramentos_pedido_fkey FOREIGN KEY (renewal_request_id) REFERENCES public.renewal_requests(id) ON DELETE SET NULL,
    CONSTRAINT nutricao_encerramentos_decisao_check CHECK (decisao = ANY (ARRAY['renovar', 'nao_renovar']))
);

CREATE INDEX IF NOT EXISTS idx_nutricao_encerramentos_paciente ON public.nutricao_encerramentos (patient_id, criado_em DESC);

CREATE TABLE IF NOT EXISTS public.treino_encerramentos (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    contrato_id uuid NOT NULL,
    patient_id uuid NOT NULL,
    profissional_id uuid NOT NULL,
    decisao text NOT NULL,
    -- Texto livre do aluno; null quando não informado.
    observacoes text,
    -- Pedido de renovação criado ou associado no envio ("renovar").
    treino_renovacao_id uuid,
    -- O plano do contrato foi arquivado: condições a confirmar com o profissional.
    condicoes_a_confirmar boolean DEFAULT false NOT NULL,
    enviado_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT treino_encerramentos_pkey PRIMARY KEY (id),
    CONSTRAINT treino_encerramentos_contrato_unico UNIQUE (contrato_id),
    CONSTRAINT treino_encerramentos_contrato_fkey FOREIGN KEY (contrato_id) REFERENCES public.treino_contratos(id) ON DELETE CASCADE,
    CONSTRAINT treino_encerramentos_patient_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id) ON DELETE CASCADE,
    CONSTRAINT treino_encerramentos_profissional_fkey FOREIGN KEY (profissional_id) REFERENCES public.users(id) ON DELETE CASCADE,
    CONSTRAINT treino_encerramentos_renovacao_fkey FOREIGN KEY (treino_renovacao_id) REFERENCES public.treino_renovacoes(id) ON DELETE SET NULL,
    CONSTRAINT treino_encerramentos_decisao_check CHECK (decisao = ANY (ARRAY['renovar', 'nao_renovar'])),
    CONSTRAINT treino_encerramentos_observacoes_check CHECK (observacoes IS NULL OR char_length(observacoes) <= 5000)
);

CREATE INDEX IF NOT EXISTS idx_treino_encerramentos_aluno ON public.treino_encerramentos (patient_id, profissional_id);

-- Segunda-feira do último relatório previsto do ciclo. Mesma regra de
-- segundasPrevistas em lib/cronograma.ts (conferida em teste): semanal 4,
-- quinzenal 2 e mensal 1; cadastro retroativo parte da segunda da semana do
-- cadastro, descontando as semanas já concluídas; arredonda para a segunda
-- (segunda a quinta volta, sexta a domingo avança).
CREATE OR REPLACE FUNCTION public.nutricao_ultima_semana_de(p_freq text, p_inicio date, p_retro date, p_semanas integer) RETURNS date
    LANGUAGE plpgsql IMMUTABLE
    AS $$
DECLARE
  v_freq text := lower(btrim(p_freq));
  v_intervalo integer;
  v_quantidade integer;
  v_data date;
  v_desde_segunda integer;
BEGIN
  IF v_freq = 'semanal' THEN v_intervalo := 7; v_quantidade := 4;
  ELSIF v_freq = 'quinzenal' THEN v_intervalo := 14; v_quantidade := 2;
  ELSIF v_freq = 'mensal' THEN v_intervalo := 28; v_quantidade := 1;
  ELSE RETURN NULL;
  END IF;

  IF p_retro IS NOT NULL AND coalesce(p_semanas, 0) > 0 THEN
    v_data := (p_retro - (extract(isodow FROM p_retro)::integer - 1)) + v_intervalo * v_quantidade - p_semanas * 7;
  ELSE
    v_data := p_inicio + v_intervalo * v_quantidade;
  END IF;

  v_desde_segunda := extract(isodow FROM v_data)::integer - 1;
  IF v_desde_segunda <= 3 THEN
    RETURN v_data - v_desde_segunda;
  END IF;
  RETURN v_data + (7 - v_desde_segunda);
END;
$$;

CREATE OR REPLACE FUNCTION public.nutricao_ultima_semana(p_ciclo uuid) RETURNS date
    LANGUAGE sql STABLE
    AS $$
  SELECT public.nutricao_ultima_semana_de(dc.followup_frequency, dc.start_date, dc.retroactive_registered_at,
           CASE WHEN p.retroactive_registration THEN coalesce(p.retroactive_completed_weeks, 0) ELSE 0 END)
    FROM public.diet_cycles dc
    JOIN public.patients p ON p.id = dc.patient_id
   WHERE dc.id = p_ciclo;
$$;

-- O último relatório do ciclo só é aceito com a decisão de renovação salva.
CREATE OR REPLACE FUNCTION public.nutricao_relatorio_permitido(p_ciclo uuid, p_semana date) RETURNS boolean
    LANGUAGE sql STABLE
    AS $$
  SELECT p_ciclo IS NULL
      OR p_semana IS NULL
      OR p_semana IS DISTINCT FROM public.nutricao_ultima_semana(p_ciclo)
      OR EXISTS (SELECT 1 FROM public.nutricao_encerramentos e WHERE e.cycle_id = p_ciclo AND e.enviado_em IS NULL);
$$;

-- Envio do último relatório: conclui a decisão na mesma transação.
CREATE OR REPLACE FUNCTION public.nutricao_concluir_encerramento() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  v_encerramento public.nutricao_encerramentos%ROWTYPE;
  v_pedido uuid;
  v_plano text;
BEGIN
  IF NEW.cycle_id IS NULL OR NEW.scheduled_week_start IS NULL
     OR NEW.scheduled_week_start IS DISTINCT FROM public.nutricao_ultima_semana(NEW.cycle_id) THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_encerramento FROM public.nutricao_encerramentos
   WHERE cycle_id = NEW.cycle_id FOR UPDATE;
  IF NOT FOUND OR v_encerramento.enviado_em IS NOT NULL THEN
    RETURN NEW;
  END IF;

  IF v_encerramento.decisao = 'renovar' THEN
    -- Pedido pendente do mesmo ciclo: associa, sem criar outro.
    SELECT id INTO v_pedido FROM public.renewal_requests
     WHERE patient_id = NEW.patient_id AND cycle_id = NEW.cycle_id AND status = 'pendente'
     ORDER BY created_at DESC LIMIT 1;
    IF v_pedido IS NULL THEN
      SELECT initcap(lower(btrim(followup_frequency))) INTO v_plano FROM public.diet_cycles WHERE id = NEW.cycle_id;
      INSERT INTO public.renewal_requests (patient_id, cycle_id, last_weight, requested_plan, status)
      VALUES (NEW.patient_id, NEW.cycle_id,
              coalesce(NEW.weight, (SELECT initial_weight FROM public.patients WHERE id = NEW.patient_id)),
              v_plano, 'pendente')
      RETURNING id INTO v_pedido;
      -- O gatilho aviso_renovacao avisa os nutricionistas.
    ELSE
      PERFORM public.avisar_nutricionistas(NEW.patient_id, 'encerramento', v_encerramento.id,
        'encerramento:' || v_encerramento.id,
        'Enviou o último relatório e confirmou que deseja renovar.',
        '/pacientes/' || NEW.patient_id || '/relatorio/' || NEW.id);
    END IF;
  ELSE
    PERFORM public.avisar_nutricionistas(NEW.patient_id, 'encerramento', v_encerramento.id,
      'encerramento:' || v_encerramento.id,
      'Enviou o último relatório e não deseja renovar.',
      '/pacientes/' || NEW.patient_id || '/relatorio/' || NEW.id);
  END IF;

  UPDATE public.nutricao_encerramentos
     SET relatorio_id = NEW.id, enviado_em = now(), renewal_request_id = v_pedido, atualizado_em = now()
   WHERE id = v_encerramento.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS nutricao_concluir_encerramento ON public.patient_reports;
CREATE TRIGGER nutricao_concluir_encerramento AFTER INSERT ON public.patient_reports
    FOR EACH ROW EXECUTE FUNCTION public.nutricao_concluir_encerramento();

-- Novos avisos: encerramento da Nutrição (nutricionistas) e do Treino
-- (profissional do contrato).
ALTER TABLE public.notificacoes_profissionais DROP CONSTRAINT IF EXISTS notificacoes_profissionais_tipo_check;
ALTER TABLE public.notificacoes_profissionais ADD CONSTRAINT notificacoes_profissionais_tipo_check
    CHECK (tipo = ANY (ARRAY['desconforto', 'anamnese', 'relatorio', 'exames', 'renovacao', 'renovacao_treino',
                             'pagamento_treino', 'vinculo', 'encerramento', 'encerramento_treino']));
