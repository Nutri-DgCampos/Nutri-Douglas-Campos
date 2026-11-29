import { redirect } from "next/navigation";
import InicioDoEducador from "@/components/inicio/InicioDoEducador";
import { obterPool } from "@/lib/servidor/banco";
import { obterContexto } from "@/lib/servidor/sessao";
import { profissionalDeTreino } from "@/lib/servidor/treinoAcesso";

// Início do educador físico. O layout do Treino já exige sessão e conta
// profissional ativa; aqui só o educador fica (o administrador tem o início
// da Nutrição). O nome é o da sessão atual; sem ele, só "Olá".
export default async function Pagina() {
  const contexto = await obterContexto({ permitirSenhaProvisoria: true });
  const profissional = contexto ? await profissionalDeTreino(contexto) : null;
  if (!profissional) redirect("/login");
  if (profissional.admin) redirect("/inicio");
  const r = await obterPool()
    .query<{ nome: string }>("select nome from public.educadores_fisicos where usuario_id = $1", [profissional.usuarioId])
    .catch(() => null);
  const primeiroNome = r?.rows[0]?.nome?.trim().split(/\s+/)[0] || null;
  return <InicioDoEducador primeiroNome={primeiroNome} />;
}
