import { redirect } from "next/navigation";
import { redirecionarAoLogin } from "@/lib/servidor/login";
import { NavegacaoNutri } from "@/components/Navegacao";
import { obterContexto } from "@/lib/servidor/sessao";
import { PAPEL_EDUCADOR } from "@/lib/servidor/treinoAcesso";

// Área do nutricionista. Quem pode entrar é decidido no servidor, antes de
// qualquer conteúdo aparecer: o paciente vai direto para a área dele (o
// aplicativo instalado abre em "/", que é a tela inicial do nutricionista).
export default async function NutricionistaLayout({ children }: { children: React.ReactNode }) {
  const contexto = await obterContexto({ permitirSenhaProvisoria: true });

  if (!contexto) return redirecionarAoLogin();
  if (contexto.deveTrocarSenha) redirect("/trocar-senha");
  if (contexto.pacienteId) redirect("/area-paciente");
  // Educador físico: só o Módulo de Treino.
  if (contexto.papel === PAPEL_EDUCADOR) redirect("/treino/inicio");

  return (
    <div className="estrutura-nutri">
      <NavegacaoNutri />
      <div className="estrutura-nutri__conteudo">{children}</div>
    </div>
  );
}
