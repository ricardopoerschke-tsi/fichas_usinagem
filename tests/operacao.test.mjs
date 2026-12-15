import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import carregar from "./carregar.mjs";

const { alterarFila, serializarFila, recuperarFila } = carregar("../lib/rascunho.ts");
const { gravarFila } = carregar("../lib/gravarFila.ts");
const { obterChavePeca } = carregar("../sequencing/congelamento.ts");
const { dia, prazo, buscar } = carregar("../lib/indicadores.ts");
const [a, b, c] = ["A", "B", "C"].map(desenho => ({ desenho, ordemMes: "M2", ordem: "OF-12", descricao: "Aço" }));
const iniciar = () => alterarFila(undefined, { tipo: "carregar", pecas: [a, b, c] });
const editar = (fila, pecas) => alterarFila(fila, { tipo: "editar", pecas });

test("desfazer e refazer recuperam a ordem e edição nova invalida o refazer", () => {
  const editada = editar(iniciar(), [c, b, a]);
  const anterior = alterarFila(editada, { tipo: "desfazer" });
  assert.equal(anterior.pendente, false);
  assert.deepEqual(alterarFila(anterior, { tipo: "refazer" }).atual, [c, b, a]);
  assert.equal(editar(anterior, [b, a, c]).proximas.length, 0);
  assert.equal(alterarFila(editada, { tipo: "limparHistorico" }).anteriores.length, 0);
});

test("recuperação mantém os dados atuais e recusa bases alteradas ou corrompidas", () => {
  const texto = serializarFila(editar(iniciar(), [b, c, a]));
  const nova = { ...a, descricao: "Atualizada" };
  assert.deepEqual(recuperarFila([nova, b, c], texto).atual, [b, c, nova]);
  assert.equal(recuperarFila([b, c, a], texto).pendente, false);
  for (const dados of [[c, a, b], [a, b], [a, b, a]]) assert.equal(recuperarFila(dados, texto), null);
  assert.equal(recuperarFila([a, b, c], "{"), null);
  assert.equal(recuperarFila([a, b, c], texto.replace("B", "Z")), null);
});

test("indicadores distinguem atraso, prazo próximo, datas inválidas e produção", () => {
  const hoje = new Date(2026, 11, 30);
  assert.equal(prazo("29/12/26", hoje), "atrasadas");
  for (const valor of ["Hoje", "Amanhã", "02/01/2027"]) assert.equal(prazo(valor, hoje), "proximas");
  assert.equal(prazo("2027-01-03", hoje), "noPrazo");
  for (const valor of ["", "31/02/2027", "-"]) assert.equal(prazo(valor, hoje), "semData");
  assert.equal(dia("30/12/2026 10:20", hoje), hoje.getTime());
  assert.equal(dia("2026-12-30T20:00", hoje), hoje.getTime());
  for (const valor of ["A", "m2", "of-12", "aco"]) assert.equal(buscar(a, valor), true);
});

test("gravação confere ordem, bloqueia simultaneidade e libera a máquina após falha", async t => {
  const base = [a, b].map(obterChavePeca);
  t.mock.method(globalThis, "fetch", async () => new Response("Desenho,Ordem mes\nA,M2\nB,M2"));
  let chamadas = 0;
  const gravar = async () => { chamadas++; return Response.json({ success: true }); };
  assert.equal((await gravarFila("641", [...base].reverse(), gravar)).status, 409);
  assert.equal((await gravarFila("641", undefined, gravar)).status, 400);
  assert.equal(chamadas, 0);
  const primeira = gravarFila("641", base, gravar);
  assert.equal((await gravarFila("641", base, gravar)).status, 409);
  assert.equal((await primeira).status, 200);
  assert.equal(chamadas, 1);
  await assert.rejects(gravarFila("641", base, async () => { throw Error("falha"); }));
  assert.equal((await gravarFila("641", base, gravar)).status, 200);
});

test("Apps Script valida sob bloqueio e libera o bloqueio mesmo após conflito", () => {
  let ocupado = false;
  let gravacoes = 0;
  const ambiente = {
    MAQUINAS: { 641: { fila: "641" } },
    LockService: { getScriptLock: () => ({
      tryLock() { ocupado = true; return true; },
      releaseLock() { ocupado = false; },
    }) },
    SpreadsheetApp: {
      flush() {},
      getActiveSpreadsheet: () => ({ getSheetByName: () => ({ getDataRange: () => ({
        getDisplayValues() {
          assert.ok(ocupado);
          return [["Desenho", "Ordem mes"], ["A", "M2"], ["B", "M2"]];
        },
      }) }) }),
    },

  };
  runInNewContext(readFileSync("docs/apps-script-leitura-qr.gs", "utf8"), ambiente);
  ambiente.salvarSequencia = () => { assert.ok(ocupado); gravacoes++; return { success: true }; };
  ambiente.obterTokenApi = () => "teste";
  ambiente.resposta = valor => valor;
  const executar = pecas => ambiente.doPost({ postData: { contents: JSON.stringify({
    token: "teste", maquinaId: "641", acao: "salvarSequencia", base: pecas.map(obterChavePeca),
  }) } });
  assert.equal(executar([b, a]).conflito, true);
  assert.equal(ocupado, false);
  assert.equal(executar([a, b]).success, true);
  assert.equal(gravacoes, 1);
  assert.equal(ocupado, false);
});

test("Apps Script separa desenhos iguais por MES ao ordenar e registrar produção", () => {
  const tabela = [[ "Sequência", "Desenho", "Ordem mes" ], [1, "A", "001"], [2, "A", "002"]];
  const historico = [];
  const aba = {
    getDataRange: () => ({
      getValues: () => structuredClone(tabela),
      getDisplayValues: () => tabela.map(l => l.map(String)),
    }),
    getRange: (inicio, _, tamanho) => ({
      setValues: linhas => tabela.splice(inicio - 1, tamanho, ...linhas),
      clearContent: () => tabela.splice(inicio - 1, tamanho),
    }),
  };
  const destino = {
    getLastRow: () => historico.length,
    appendRow: linha => historico.push(linha),
    getRange: () => ({ setValues: linhas => historico.push(...linhas) }),
  };
  const ambiente = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({
      getSheetByName: nome => nome === "641" ? aba : destino,
    }), flush() {} },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  };
  runInNewContext(readFileSync("docs/apps-script-leitura-qr.gs", "utf8"), ambiente);
  ambiente.obterTokenApi = () => "teste";
  ambiente.resposta = valor => valor;
  const executar = (acao, dados) => ambiente.doPost({postData: { contents: JSON.stringify({
    token: "teste", maquinaId: "641", acao, ...dados,
  }) }});
  const [x, y] = ["001", "002"].map(ordemMes => ({desenho: "A", ordemMes}));
  const base = [x, y].map(obterChavePeca);
  assert.equal(executar("verificarFila", {base}).confere, true);
  assert.equal(executar("salvarSequencia", {base, sequencia: [x, x]}).success, false);
  assert.equal(executar("salvarSequencia", {base, sequencia: [y, x]}).success, true);
  assert.deepEqual(tabela.slice(1).map(l => l[2]), ["002", "001"]);
  assert.equal(executar("produzidas", {base, pecas: [y]}).conflito, true);
  assert.equal(historico.length, 0);
  assert.equal(executar("produzidas", {base: base.reverse(), pecas: [y]}).movidas, 1);
  assert.equal(historico[1][2], "002");
  assert.equal(tabela.length, 2);
  assert.equal(tabela[1][2], "001");
});
