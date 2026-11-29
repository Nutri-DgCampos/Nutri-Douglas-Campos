import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
const [arquivo, pagina, escala, saida] = process.argv.slice(2);
const raiz = path.resolve("node_modules/pdfjs-dist/legacy/build");
const nav = await chromium.launch({ channel: "msedge", headless: true });
const p = await nav.newPage();
await p.route("http://render.local/**", (r) => {
  const nome = new URL(r.request().url()).pathname.slice(1);
  if (nome === "index.html") return r.fulfill({ contentType: "text/html", body: `<canvas id="c"></canvas><script type="module">
import * as pdfjs from "/pdf.mjs"; pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
const doc = await pdfjs.getDocument("/doc.pdf").promise; const pg = await doc.getPage(${pagina});
const vp = pg.getViewport({ scale: ${escala} }); const c = document.getElementById("c"); c.width = vp.width; c.height = vp.height;
await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise; document.title = "pronto";</script>` });
  if (nome === "doc.pdf") return r.fulfill({ contentType: "application/pdf", body: fs.readFileSync(arquivo) });
  return r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(path.join(raiz, nome)) });
});
await p.goto("http://render.local/index.html");
await p.waitForFunction(() => document.title === "pronto", null, { timeout: 30000 });
await p.locator("#c").screenshot({ path: saida });
await nav.close();
