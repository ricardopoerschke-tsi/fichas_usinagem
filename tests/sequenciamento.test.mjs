import assert from "node:assert/strict";
import test from "node:test";
import carregar from "./carregar.mjs";

const { sequencingStrategies } = carregar("../sequencing/index.ts");

const fila = [
  ["A", "OF1", 420, ""],
  ["B", "OF2", 300, "Pintura"],
  ["C", "OF3", 200, "Urgente"],
  ["A", "OF1", 120, "Anodização"],
  ["D", "OF4", 500, ""],
  ["E", "OF5", 180, "Tratamento térmico"],
].map(([desenho, ordem, largura, observacoes], i) => ({
  desenho, ordem, largura, observacoes, ordemMes: String(i + 1),
  urgente: i === 2, material: "Alumínio", descricao: "Placa",
  dimensoes: `10 x ${largura} x 600`, prazo: "01/01/2030",
}));

// Ordem MES observada antes da extração do algoritmo comum.
const esperado = {
  618: ["314256", "314256"], 641: ["314256", "314256"],
  646: ["314256", "314256"], 725: ["314256", "314256"],
  904: ["314256", "314256"], 1516: ["314256", "314256"],
  1572: ["341256", "341256"], 5759: ["341256", "341256"],
  5825: ["314256", "314256"], 6003: ["314256", "314256"],
  6064: ["341265", "314526"], 10708: ["314256", "314256"],
};

for (const [id, ordens] of Object.entries(esperado)) {
  test(`máquina ${id} mantém a ordem das peças e aceita fila vazia`, () => {
    const algoritmo = sequencingStrategies[id];
    for (const [i, setup] of ["morsa", "vacuo"].entries()) {
      const resultado = algoritmo(structuredClone(fila), setup);
      assert.deepEqual(resultado.map(p => p.ordemMes), [...ordens[i]]);
      assert.deepEqual(algoritmo([], setup), []);
    }
  });
}
