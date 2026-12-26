// Fotografa todas as telas do celular na prévia web, com um PC de mentira, e lista o que está torto.
// O motor e o PC de mentira moram no projeto do PC (../elysium, ou a pasta em ELYSIUM_PC), que precisa
// ter feito `npm run build`. A prévia é montada numa pasta à parte (PREVIA), sem tocar neste node_modules.
//   node scripts/varredura-visual.cjs --preparar                        monta a prévia (de novo a cada mudança no código)
//   node scripts/varredura-visual.cjs                                   tudo, uma passada por vez
//   node scripts/varredura-visual.cjs --tela=hoje --pele=basico --modo=claro --tam=360x780
//   node scripts/varredura-visual.cjs --relatorio                       só junta o que já foi medido
// `--tela=ajustes*` pega um grupo; `--lista` mostra os nomes; SAIDA muda a pasta das fotos.
const fs = require("fs"), path = require("path"), os = require("os"), http = require("http");
const RAIZ = path.resolve(__dirname, ".."), PC = path.resolve(process.env.ELYSIUM_PC ?? path.join(RAIZ, "..", "elysium"));
const PREVIA = path.resolve(process.env.PREVIA ?? path.join(os.tmpdir(), "elysium-previa-do-celular"));
const PORTA = 8092, PC_CHEIO = 8094, SEM_PC = 8098;

// ── a prévia ──
function preparar() {
  const roda = (c) => require("child_process").execSync(c, { cwd: PREVIA, stdio: "inherit", env: { ...process.env, CI: "1", EXPO_NO_TELEMETRY: "1" } });
  const em = (...p) => path.join(PREVIA, ...p), trava = fs.readFileSync(path.join(RAIZ, "package-lock.json"), "utf8");
  fs.mkdirSync(PREVIA, { recursive: true });
  for (const n of ["App.tsx", "app.json", "index.ts", "metro.config.js", "tsconfig.json", "assets", "contracts", "modules", "plugins", "src"]) {
    fs.rmSync(em(n), { recursive: true, force: true }); fs.cpSync(path.join(RAIZ, n), em(n), { recursive: true });
  }
  fs.writeFileSync(em("package.json"), JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(RAIZ, "package.json"), "utf8")), main: "entrada.ts" }, null, 2));
  fs.writeFileSync(em("entrada.ts"), "import './index';\nimport { irPara } from './src/lib/irPara';\n(globalThis as any).ir = irPara;\n");
  if (!fs.existsSync(em("node_modules")) || !fs.existsSync(em("package-lock.json")) || fs.readFileSync(em("package-lock.json"), "utf8") !== trava) {
    fs.writeFileSync(em("package-lock.json"), trava); roda("npm ci --no-audit --no-fund");
  }
  // O que a web não tem: o cofre, os módulos nativos, a letra grande do Android e a folga do toque.
  const troca = (f, pares) => { let t = fs.readFileSync(em("node_modules", f), "utf8"); for (const [a, b] of pares) if (!t.includes(b)) { if (!t.includes(a)) throw new Error("mudou por dentro: " + f); t = t.replace(a, () => b); } fs.writeFileSync(em("node_modules", f), t); };
  fs.writeFileSync(em("node_modules", "expo-secure-store/build/ExpoSecureStore.web.js"), `const k = (x) => "ss_" + x;
export default { getValueWithKeyAsync: async (x) => localStorage.getItem(k(x)), setValueWithKeyAsync: async (v, x) => localStorage.setItem(k(x), v), deleteValueWithKeyAsync: async (x) => localStorage.removeItem(k(x)), getValueWithKeySync: (x) => localStorage.getItem(k(x)), setValueWithKeySync: (v, x) => localStorage.setItem(k(x), v), canUseBiometricAuthentication: () => false };
`);
  troca("expo-modules-core/src/requireNativeModule.web.ts", [["  return null;\n}", "  return (globalThis as any).NATIVO_FALSO?.[moduleName] ?? null;\n}"]]);
  const letra = `const comLetra = (p, e) => { const E = p.allowFontScaling === false ? 1 : Math.min(globalThis.ESCALA_DA_LETRA || 1, p.maxFontSizeMultiplier || 9); if (E === 1) return null; const s = StyleSheet.flatten(e), r = {}; for (const k of ["fontSize", "lineHeight"]) if (typeof s[k] === "number") r[k] = s[k] * E; return r; };\n`;
  troca("react-native-web/dist/exports/Text/index.js", [["var Text = /*#__PURE__*/", letra + "var Text = /*#__PURE__*/"], ["onPress && styles.pressable];", "onPress && styles.pressable, comLetra(props, hasTextAncestor ? props.style : [{ fontSize: 14 }, props.style])];"]]);
  troca("react-native-web/dist/exports/TextInput/index.js", [["var forwardPropsList =", letra + "var forwardPropsList ="], ["caretHidden && styles.caretHidden];", "caretHidden && styles.caretHidden, comLetra(props, [{ fontSize: 14 }, props.style])];"]]);
  troca("react-native-web/dist/exports/View/index.js", [["  supportedProps.dir = componentDirection;", "  if (props.hitSlop) supportedProps.dataSet = { ...props.dataSet, folga: JSON.stringify(props.hitSlop) };\n  supportedProps.dir = componentDirection;"]]);
  roda("npx expo export -p web --no-minify --output-dir web --max-workers 2");
}
if (!process.versions.electron && process.argv.includes("--preparar")) { preparar(); process.exit(0); }

const M = require(path.join(PC, "scripts", "varredura", "motor.cjs")), { app } = require("electron");
const TAMANHOS = [{ id: "360x780", w: 360, h: 780 }, { id: "412x915", w: 412, h: 915 }], LETRA = { id: "360x780-letra13", w: 360, h: 780 };

// ── dentro da página, antes do app ──
const COMECO = ({ pele, modo, estado, letra }) => `(() => {
  if (location.port !== "${PORTA}") return;
  const nada = () => {}, L = { temAcesso: () => false, pedirAcesso: nada, abrirInfoDoApp: nada, onde: () => false, mudarOnde: nada, noCelular: async () => "ok", estado: () => ({ ligada: false, ativa: false, permissao: false }), temPermissao: () => false, pedirPermissao: () => true, configurar: nada, ligar: () => true, desligar: () => true };
  globalThis.NATIVO_FALSO = { Lume: L }; globalThis.ESCALA_DA_LETRA = ${letra ?? 1};
  const extra = JSON.parse(sessionStorage.extra || "{}"), g = (k, v) => localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
  localStorage.clear();
  const p = { id: "t1", nome: "PC-TESTE", endpoints: ["127.0.0.1"], port: ${estado === "semPc" ? SEM_PC : PC_CHEIO + ["cheio", "vazio", "carregando", "erro"].indexOf(estado)}, token: "codigo-de-mentira-1234567890", activeIp: "127.0.0.1", hostname: "PC-TESTE" };
  if (!extra.semPar) for (const q of ["", "ss_"]) { g(q + "elysium_pairing", p); g(q + "elysium_pairings_v1", { ativo: "t1", principal: "t1", pcs: [p] }); }
  g("elysium_onboarding_v1", "1"); g("elysium_aparencia", "${modo}"); g("elysium_color_scheme", "${modo}"); g("inicio.layoutV2Aplicado", "1");
  g("elysium.designs", { inicio: "${pele}", mesa: "${pele}", icones: "${pele}", lume: "${pele}" });
  for (const [k, v] of Object.entries(extra.guarda || {})) g(k, v);
})();`;
/** O que as telas usam para chegar ao lugar: tocar num botão pelo nome e andar no Estudo. */
const MAOS = `const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const nome = (e) => (e.getAttribute("aria-label") || e.textContent || "").trim(), botoes = () => [...document.querySelectorAll('[role=button],[role=radio],[role=tab],button,[tabindex="0"]')].filter((e) => e.getBoundingClientRect().width);
  async function tocar(re, longo) {
    let e; for (let i = 0; i < 30 && !(e = botoes().filter((b) => re.test(nome(b))).pop()); i++) await espera(100);
    if (!e) throw new Error("não achei " + re + " entre: " + [...new Set(botoes().map((b) => nome(b).slice(0, 28)))].join(" · "));
    e.scrollIntoView({ block: "center" }); await espera(60);
    const r = e.getBoundingClientRect(), o = { bubbles: true, cancelable: true, composed: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, pointerType: "touch", pointerId: 1, isPrimary: true, button: 0, buttons: 1 };
    e.dispatchEvent(new PointerEvent("pointerdown", o)); e.dispatchEvent(new MouseEvent("mousedown", o)); await espera(longo ? 700 : 70);
    e.dispatchEvent(new PointerEvent("pointerup", { ...o, buttons: 0 })); e.dispatchEvent(new MouseEvent("mouseup", { ...o, buttons: 0 })); e.dispatchEvent(new MouseEvent("click", { ...o, buttons: 0 })); await espera(450);
  }
  async function estudo(...rotas) {
    ir("estudo"); await espera(900);
    for (const r of rotas) {
      let nav; for (const e of document.querySelectorAll("div")) { const k = Object.keys(e).find((x) => x.startsWith("__reactFiber$")); for (let f = k && e[k], n = 0; f && n < 40 && !nav; f = f.return, n++) nav = f.memoizedProps?.nav?.ir && f.memoizedProps.nav; if (nav) break; }
      if (!nav) throw new Error("o Estudo não abriu"); await (typeof r === "function" ? r(nav) : nav.ir(r)); await espera(350);
    }
  }
  // A gaveta do app é uma camada na mesma árvore, sem avisar que é janela: marca a que está aberta.
  function marcarGaveta() {
    document.querySelector("[data-gaveta]")?.removeAttribute("data-gaveta"); if (document.querySelector("[aria-modal=true]")) return;
    let ultima; for (const e of document.querySelectorAll("div")) {
      const k = Object.keys(e).find((x) => x.startsWith("__reactFiber$")); let f = k && e[k].return; while (f && typeof f.type !== "string" && !/^(GlassModal|LumeDoApp|ConhecaElysium)$/.test(f.type?.name)) f = f.return;
      const r = e.getBoundingClientRect(); if (/^(GlassModal|LumeDoApp|ConhecaElysium)$/.test(f?.type?.name) && r.height > 100 && r.width > 100 && r.y < innerHeight - 60) ultima = e;
    }
    ultima?.setAttribute("data-gaveta", "");
  }
  const treino = async () => { ir("academia"); await espera(900); await tocar(/^Começar$/); await espera(400); };`;

// ── as telas ──
const T = (id, js, mais) => ({ id, js, ...mais }), D = { comDado: true };
const CARTOES = ["computador", "musica", "ouvir", "dia", "academia", "rapida", "clima", "sugestoes", "lembretes", "processos", "listas", "timers", "hoje", "aprendi", "foco", "saude", "discos", "transferencia", "atalhos", "energia", "conversas", "rotinas", "agenda", "notas", "memoria", "programas", "recados", "avisos"];
const TRABALHANDO = { "lume.estado": { trabalhando: true, pedido: "Abrir o boletim da escola", agora: "Clicando em Notas", parte: { de: 1, total: 2 }, passos: ["Abrir o navegador", "Entrar no site da escola", "Clicar em Notas"].map((texto) => ({ texto })), pergunta: "", confirma: "", fim: null } };
const TELAS = [
  T("inicio", `ir("inicio");`),
  ...["p", "m", "l", "g", "a"].map((t) => T("inicio-widgets-" + t, `ir("inicio");`, { guarda: { elysium_home_cards_coloridos: { versao: 4, ordem: CARTOES, ocultos: [], tam: Object.fromEntries(CARTOES.map((c) => [c, t])) } } })),
  T("inicio-busca", `ir("inicio"); await tocar(/^Buscar/);`), T("inicio-personalizar", `ir("inicio"); await tocar(/^(Personalizar|Editar|Mudar a Início)/);`),
  T("chat", `ir("chat");`), T("chat-conversa", `ir("conversas"); await espera(500); await tocar(/^Dúvida de física/);`, D), T("chat-opcoes", `ir("chat"); await tocar(/^Mais opções$/);`), T("chat-modos", `ir("chat"); await tocar(/^Mais opções$/); await tocar(/^Modos/);`),
  T("conversas", `ir("conversas");`), T("recados", `ir("chat"); await tocar(/^(Recados|Conversar com o PC|Falar com o PC)/);`),
  T("hoje", `ir("hoje");`), T("hoje-tarefas", `ir("hoje"); await tocar(/^Todas as tarefas/);`), T("hoje-tarefa-nova", `ir("hoje"); await tocar(/^Todas as tarefas/); await tocar(/^Nova tarefa/);`),
  T("hoje-plano-novo", `ir("hoje"); await tocar(/Novo plano$/);`), T("plano", `ir("hoje"); await tocar(/Mercado da semana/);`, D), T("plano-trabalho", `ir("hoje"); await tocar(/Trabalho de história/);`, D),
  T("rotinas", `ir("hoje"); await tocar(/^Automações/);`), T("rotina-nova", `ir("hoje"); await tocar(/^Automações/); await tocar(/^Nova rotina/);`), T("clima", `ir("clima");`), T("clima-lugares", `ir("clima"); await tocar(/Trocar de lugar$/);`, D),
  T("estudo", `await estudo();`), T("estudo-simulado", `await estudo(); await tocar(/^Simulado/);`), T("estudo-materias", `await estudo({ nome: "materias" });`), T("estudo-materia", `await estudo({ nome: "materia", id: "hist" });`), T("estudo-tema", `await estudo({ nome: "tema", id: "port-interpretacao-de-texto" });`),
  T("estudo-matematica", `await estudo({ nome: "matematica" });`), T("estudo-questao", `await estudo((n) => n.comecar({ tipo: "materia", materia: "hist" }, "História"));`), T("estudo-questao-respondida", `await estudo((n) => n.comecar({ tipo: "materia", materia: "hist" }, "História")); await tocar(/^A: /); await tocar(/^Responder/);`),
  T("estudo-cartoes", `ir("estudo/cartoes");`), T("estudo-desempenho", `await estudo({ nome: "desempenho" });`), T("estudo-leituras", `await estudo({ nome: "leituras" });`), T("estudo-obra", `await estudo({ nome: "obra", id: "conselhos-a-minha-filha" });`), T("estudo-provas", `await estudo({ nome: "provas" });`),
  T("estudo-redacao", `await estudo({ nome: "redacao" });`), T("estudo-escrever", `await estudo({ nome: "escrever", id: "livre-enem", prova: "enem", tema: "Os desafios da mobilidade nas grandes cidades" });`), T("estudo-criterios", `await estudo({ nome: "criterios", prova: "enem" });`),
  T("academia", `ir("academia");`), T("academia-previa", `ir("academia"); await tocar(/^Peito, ombro/);`, D), T("academia-opcoes", `ir("academia"); await tocar(/^Mais opções da Academia/);`, D), T("academia-ficha-nova", `ir("academia"); await tocar(/^Mais opções da Academia/); await tocar(/^Trocar a ficha/);`, D),
  T("academia-editar-ficha", `ir("academia"); await tocar(/^Mais opções da Academia/); await tocar(/^Editar a ficha/);`, D), T("academia-musculos", `ir("academia"); await tocar(/^Séries na semana/);`, D), T("academia-treino", `await treino();`, D), T("academia-exercicio-novo", `await treino(); await tocar(/^Exercício$/);`, D), T("academia-sons", `await treino(); await tocar(/^Som e vibração/);`, D),
  T("pc", `ir("pc");`), ...["monitor", "programas", "janelas", "processos", "armazenamento", "transferencia", "energia", "lembretes", "memoria"].map((p) => T("pc-" + p, `ir("pc/${p}");`)), T("pc-trackpad", `ir("pc/trackpad");`), T("pc-mesa", `ir("pc"); await tocar(/^Modo Mesa/);`), T("musica", `ir("musica");`),
  T("lume", `ir("inicio"); await tocar(/^Lume/);`), T("lume-tela", `ir("inicio"); await tocar(/^Lume/); await tocar(/^Ver a tela do PC/);`, { ...D, troca: TRABALHANDO }), T("lume-ajustes", `ir("inicio"); await tocar(/^Lume/); await tocar(/^Ver a tela do PC/); await tocar(/^Ajustes do Lume/);`, { ...D, troca: TRABALHANDO }),
  T("ajustes", `ir("ajustes");`), ...["voce", "ely", "lume", "aparencia", "avisos", "pc", "conexao", "sobre", "perigo"].map((s) => T("ajustes-" + s, `ir("ajustes/${s}");`)),
  T("conheca", `ir("tour");`), T("parear", ``, { semPar: true }), T("primeira-abertura", ``, { guarda: { elysium_onboarding_v1: "" } }),
];

/** Serve a prévia pronta; caminho que não existe cai no index, como o app espera. */
function servir() {
  const web = path.join(PREVIA, "web"), tipo = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".wasm": "application/wasm" };
  if (!fs.existsSync(path.join(web, "index.html"))) throw new Error("Monte a prévia antes: node scripts/varredura-visual.cjs --preparar");
  return new Promise((ok, erro) => http.createServer((q, s) => {
    let f = path.join(web, decodeURIComponent(q.url.split("?")[0])); if (!f.startsWith(web) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(web, "index.html");
    s.writeHead(200, { "Content-Type": tipo[path.extname(f)] ?? "application/octet-stream" }); fs.createReadStream(f).pipe(s);
  }).on("error", erro).listen(PORTA, "127.0.0.1", ok));
}

async function rodar() {
  const f = M.filtros(), pasta = path.join(process.env.SAIDA ?? M.pastaPadrao, "celular");
  if (f.lista) { console.log(TELAS.map((t) => t.id).join("\n")); return; }
  if (!f.relatorio) {
    const pc = require(path.join(PC, "scripts", "varredura", "pc-de-mentira.cjs")); await servir(); await pc.ligar(); pc.ligarHttp(PC_CHEIO);
    const combos = [];
    for (const pele of ["basico", "colorido"]) {
      for (const modo of ["claro", "escuro"]) combos.push({ pele, modo, estado: "cheio", tamanhos: TAMANHOS });
      combos.push({ pele, modo: "escuro", estado: "cheio", letra: 1.3, parte: "letra", tamanhos: [LETRA] });
      for (const estado of ["vazio", "carregando", "erro", "semPc"]) combos.push({ pele, modo: "escuro", estado, tamanhos: [TAMANHOS[0]] });
    }
    for (const combo of combos) {
      const telas = TELAS.filter((t) => f.quer("tela", t.id)).map((t) => ({ raiz: "[data-gaveta]", ...t })), tamanhos = combo.tamanhos.filter((t) => f.quer("tam", t.id));
      if (!telas.length || !tamanhos.length || !f.quer("pele", combo.pele) || !f.quer("modo", combo.modo) || !f.quer("estado", combo.estado)) continue;
      const jan = await M.abrirJanela({ relogio: pc.RELOGIO + "\n" + COMECO(combo), largura: tamanhos[0].w, altura: tamanhos[0].h }), endereco = `http://localhost:${PORTA}/`;
      await jan.cdp.sendCommand("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }); await jan.cdp.sendCommand("Emulation.setScrollbarsHidden", { hidden: true });
      await jan.j.loadURL(endereco);
      const parte = [combo.parte, f.tela?.join("_").replace(/\*/g, "")].filter(Boolean).join("-");
      await M.passada({ jan, pasta, combo: { ...combo, parte }, telas, tamanhos, alvoMinimo: 44, paginasEm: "360x780", irPara: async (t) => {
        pc.trocas.todos = t.troca;
        await jan.js(`void (sessionStorage.extra = ${JSON.stringify(JSON.stringify({ semPar: t.semPar, guarda: t.guarda }))})`);
        await jan.j.loadURL(endereco); await jan.js(`new Promise((ok) => { const v = () => (globalThis.ir && document.body.innerText.length > 20 ? ok() : setTimeout(v, 50)); v(); })`); await jan.assentar(500);
        await jan.js(`(async () => { ${MAOS} ${t.js} })()`); await jan.assentar(500); await jan.js(`(() => { ${MAOS} marcarGaveta(); })()`);
      } });
      jan.fechar();
    }
  }
  // De que arquivo é cada componente, para o relatório dizer onde mexer.
  const donos = new Map(), anda = (d) => { for (const n of fs.readdirSync(d, { withFileTypes: true })) { const c = path.join(d, n.name); if (n.isDirectory()) anda(c); else if (/\.tsx$/.test(n.name)) for (const m of fs.readFileSync(c, "utf8").matchAll(/^(?:export )?(?:default )?(?:async )?(?:function|const) ([A-Z]\w+)/gm)) donos.set(m[1], [...(donos.get(m[1]) ?? []), path.relative(RAIZ, c).replace(/\\/g, "/")]); } };
  anda(path.join(RAIZ, "src"));
  M.relatorio({ app: "Celular", pasta, comando: "node scripts/varredura-visual.cjs", origem: (d) => {
    // O letreiro corre de propósito.
    if (d.componentes.includes("Letreiro") && d.tipo === "texto cortado") return null;
    // Nome repetido em dois arquivos: vale o que tem mais gente em volta.
    const nossos = d.componentes.filter((c) => donos.has(c)), certos = nossos.filter((c) => donos.get(c).length === 1).map((c) => donos.get(c)[0]);
    const dono = new Map(nossos.map((c) => [c, donos.get(c).find((a) => certos.includes(a)) ?? donos.get(c).find((a) => certos.some((b) => path.dirname(a) === path.dirname(b))) ?? donos.get(c)[0]]));
    const perto = nossos[0], tela = nossos.find((c) => !/components\/ui\/|components\/Icone/.test(dono.get(c))) ?? perto;
    if (!perto) return { chave: d.seletor, arquivo: "" };
    return { chave: (perto === tela ? tela : `${perto} em ${tela}`) + (/cortado|quebrado/.test(d.tipo) ? `: ${d.texto.replace(/\d+/g, "0").slice(0, 30)}` : ""), arquivo: [...new Set([dono.get(tela), dono.get(perto)])].join(", ") };
  } });
}
app.whenReady().then(rodar).then(() => app.exit(0), (e) => { console.error(e); app.exit(1); });
app.on("window-all-closed", () => {});
