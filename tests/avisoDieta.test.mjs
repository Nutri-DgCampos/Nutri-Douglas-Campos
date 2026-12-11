// Aviso de dieta disponível pelo WhatsApp (SPEC 05/12/2026): texto padrão
// nas três versões do acesso e link wa.me.
import assert from "node:assert/strict";
import { test } from "node:test";
import { emailValido, mensagemDeDietaDisponivel } from "../lib/avisoDieta.ts";
import { linkWhatsApp, normalizarTelefoneWhatsApp } from "../lib/whatsapp.ts";

const FINAL = [
  "Confira as refeições, quantidades e orientações que preparei para você.",
  "",
  "Para melhorar sua experiência e facilitar o acompanhamento, recomendo instalar o aplicativo no celular e ativar as notificações. Assim, você poderá receber os lembretes dos relatórios e os avisos de novas orientações. Ao acessar, siga as instruções do aplicativo para concluir essas configurações.",
  "",
  // Tutoriais (SPEC 10/12/2026): bloco aprovado, iPhone antes de Android.
  "Para ver como instalar o aplicativo, escolha o tutorial do seu celular:",
  "",
  "📱 iPhone: https://www.youtube.com/shorts/kKF0s6JTFbY",
  "📱 Android: https://www.youtube.com/shorts/1OZ7svrFEnY",
  "",
  "Se tiver alguma dúvida, estou à disposição!",
  "",
  "Mais que uma dieta, um estilo de vida!",
].join("\n");

const INICIO = (nome, email) =>
  [`Olá, ${nome}! Tudo bem? 😊`, "", "Sua nova dieta já está disponível no aplicativo!", "", "Acesse https://www.nutridgcampos.com e entre com seus dados:", "", `E-mail: ${email}`].join("\n");

test("4.1: senha provisória conferida", () => {
  const m = mensagemDeDietaDisponivel({ nome: "Maria Clara Souza", email: "maria@exemplo.com", acesso: { tipo: "provisoria", senha: "abc&123+" } });
  assert.equal(
    m,
    `${INICIO("Maria", "maria@exemplo.com")}\nSenha provisória: abc&123+\n\nNo primeiro acesso, troque a senha provisória por uma de sua preferência.\n\n${FINAL}`
  );
});

test("4.2: senha própria", () => {
  const m = mensagemDeDietaDisponivel({ nome: "João", email: "joao@exemplo.com", acesso: { tipo: "propria" } });
  assert.equal(
    m,
    `${INICIO("João", "joao@exemplo.com")}\nSenha: utilize a senha que você já cadastrou. Se não lembrar, toque em “Esqueci minha senha” na tela de entrada.\n\n${FINAL}`
  );
  assert.ok(!m.includes("provisória"));
});

test("4.3: senha provisória indisponível usa Esqueci minha senha", () => {
  const m = mensagemDeDietaDisponivel({ nome: "Ana", email: "ana@exemplo.com", acesso: { tipo: "recuperar" } });
  assert.equal(
    m,
    `${INICIO("Ana", "ana@exemplo.com")}\nPara definir ou recuperar sua senha, toque em “Esqueci minha senha” na tela de entrada e siga as instruções.\n\n${FINAL}`
  );
});

test("todas as versões recomendam instalar e ativar notificações, com os tutoriais no lugar aprovado", () => {
  for (const acesso of [{ tipo: "provisoria", senha: "x1" }, { tipo: "propria" }, { tipo: "recuperar" }]) {
    const m = mensagemDeDietaDisponivel({ nome: "Ana", email: "ana@exemplo.com", acesso });
    assert.match(m, /instalar o aplicativo no celular e ativar as notificações/);
    const config = m.indexOf("concluir essas configurações.");
    const iphone = m.indexOf("📱 iPhone: https://www.youtube.com/shorts/kKF0s6JTFbY");
    const android = m.indexOf("📱 Android: https://www.youtube.com/shorts/1OZ7svrFEnY");
    const duvida = m.indexOf("Se tiver alguma dúvida");
    assert.ok(config < iphone && iphone < android && android < duvida);
    assert.ok(m.includes("configurações.\n\nPara ver como instalar") && m.includes("1OZ7svrFEnY\n\nSe tiver"));
    assert.ok(m.endsWith("Mais que uma dieta, um estilo de vida!"));
  }
});

test("não monta mensagem com campos vazios ou inválidos", () => {
  assert.throws(() => mensagemDeDietaDisponivel({ nome: "", email: "a@b.com", acesso: { tipo: "propria" } }));
  assert.throws(() => mensagemDeDietaDisponivel({ nome: "Ana", email: "sem-arroba", acesso: { tipo: "propria" } }));
  assert.throws(() => mensagemDeDietaDisponivel({ nome: "Ana", email: "a@b.com", acesso: { tipo: "provisoria", senha: "" } }));
  assert.equal(emailValido("a@b.com"), true);
  assert.equal(emailValido("a b@c.com"), false);
});

test("link codifica acentos, quebras, emoji e caracteres do e-mail/senha", () => {
  const m = mensagemDeDietaDisponivel({ nome: "Zé", email: "ze+dieta@exemplo.com", acesso: { tipo: "provisoria", senha: "a&b?c#1" } });
  const numero = normalizarTelefoneWhatsApp("(14) 99999-0000");
  assert.equal(numero, "5514999990000");
  const link = linkWhatsApp(numero, m);
  assert.ok(link.startsWith("https://wa.me/5514999990000?text="));
  assert.equal(decodeURIComponent(link.split("?text=")[1]), m);
  assert.ok(!link.includes(" ") && !link.includes("\n") && !link.includes("&b") && !link.includes("#"));
  // DDI já presente não duplica; internacional é preservado.
  assert.equal(normalizarTelefoneWhatsApp("+55 14 99999-0000"), "5514999990000");
  assert.equal(normalizarTelefoneWhatsApp("+351 912 345 678"), "351912345678");
  assert.equal(normalizarTelefoneWhatsApp("9999-0000"), null);
});
