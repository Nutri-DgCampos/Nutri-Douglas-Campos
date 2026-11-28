"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { avisar } from "@/lib/avisos";
import type { ContatoPreparado } from "@/lib/whatsapp";

// Atalho individual de WhatsApp (SPEC WhatsApp nas listas de relatórios não
// enviados, 24/11/2026). O botão abre uma janela que confere a situação no
// servidor ("endereco") e só então mostra o link pronto: a abertura do
// WhatsApp é sempre um clique do profissional num link de verdade (sem
// pop-up bloqueado). Nada é enviado nem marcado como enviado aqui.
// Fica fora de qualquer <Link> da linha.
export default function AtalhoWhatsApp({ nome, endereco }: { nome: string; endereco: string }) {
  const [aberta, setAberta] = useState(false);
  const [contato, setContato] = useState<ContatoPreparado | null>(null);
  const [erro, setErro] = useState(false);
  const texto = useRef<HTMLTextAreaElement>(null);
  const pedido = useRef(0);

  function abrir() {
    // Cada abertura confere de novo: a lista pode estar desatualizada.
    setContato(null);
    setErro(false);
    setAberta(true);
    // Só a resposta da abertura mais recente vale.
    const id = ++pedido.current;
    fetch(endereco, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((c: ContatoPreparado) => id === pedido.current && setContato(c))
      .catch(() => id === pedido.current && setErro(true));
  }

  async function copiar(mensagem: string) {
    try {
      await navigator.clipboard.writeText(mensagem);
      avisar("Mensagem copiada.", "success");
    } catch {
      texto.current?.focus();
      texto.current?.select();
      avisar("Não foi possível copiar. A mensagem está selecionada: copie manualmente.", "warn");
    }
  }

  return (
    <>
      <Button
        type="button"
        icon="pi pi-whatsapp"
        label="Abrir WhatsApp"
        aria-label={`Abrir WhatsApp de ${nome}`}
        severity="success"
        outlined
        size="small"
        className="shrink-0"
        onClick={abrir}
      />
      {aberta ? (
        <Dialog header={`WhatsApp de ${nome}`} visible onHide={() => setAberta(false)} className="w-[min(34rem,calc(100vw-1rem))]">
          {erro ? (
            <p className="text-red-700">Não foi possível preparar a mensagem. Tente de novo.</p>
          ) : !contato ? (
            <p className="text-gray-500">Conferindo a situação…</p>
          ) : contato.estado === "nao_aplicavel" ? (
            <p className="rounded-lg bg-primary-50 p-3 text-sm text-gray-800" role="status">
              <i className="pi pi-info-circle mr-1" aria-hidden />
              {contato.motivo}
            </p>
          ) : (
            <div className="space-y-3">
              {contato.estado === "sem_telefone" ? (
                <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="status">
                  <i className="pi pi-exclamation-triangle mr-1" aria-hidden />
                  Telefone ausente ou inválido no cadastro: não é possível abrir a conversa.
                  {contato.fichaUrl ? null : " Peça à clínica para cadastrar ou corrigir o telefone."}
                </p>
              ) : (
                <p className="text-sm text-gray-600">Revise a mensagem e envie pelo WhatsApp. Abrir a conversa não marca nada como enviado.</p>
              )}
              <textarea
                ref={texto}
                aria-label={`Mensagem para ${nome}`}
                readOnly
                value={contato.mensagem}
                rows={6}
                className="w-full rounded-lg border border-gray-300 bg-gray-50 p-2 text-sm text-gray-800"
                onFocus={(e) => e.target.select()}
              />
              <div className="flex flex-wrap gap-2">
                {contato.estado === "pronto" ? (
                  <a
                    href={contato.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-button p-button-success p-button-sm no-underline"
                    aria-label={`Abrir conversa de ${nome} no WhatsApp`}
                  >
                    <i className="pi pi-whatsapp mr-2" aria-hidden />
                    Abrir conversa no WhatsApp
                  </a>
                ) : contato.fichaUrl ? (
                  <Link href={contato.fichaUrl} className="p-button p-button-warning p-button-sm no-underline">
                    <i className="pi pi-user-edit mr-2" aria-hidden />
                    Cadastrar/corrigir telefone
                  </Link>
                ) : null}
                <Button type="button" icon="pi pi-copy" label="Copiar mensagem" size="small" outlined onClick={() => copiar(contato.mensagem)} />
              </div>
            </div>
          )}
        </Dialog>
      ) : null}
    </>
  );
}
