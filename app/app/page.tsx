import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { obterContexto } from "@/lib/servidor/sessao";
import { PAPEL_EDUCADOR } from "@/lib/servidor/treinoAcesso";

// Entrada do aplicativo (SPEC Home pública, 29/11/2026): start_url do PWA,
// "Já sou paciente" e destino padrão depois do login. Decide no servidor,
// pela sessão; nunca leva à Home pública. Cada destino confere de novo o
// acesso (troca de senha, conta desativada, permissões).
export const metadata: Metadata = { robots: { index: false } };

export default async function EntradaDoAplicativo() {
  const contexto = await obterContexto({ permitirSenhaProvisoria: true });
  if (!contexto) redirect("/login");
  if (contexto.deveTrocarSenha) redirect("/trocar-senha");
  if (contexto.pacienteId) redirect("/area-paciente");
  if (contexto.papel === PAPEL_EDUCADOR) redirect("/treino/inicio");
  redirect("/inicio");
}
