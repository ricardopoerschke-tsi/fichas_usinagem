import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import require from "./carregar.mjs";

const { criarLote } = require("../lib/loteQRCode.ts");

test("captura sem esperar pela planilha e mantém a ordem mesmo com respostas invertidas", async () => {
  const consultas = new Map();
  const salvas = [];
  const lote = criarLote(
    codigo => new Promise(resolve => consultas.set(codigo, resolve)),
    async (_, ficha) => { salvas.push(ficha); },
    assert.fail,
  );
  for (const codigo of "ABCD") assert.equal(lote.capturar(codigo), true);
  assert.equal(lote.capturar("A"), false);
  assert.equal(consultas.size, 3);
  consultas.get("C")(3);
  consultas.get("B")(2);
  await setImmediate();
  consultas.get("D")(4);
  assert.deepEqual(salvas, []);
  consultas.get("A")(1);
  await setImmediate();
  assert.deepEqual(salvas, [1, 2, 3, 4]);
  assert.equal(lote.capturar("A"), false);
});

test("erros de consulta e gravação não bloqueiam as próximas fichas", async () => {
  const erros = [];
  const salvas = [];
  const lote = criarLote(
    async codigo => {
      if (codigo === "A") throw new Error("consulta");
      return codigo;
    },
    async codigo => {
      if (codigo === "B" && !erros.includes("B")) throw new Error("gravação");
      salvas.push(codigo);
    },
    codigo => erros.push(codigo),
  );
  for (const codigo of "ABC") lote.capturar(codigo);
  await setImmediate();
  assert.deepEqual(erros, ["A", "B"]);
  assert.deepEqual(salvas, ["C"]);
  lote.repetir("B");
  await setImmediate();
  assert.deepEqual(salvas, ["C", "B"]);
});
