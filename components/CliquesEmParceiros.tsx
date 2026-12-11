"use client";

import { useEffect, useState } from "react";

// "Cliques em parceiros neste mês" no bloco Acesso ao aplicativo (SPEC
// 08/12/2026): toques nos telefones dos parceiros no mês civil de Brasília,
// contados no servidor. Mede cliques, não mensagens enviadas. Só leitura:
// não é filtro de pacientes e consultar não muda a contagem.
export default function CliquesEmParceiros() {
  const [total, setTotal] = useState<number | null | "erro">(null);

  useEffect(() => {
    let ativo = true;
    fetch("/api/parceiros/cliques", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d) => ativo && setTotal(typeof d.total === "number" ? d.total : "erro"))
      .catch(() => ativo && setTotal("erro"));
    return () => {
      ativo = false;
    };
  }, []);

  return (
    <p className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3 text-sm text-gray-700" aria-label="Cliques em parceiros neste mês">
      <i className="pi pi-whatsapp text-primary-700" aria-hidden />
      Cliques em parceiros neste mês:
      <strong className="text-gray-900" data-total-cliques>
        {total === null ? "…" : total === "erro" ? "indisponível" : total}
      </strong>
    </p>
  );
}
