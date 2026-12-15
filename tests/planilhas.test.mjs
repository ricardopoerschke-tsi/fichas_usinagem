import assert from "node:assert/strict";
import test from "node:test";
import carregar from "./carregar.mjs";

const { consultarPlanilha } = carregar("../lib/planilhas.ts");
const { carregarFichas } = carregar("../lib/fichas.ts");
const { machines } = carregar("../lib/machines/index.ts");
const { sequencingStrategies } = carregar("../sequencing/index.ts");

const csv = [
  "Desenho,Ordem mes,Dimensões,Observações,Data Produção",
  "ABC,M2,10 x 200 x 500,Urgente,10/12/2026",
  ",M3,,,",
].join("\n");

test("cadastro e algoritmos cobrem as mesmas máquinas sem duplicatas", () => {
  assert.deepEqual(machines.map(m => m.id).sort(), Object.keys(sequencingStrategies).sort());
});

test("fila e histórico de cada máquina consultam a aba correta", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(csv));
  for (const m of machines) {
    assert.equal(m.apiFila, "/api/fichas/" + m.id);
    assert.equal(m.apiHistorico, "/api/fichas/historico/" + m.id);
    for (const tipo of ["fila", "historico"]) {
      const resposta = await consultarPlanilha(m.id, tipo);
      assert.equal(resposta.status, 200);
      const url = new URL(fetch.mock.calls.at(-1).arguments[0]);
      if (m.id === "1572" && tipo === "fila") {
        assert.equal(url.search, "?format=csv&gid=170376597");
      } else {
        assert.equal(url.searchParams.get("sheet"), tipo === "fila" ? m.sheetName : m.historySheetName);
      }
      const dados = await resposta.json();
      if (m.id !== "5825") assert.equal(dados[0]["Ordem mes"], "M2");
    }
  }
});

test("5825 mantém urgência, ordem MES e filtro de desenhos no histórico", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(csv));
  const fila = await (await consultarPlanilha("5825", "fila")).json();
  assert.equal(fila.length, 2);
  assert.equal(fila[0].urgente, true);
  assert.equal(fila[0].ordemMes, "M2");
  const historico = await (await consultarPlanilha("5825", "historico")).json();
  assert.equal(historico.length, 1);
  assert.equal(historico[0].urgente, false);
  assert.equal(historico[0].dataProduzido, "10/12/2026");
});

test("máquinas desconhecidas não consultam o Google e falhas não viram filas vazias", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  for (const id of ["99999", "constructor"]) {
    assert.equal((await consultarPlanilha(id, "fila")).status, 404);
  }
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal((await consultarPlanilha("641", "fila")).status, 500);
  await assert.rejects(carregarFichas("/api/fichas/641"));
});

test("cliente converte cabeçalhos da planilha sem perder a Ordem MES", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json([{
    "Ordem MES": "M2", "Dimensões": "10 x 200 x 500", "Observações": "Urgente",
  }]));
  const [peca] = await carregarFichas("/api/fichas/1572");
  assert.equal(peca.ordemMes, "M2");
  assert.equal(peca.largura, 200);
  assert.equal(peca.urgente, true);
});
