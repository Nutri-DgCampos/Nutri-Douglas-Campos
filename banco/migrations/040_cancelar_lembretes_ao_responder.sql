-- SPEC Quatro lembretes push do relatório nutricional (24/11/2026).
--
-- Quando o relatório de uma semana é gravado (envio efetivo, na mesma
-- transação), os lembretes ainda pendentes daquele ciclo e daquela semana
-- são cancelados: as quatro oportunidades (segunda 09h e 18h, terça 09h e
-- 18h), com as chaves antigas e as novas. Não toca em lembretes já enviados,
-- em processamento (o processador confere de novo antes do push), de outra
-- semana ou ciclo, nem em outros avisos do paciente.
--
-- A fila continua a mesma (notification_queue, tipo lembrete_relatorio); não
-- há tabela nova nem mudança de restrição.
--
-- Reversão:
--   drop trigger cancelar_lembretes_ao_responder on public.patient_reports;
--   drop function public.cancelar_lembretes_ao_responder;

CREATE OR REPLACE FUNCTION public.cancelar_lembretes_ao_responder() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NEW.cycle_id IS NULL OR NEW.scheduled_week_start IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE public.notification_queue
     SET status = 'cancelada',
         last_error = 'Relatório da semana enviado.',
         processing_started_at = NULL
   WHERE notification_type = 'lembrete_relatorio'
     AND status = 'pendente'
     AND reference_id = NEW.cycle_id
     AND dedup_key IN (
       'relatorio:' || NEW.cycle_id || ':' || to_char(NEW.scheduled_week_start, 'YYYY-MM-DD') || ':segunda',
       'relatorio:' || NEW.cycle_id || ':' || to_char(NEW.scheduled_week_start, 'YYYY-MM-DD') || ':segunda_18',
       'relatorio:' || NEW.cycle_id || ':' || to_char(NEW.scheduled_week_start, 'YYYY-MM-DD') || ':terca_09',
       'relatorio:' || NEW.cycle_id || ':' || to_char(NEW.scheduled_week_start, 'YYYY-MM-DD') || ':terca'
     );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS cancelar_lembretes_ao_responder ON public.patient_reports;
CREATE TRIGGER cancelar_lembretes_ao_responder AFTER INSERT ON public.patient_reports
    FOR EACH ROW EXECUTE FUNCTION public.cancelar_lembretes_ao_responder();
