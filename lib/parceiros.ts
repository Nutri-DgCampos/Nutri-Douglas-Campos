// Parceiros no WhatsApp (SPEC 08/12/2026): mensagem aprovada e link a partir
// do telefone cadastrado do parceiro. O aluno revisa e envia no WhatsApp.

import { linkWhatsApp, normalizarTelefoneWhatsApp } from "./whatsapp.ts";

export const MENSAGEM_AO_PARCEIRO =
  "Olá! Sou paciente do nutricionista Douglas Campos. Encontrei seu contato na área de Parceiros do Solução Fit DLC e gostaria de saber mais sobre os benefícios disponíveis para pacientes. Pode me passar mais informações?";

// Link do WhatsApp do parceiro, ou null quando o telefone é ausente/inválido
// (sem link e sem evento).
export function linkDoParceiro(contato: string | null | undefined) {
  const numero = normalizarTelefoneWhatsApp(contato);
  return numero ? linkWhatsApp(numero, MENSAGEM_AO_PARCEIRO) : null;
}

// Mês civil "AAAA-MM" válido.
export function mesValido(mes: string | null | undefined): mes is string {
  return typeof mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes);
}
