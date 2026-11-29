"use client";

import { useState } from "react";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { linkWhatsApp } from "@/lib/contato";
import { mensagemDeInteresse } from "@/lib/planos";

// Fluxo de interesse (Home e /planos): indicação opcional, prévia da
// mensagem e abertura do WhatsApp com o texto preparado. Não envia nada
// sozinho e não cria cadastro.
export default function ConversaDeInteresse({ visivel, plano, onFechar }: { visivel: boolean; plano: string | null; onFechar: () => void }) {
  const [indicacao, setIndicacao] = useState("");
  const mensagem = mensagemDeInteresse(plano, indicacao);

  return (
    <Dialog header="Falar com o nutricionista" visible={visivel} onHide={onFechar} className="w-[30rem]" breakpoints={{ "640px": "calc(100vw - 2rem)" }}>
      <label htmlFor="indicacao" className="mb-2 block text-sm font-semibold text-gray-700">
        Foi indicação de alguém? (opcional)
      </label>
      <InputText
        id="indicacao"
        value={indicacao}
        onChange={(e) => setIndicacao(e.target.value)}
        placeholder="Nome de quem indicou"
        maxLength={100}
        className="w-full"
      />

      <p className="mb-2 mt-5 text-sm font-semibold text-gray-700">Mensagem que será enviada</p>
      <p className="whitespace-pre-line rounded-xl bg-primary-50 p-4 text-sm text-gray-800">{mensagem}</p>

      <Button
        type="button"
        label="Enviar mensagem ao nutricionista"
        icon="pi pi-whatsapp"
        className="mt-5 w-full"
        onClick={() => window.open(linkWhatsApp(mensagem), "_blank", "noopener,noreferrer")}
      />
    </Dialog>
  );
}
