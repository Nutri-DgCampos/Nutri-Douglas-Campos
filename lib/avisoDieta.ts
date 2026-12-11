// Aviso de dieta disponível pelo WhatsApp (SPEC 05/12/2026): texto padrão
// da mensagem. O envio é sempre do nutricionista, no próprio WhatsApp.
//
// Três versões, pelo estado real do acesso (não por ser primeira dieta ou
// renovação):
// - "provisoria": senha provisória conferida pelo servidor (o nutricionista
//   digita; nada é gravado);
// - "propria": o paciente já trocou a senha provisória;
// - "recuperar": senha provisória que não se pode obter: "Esqueci minha senha".
// Todas recomendam instalar o aplicativo e ativar as notificações.

import { primeiroNome } from "./whatsapp.ts";

// Versão do texto padrão, registrada com a confirmação (o texto em si, que
// pode ter a senha, não é gravado).
export const MODELO_DO_AVISO = "dieta-disponivel-v2";

export const ENDERECO_DO_APLICATIVO = "https://www.nutridgcampos.com";

// Tutoriais de instalação do aplicativo (SPEC 10/12/2026), só na mensagem
// de dieta disponível.
export const TUTORIAIS_DE_INSTALACAO = [
  "Para ver como instalar o aplicativo, escolha o tutorial do seu celular:",
  "",
  "📱 iPhone: https://www.youtube.com/shorts/kKF0s6JTFbY",
  "📱 Android: https://www.youtube.com/shorts/1OZ7svrFEnY",
];

export type AcessoNaMensagem =
  | { tipo: "provisoria"; senha: string }
  | { tipo: "propria" }
  | { tipo: "recuperar" };

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function emailValido(email: string | null | undefined) {
  return typeof email === "string" && email.length <= 254 && EMAIL_VALIDO.test(email.trim());
}

export function mensagemDeDietaDisponivel(dados: { nome: string; email: string; acesso: AcessoNaMensagem }) {
  const nome = primeiroNome(dados.nome);
  if (!nome) throw new Error("Nome do paciente ausente.");
  if (!emailValido(dados.email)) throw new Error("E-mail de acesso inválido.");
  if (dados.acesso.tipo === "provisoria" && !dados.acesso.senha) throw new Error("Senha provisória ausente.");

  const senha =
    dados.acesso.tipo === "provisoria"
      ? [`Senha provisória: ${dados.acesso.senha}`, "", "No primeiro acesso, troque a senha provisória por uma de sua preferência."]
      : dados.acesso.tipo === "propria"
        ? ["Senha: utilize a senha que você já cadastrou. Se não lembrar, toque em “Esqueci minha senha” na tela de entrada."]
        : ["Para definir ou recuperar sua senha, toque em “Esqueci minha senha” na tela de entrada e siga as instruções."];

  return [
    `Olá, ${nome}! Tudo bem? 😊`,
    "",
    "Sua nova dieta já está disponível no aplicativo!",
    "",
    `Acesse ${ENDERECO_DO_APLICATIVO} e entre com seus dados:`,
    "",
    `E-mail: ${dados.email.trim()}`,
    ...senha,
    "",
    "Confira as refeições, quantidades e orientações que preparei para você.",
    "",
    "Para melhorar sua experiência e facilitar o acompanhamento, recomendo instalar o aplicativo no celular e ativar as notificações. Assim, você poderá receber os lembretes dos relatórios e os avisos de novas orientações. Ao acessar, siga as instruções do aplicativo para concluir essas configurações.",
    "",
    // Tutoriais de instalação (SPEC 10/12/2026): iPhone antes de Android.
    ...TUTORIAIS_DE_INSTALACAO,
    "",
    "Se tiver alguma dúvida, estou à disposição!",
    "",
    "Mais que uma dieta, um estilo de vida!",
  ].join("\n");
}
