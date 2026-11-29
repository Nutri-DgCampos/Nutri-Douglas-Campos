// Planos comerciais do acompanhamento nutricional: fonte única da Home
// pública (/#planos) e de /planos (SPEC Home pública, 29/11/2026). Alterar
// nome, preço, destaque, indicação ou benefícios só aqui.

export type Plano = {
  nome: string;
  preco: string;
  destaque?: string;
  indicacao: string;
  itens: string[];
};

export const PLANOS: Plano[] = [
  {
    nome: "Plano 1",
    preco: "200",
    destaque: "Mais procurado",
    indicacao: "Para quem quer acompanhamento próximo, semana a semana.",
    itens: [
      "100% on-line",
      "Relatório de acompanhamento toda semana",
      "Alerta do relatório no aplicativo",
      "Duração de 4 semanas",
    ],
  },
  {
    nome: "Plano 2",
    preco: "150",
    indicacao: "Para quem já tem rotina de alimentação, com horários fixos.",
    itens: [
      "100% on-line",
      "Relatório de acompanhamento a cada 15 dias",
      "Duração de 4 semanas",
    ],
  },
  {
    nome: "Plano 3",
    preco: "100",
    indicacao: "Para quem já está habituado a seguir dietas.",
    itens: [
      "100% on-line",
      "Relatório de acompanhamento a cada 30 dias",
      "Duração de 4 semanas",
    ],
  },
  {
    nome: "Plano 4",
    preco: "260",
    destaque: "Presencial",
    indicacao:
      "Para quem tem muitas dúvidas ou incertezas, ou deseja fazer a avaliação física.",
    itens: [
      "Avaliação física presencial: percentual de gordura, perimetria e peso",
      "Mais 3 semanas de acompanhamento on-line",
      "Relatório de acompanhamento toda semana",
      "Alerta do relatório no aplicativo",
      "Duração de 4 semanas",
    ],
  },
];

// Mensagem preparada para o WhatsApp (nunca enviada automaticamente).
export function mensagemDeInteresse(plano: string | null, indicacao = "") {
  return [
    `Olá, Douglas! Tenho interesse no acompanhamento nutricional${plano ? ` (${plano})` : ""}.`,
    indicacao.trim() && `Fui indicado(a) por: ${indicacao.trim()}.`,
  ]
    .filter(Boolean)
    .join("\n");
}
