import type { Peca } from "../types/peca";
import { obterChavePeca } from "../sequencing/congelamento";

export type Fila = { atual: Peca[]; salva: Peca[]; pendente: boolean; anteriores: Peca[][]; proximas: Peca[][] };
export type Alteracao =
  | { tipo: "carregar" | "editar" | "salvar"; pecas: Peca[] }
  | { tipo: "gerar"; base: Peca[]; pecas: Peca[] }
  | { tipo: "desfazer" | "refazer" | "limparHistorico" }
  | { tipo: "adicionar"; peca: Peca }
  | { tipo: "produzir"; chaves: Set<string> };

function comparar(atual: Peca[], salva: Peca[]): Fila {
  // São os mesmos campos enviados à API de salvamento, na ordem da fila.
  const pendente = atual.length !== salva.length || atual.some((peca, i) =>
    peca.desenho !== salva[i].desenho ||
    (peca.ordemMes ?? "") !== (salva[i].ordemMes ?? "")
  );
  return { atual, salva, pendente, anteriores: [], proximas: [] };
}

export function alterarFila(fila: Fila | undefined, acao: Alteracao): Fila {
  if (acao.tipo === "carregar") {
    if (fila?.pendente) return fila;
    return comparar(acao.pecas, acao.pecas);
  }
  if (!fila) throw new Error("Fila ainda não carregada");

  switch (acao.tipo) {
    case "gerar": {
      const atualizada = comparar(atualizarOrdemComBase(fila, acao.base), acao.base);
      return alterarFila(atualizada, { tipo: "editar", pecas: acao.pecas });
    }
    case "editar":
      if (!comparar(acao.pecas, fila.atual).pendente) return fila;
      return {
        ...comparar(acao.pecas, fila.salva),
        anteriores: [...fila.anteriores.slice(-29), fila.atual],
      };
    case "limparHistorico":
      return { ...fila, anteriores: [], proximas: [] };
    case "desfazer":
    case "refazer": {
      const voltar = acao.tipo === "desfazer";
      const origem = voltar ? fila.anteriores : fila.proximas;
      const destino = origem.at(-1);
      if (!destino) return fila;
      return {
        ...comparar(destino, fila.salva),
        anteriores: voltar ? origem.slice(0, -1) : [...fila.anteriores, fila.atual],
        proximas: voltar ? [...fila.proximas, fila.atual] : origem.slice(0, -1),
      };
    }
    case "salvar":
      // Outra edição pode ter ocorrido enquanto a requisição estava em andamento.
      return comparar(fila.atual, acao.pecas);
    case "adicionar":
      if (fila.salva.some(peca => obterChavePeca(peca) === obterChavePeca(acao.peca))) return fila;
      return comparar([...fila.atual, acao.peca], [...fila.salva, acao.peca]);
    case "produzir": {
      const manter = (peca: Peca) => !acao.chaves.has(obterChavePeca(peca));
      return comparar(fila.atual.filter(manter), fila.salva.filter(manter));
    }
  }
}

export function atualizarOrdemComBase(fila: Fila, base: Peca[]): Peca[] {
  if (!fila.pendente) return base;

  const restantes = new Map(base.map(peca => [obterChavePeca(peca), peca]));
  if (restantes.size !== base.length) return base;

  const atualizadas = fila.atual.flatMap(peca => {
    const chave = obterChavePeca(peca);
    const atualizada = restantes.get(chave);
    restantes.delete(chave);
    return atualizada ? [atualizada] : [];
  });

  return [...atualizadas, ...restantes.values()];
}

// Guarda somente os identificadores e a ordem, sem copiar as fichas da planilha.
export function serializarFila(fila: Fila) {
  return JSON.stringify({
    base: fila.salva.map(obterChavePeca),
    ordem: fila.atual.map(obterChavePeca),
  });
}

export function recuperarFila(pecas: Peca[], texto: string): Fila | null {
  try {
    const { base, ordem } = JSON.parse(texto);
    const chaves = pecas.map(obterChavePeca);
    if (!Array.isArray(ordem) || ordem.length !== pecas.length) return null;
    const atual = JSON.stringify(chaves);
    if (JSON.stringify(ordem) === atual) return comparar(pecas, pecas);
    if (JSON.stringify(base) !== atual) return null;
    const porChave = new Map(pecas.map(p => [obterChavePeca(p), p]));
    if (porChave.size !== pecas.length || new Set(ordem).size !== pecas.length ||
        ordem.some(chave => !porChave.has(chave))) return null;
    return alterarFila(comparar(pecas, pecas), {
      tipo: "editar", pecas: ordem.map(chave => porChave.get(chave)!),
    });
  } catch {
    return null;
  }
}
