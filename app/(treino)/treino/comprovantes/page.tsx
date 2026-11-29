"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Skeleton } from "primereact/skeleton";
import BotaoVoltar from "@/components/BotaoVoltar";
import CabecalhoPagina from "@/components/CabecalhoPagina";

type Contrato = { contrato_id: string; patient_id: string; aluno: string; plano: string; comprovante_em: string | null; vencimento: string };

// Contratos do profissional com comprovante a conferir (destino do cartão do
// início). A conferência é feita nos contratos do aluno.
export default function ComprovantesAConferir() {
  const router = useRouter();
  const [lista, setLista] = useState<Contrato[] | "falha" | null>(null);

  function carregar() {
    fetch("/api/treino/comprovantes", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => setLista(d.contratos))
      .catch(() => setLista("falha"));
  }
  useEffect(() => {
    carregar();
  }, []);

  return (
    <main className="min-w-0 flex-1 p-4 lg:p-8">
      <div className="mx-auto max-w-3xl">
        <BotaoVoltar rotulo="Voltar ao início" onClick={() => router.push("/treino/inicio")} />
        <CabecalhoPagina titulo="Comprovantes a conferir" descricao="Contratos com comprovante anexado e pagamento ainda não confirmado." />
        <section className="cartao mt-6 overflow-hidden" aria-label="Comprovantes a conferir">
          {lista === null ? (
            <div className="p-4">
              <Skeleton height="3rem" />
            </div>
          ) : lista === "falha" ? (
            <div className="p-6 text-center">
              <p className="font-semibold text-gray-900">Não foi possível carregar os comprovantes.</p>
              <Button type="button" className="mt-2" label="Tentar de novo" icon="pi pi-refresh" onClick={() => { setLista(null); carregar(); }} />
            </div>
          ) : lista.length === 0 ? (
            <p className="p-6 text-center text-sm text-gray-500">Nenhum comprovante a conferir.</p>
          ) : (
            <ul className="divide-y divide-gray-200">
              {lista.map((c) => (
                <li key={c.contrato_id}>
                  <Link href={`/treino/alunos/${c.patient_id}#contratos`} className="flex items-center gap-3 px-4 py-3 hover:bg-primary-50">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-gray-900">{c.aluno}</span>
                      <span className="block text-sm text-gray-500">
                        {c.plano} · vence em {c.vencimento.split("-").reverse().join("/")}
                        {c.comprovante_em ? ` · comprovante enviado em ${new Date(c.comprovante_em).toLocaleDateString("pt-BR")}` : ""}
                      </span>
                    </span>
                    <i className="pi pi-chevron-right text-gray-400" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
