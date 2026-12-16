import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate } from "node:timers/promises";
import require from "./carregar.mjs";

const { criarFilaLeituras } = require("../lib/filaLeituras.ts");

function pasta(t) {
  const dir = mkdtempSync(join(tmpdir(), "teste-fila-qr-"));
  t.after(() => rmSync(dir, { recursive: true }));
  return dir;
}

test("confirma antes da planilha, não repete um envio e continua após o celular sair", async t => {
  const dir = pasta(t);
  const salvas = [];
  let liberar;
  const espera = new Promise(resolve => { liberar = resolve; });
  const fila = criarFilaLeituras(dir, async codigo => codigo, async (maquina, codigo) => {
    await espera;
    salvas.push([maquina, codigo]);
    return { status: "Adicionada", detalhe: codigo };
  });
  for (const codigo of ["A", "B", "A", "C"]) fila.receber(codigo, "5825", codigo);
  await setImmediate();
  assert.equal(fila.consultar(["A"])[0].status, "Pendente");
  assert.deepEqual(salvas, []);
  liberar();
  await setImmediate();
  assert.deepEqual(salvas, ["A","B","C"].map(c => ["5825", c]));
  const nova = criarFilaLeituras(dir, assert.fail, assert.fail);
  nova.receber("A", "5825", "A");
  assert.equal(nova.consultar(["A"])[0].status, "Adicionada");
});

test("recupera pendências em disco e isola falhas por ficha e máquina", async t => {
  const dir = pasta(t);
  const inicial = criarFilaLeituras(dir, () => new Promise(() => {}), assert.fail);
  inicial.receber("a", "5825", "x");
  inicial.receber("b", "6003", "y");
  const nova = criarFilaLeituras(dir, async codigo => codigo, async (maquina, codigo) => {
    if (codigo === "x") throw new Error("falhou");
    return { status: "Já lida", detalhe: maquina };
  });
  await setImmediate();
  assert.deepEqual(nova.consultar(["a", "b"]), [
    { id: "a", status: "Erro", detalhe: "falhou" },
    { id: "b", status: "Já lida", detalhe: "6003" },
  ]);
});
