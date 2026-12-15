import assert from "node:assert/strict";
import test from "node:test";
import carregar from "./carregar.mjs";

const { destino, endereco, navegar } = carregar("../lib/navegacao.ts");
const { alterarFila } = carregar("../lib/rascunho.ts");
const { obterChavePeca } = carregar("../sequencing/congelamento.ts");

test("cada tela recupera a máquina correta e links inválidos voltam ao início", () => {
  for (const pagina of ["maquina", "historico", "editarSequencia", "verSequencia", "adicionarFichas"]) {
    const tela = destino(endereco(pagina, "641"));
    assert.equal(tela.pagina, pagina);
    assert.equal(tela.maquina.id, "641");
  }
  assert.equal(destino("#configuracoes").pagina, "configuracoes");
  for (const hash of ["", "#maquina/999", "#historico", "#editarSequencia/constructor", "#x/641"]) {
    assert.equal(destino(hash).pagina, "home");
  }
});

test("Voltar reutiliza a entrada anterior e preserva a opção de avançar", () => {
  const entradas = [{ hash: "", state: null }];
  let i = 0;
  const janela = {
    get location() { return { pathname: "/", search: "", hash: entradas[i].hash }; },
    history: {
      get state() { return entradas[i].state; },
      pushState(state, _, url) {
        entradas.splice(++i, Infinity, { state, hash: url.slice(1) });
      },
      back() { i--; },
      forward() { i++; },
    },
    dispatchEvent() {},
  };
  navegar(janela, "#maquina/641", false);
  navegar(janela, "#editarSequencia/641", false);
  navegar(janela, "#editarSequencia/641", false);
  navegar(janela, "#maquina/641", true);
  assert.equal(janela.location.hash, "#maquina/641");
  janela.history.back();
  assert.equal(janela.location.hash, "");
  janela.history.forward();
  janela.history.forward();
  assert.equal(janela.location.hash, "#editarSequencia/641");
  assert.equal(entradas.length, 3);
});

const [a, b, c] = ["1", "2", "3"].map(ordemMes => ({ desenho: "A", ordemMes }));
const iniciar = () => alterarFila(undefined, { tipo: "carregar", pecas: [a, b] });

test("a fila pendente resiste a recargas de dados e desfazer a ordem remove o aviso", () => {
  const editada = alterarFila(iniciar(), { tipo: "editar", pecas: [b, a] });
  assert.equal(editada.pendente, true);
  assert.equal(alterarFila(editada, { tipo: "carregar", pecas: [a, b] }), editada);
  assert.equal(alterarFila(editada, { tipo: "editar", pecas: [a, b] }).pendente, false);
});

test("a confirmação de salvamento só vale para a ordem enviada", () => {
  const editada = alterarFila(iniciar(), { tipo: "editar", pecas: [b, a] });
  const alterada = alterarFila(editada, { tipo: "editar", pecas: [a, b] });
  const resposta = { tipo: "salvar", pecas: editada.atual };
  assert.equal(alterarFila(editada, resposta).pendente, false);
  assert.equal(alterarFila(alterada, resposta).pendente, true);
});

test("QR e baixa já gravados não descartam uma reordenação pendente", () => {
  const qr = alterarFila(iniciar(), { tipo: "adicionar", peca: c });
  assert.equal(qr.pendente, false);
  const edicao = alterarFila(qr, { tipo: "editar", pecas: [b, a, c] });
  const baixa = alterarFila(edicao, { tipo: "produzir", chaves: new Set([obterChavePeca(c)]) });
  assert.deepEqual(baixa.atual, [b, a]);
  assert.equal(baixa.pendente, true);
});
