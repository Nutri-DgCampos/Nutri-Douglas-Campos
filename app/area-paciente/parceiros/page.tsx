"use client";

import { useEffect, useState } from "react";
import { Skeleton } from "primereact/skeleton";
import CabecalhoPagina from "@/components/CabecalhoPagina";
import { api } from "@/lib/api";
import { linkDoParceiro } from "@/lib/parceiros";

type Parceiro = {
  id: string;
  nome: string;
  contato: string | null;
  descricao: string | null;
};

// Registra o toque no telefone (SPEC 08/12/2026). Um id por acionamento:
// a nova tentativa técnica reenvia o mesmo id e não duplica. Não segura a
// abertura do WhatsApp.
function registrarClique(parceiroId: string) {
  const corpo = JSON.stringify({ id: crypto.randomUUID(), parceiroId });
  const enviar = () =>
    fetch("/api/parceiros/cliques", { method: "POST", headers: { "Content-Type": "application/json" }, body: corpo, keepalive: true });
  enviar()
    .then((r) => (r.status >= 500 ? enviar() : r))
    .catch(() => enviar().catch(() => undefined));
}

// Telefone do parceiro: link para o WhatsApp com a mensagem aprovada (o
// aluno revisa e envia). Telefone inválido fica só como texto, sem evento.
function Contato({ parceiro }: { parceiro: Parceiro }) {
  const link = linkDoParceiro(parceiro.contato);
  const conteudo = (
    <>
      <i className={`pi ${link ? "pi-whatsapp" : "pi-phone"}`} aria-hidden />
      {parceiro.contato}
    </>
  );
  if (!link) return <p className="mt-1 flex items-center gap-2 text-sm font-medium text-gray-700">{conteudo}</p>;
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => registrarClique(parceiro.id)}
      aria-label={`Conversar com ${parceiro.nome} pelo WhatsApp: ${parceiro.contato}`}
      className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-semibold text-primary-800 underline decoration-primary-300 underline-offset-4 hover:text-primary-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600"
    >
      {conteudo}
    </a>
  );
}

// Parceiros cadastrados pelo nutricionista.
export default function ParceirosPacientePage() {
  const [parceiros, setParceiros] = useState<Parceiro[]>([]);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    api
      .from("parceiros")
      .select("id, nome, contato, descricao")
      .order("nome", { ascending: true })
      .then(({ data, error }) => {
        if (error) console.error("Erro ao carregar parceiros:", error);
        setParceiros(data ?? []);
        setCarregando(false);
      });
  }, []);

  return (
    <main className="px-4 pb-6 pt-[calc(1.25rem+env(safe-area-inset-top))] sm:px-6">
      <div className="mx-auto max-w-md">
        <CabecalhoPagina
          titulo="Parceiros"
          descricao="Benefícios e contatos indicados pelo seu nutricionista."
        />

        {carregando ? (
          <div className="mt-6 space-y-3">
            <Skeleton height="6rem" borderRadius="16px" />
            <Skeleton height="6rem" borderRadius="16px" />
          </div>
        ) : parceiros.length === 0 ? (
          <div className="cartao mt-6 p-6 text-center">
            <i className="pi pi-briefcase text-3xl text-gray-400" aria-hidden />
            <p className="mt-3 font-semibold text-gray-900">Em breve, novos parceiros.</p>
            <p className="mt-1 text-sm text-gray-500">
              Você terá acesso a benefícios e condições especiais oferecidos
              pelos nossos parceiros.
            </p>
          </div>
        ) : (
          <ul className="mt-6 space-y-3">
            {parceiros.map((parceiro) => (
              <li key={parceiro.id} className="cartao p-5">
                <h2 className="text-lg font-bold text-gray-900">{parceiro.nome}</h2>

                {parceiro.contato ? <Contato parceiro={parceiro} /> : null}

                {parceiro.descricao && (
                  <p className="mt-2 whitespace-pre-line text-sm text-gray-600">
                    {parceiro.descricao}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
