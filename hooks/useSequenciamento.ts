import { atualizarOrdemComBase, type Alteracao, type Fila } from "@/lib/rascunho";
import { carregarFichas } from "@/lib/fichas";
import { formatarDataHoje } from "@/lib/data";
import { notificar } from "@/lib/notificar";
import { useRef, useState } from "react";
import { type Peca } from "@/types/peca";
import { type Machine } from "@/types/machine";
import { type Pagina, type Setup } from "@/types/painel";
import { criarReferenciaPeca, localizarLimiteCongelado, obterChavePeca, referenciaPecaValida, sequenciarRespeitandoCongelamento, serializarReferenciaPeca, type CongelamentoSequencia } from "@/sequencing/congelamento";
import { sequencingStrategies } from "@/sequencing";
import {
  carregarCongelamentoSequencia,
  salvarCongelamentoSequencia,
} from "@/lib/congelamentoSequenciaStorage";

export function useSequenciamento(
  maquinaSelecionada: Machine,
  fila: Fila,
  alterar: (acao: Alteracao) => void,
  setupAtual: Setup,
  setPagina: (pagina: Pagina) => void,
  atualizarHistorico: () => void,
  recarregar: () => void,
) {
  const sequencia = fila.atual;
  const [gravando, setGravando] = useState(false);
  const [conflito, setConflito] = useState(false);
  const emCurso = useRef(false);

  async function executar(operacao: () => Promise<void>) {
    if (emCurso.current) return;
    emCurso.current = true;
    setGravando(true);
    try {
      await operacao();
    } finally {
      emCurso.current = false;
      setGravando(false);
    }
  }

  const [selecionadas, setSelecionadas] = useState<string[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [congelamento, setCongelamento] =
    useState<CongelamentoSequencia | null>(() =>
      carregarCongelamentoSequencia(maquinaSelecionada.id)
    );
  const [referenciaParaCongelar, setReferenciaParaCongelar] = useState("");

  function criarSequencia() {
    return executar(async () => {
      let base: Peca[];
      try {
        base = await carregarFichas(maquinaSelecionada.apiFila);
      } catch {
        notificar("Não foi possível buscar as fichas atualizadas. Tente gerar a sequência novamente.");
        return;
      }
      gerarSequencia(base);
    });
  }

  function gerarSequencia(base: Peca[]) {
    const sequenciador =
      sequencingStrategies[
      maquinaSelecionada.id as keyof typeof sequencingStrategies
      ];

    const hoje = formatarDataHoje();
    const resultado = sequenciarRespeitandoCongelamento(
      atualizarOrdemComBase(fila, base),
      congelamento,
      (parteLivre) =>
        sequenciador ? sequenciador(parteLivre, setupAtual) : parteLivre
    );

    if (!resultado.referenciaEncontrada) {
      notificar(
        "A peça usada como limite do congelamento não foi localizada. A sequência não foi alterada. Descongele a sequência ou verifique os dados da peça."
      );
      setPagina("editarSequencia");
      return;
    }

    const novaSequencia = resultado.sequencia.map((peca) => ({
      ...peca,
      dataSequenciamento: peca.dataSequenciamento || hoje,
    }));

    alterar({ tipo: "gerar", base, pecas: novaSequencia });
    setPagina("editarSequencia");
  }

  function moverItem(origem: number | null, destino: number) {
    if (gravando || origem === destino || origem === null) return;
    if (!Number.isInteger(destino) || destino < 0 || destino >= sequencia.length) {
      notificar("Informe uma posição entre 1 e " + sequencia.length + ".");
      return;
    }

    const limiteCongelado = localizarLimiteCongelado(sequencia, congelamento);

    if (
      congelamento &&
      (limiteCongelado < 0 ||
        origem <= limiteCongelado ||
        destino <= limiteCongelado)
    ) {
      notificar(
        "A sequência está congelada. Não é permitido mover peças para dentro ou para fora da área congelada."
      );
      setDragIndex(null);
      return;
    }

    const nova = [...sequencia];
    const [item] = nova.splice(origem, 1);
    nova.splice(destino, 0, item);
    alterar({ tipo: "editar", pecas: nova });
  }

  function voltarEdicao(tipo: "desfazer" | "refazer") {
    const alvo = (tipo === "desfazer" ? fila.anteriores : fila.proximas).at(-1);
    if (!alvo || gravando) return;
    const limite = localizarLimiteCongelado(sequencia, congelamento);
    if (congelamento && (limite < 0 || sequencia.slice(0, limite + 1).some(
      (peca, i) => obterChavePeca(peca) !== obterChavePeca(alvo[i])
    ))) {
      notificar("A operação alteraria as peças congeladas.");
      return;
    }
    alterar({ tipo });
  }

  function alternarSelecao(peca: Peca) {
    const chave = obterChavePeca(peca);

    setSelecionadas((atuais) =>
      atuais.includes(chave)
        ? atuais.filter((item) => item !== chave)
        : [...atuais, chave]
    );
  }

  function confirmarCongelamento() {
    const peca = sequencia.find(
      (item) => obterChavePeca(item) === referenciaParaCongelar
    );

    if (!peca) {
      notificar("Selecione a última peça que já foi liberada ao operador.");
      return;
    }

    const ultimaPeca = criarReferenciaPeca(peca);

    if (!referenciaPecaValida(ultimaPeca)) {
      notificar(
        "Não é possível congelar esta peça porque Desenho e Ordem MES são obrigatórios para formar a chave única."
      );
      return;
    }

    const novoCongelamento: CongelamentoSequencia = { ultimaPeca };

    alterar({ tipo: "limparHistorico" });
    setCongelamento(novoCongelamento);
    salvarCongelamentoSequencia(
      maquinaSelecionada.id,
      novoCongelamento
    );
    setReferenciaParaCongelar("");
  }

  function descongelarSequencia() {
    setCongelamento(null);
    salvarCongelamentoSequencia(maquinaSelecionada.id, null);
    setDragIndex(null);
  }

  async function salvarSequencia() {
    const payload = sequencia.map((peca, index) => ({
      sequencia: index + 1,
      desenho: peca.desenho,
      ordemMes: peca.ordemMes ?? "",
    }));

    try {
      const response = await fetch("/api/fichas/salvar", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          maquinaId: maquinaSelecionada.id,
          base: fila.salva.map(obterChavePeca),
          sequencia: payload,
        }),
      });

      const result = await response.json().catch(() => null);

      setConflito(response.status === 409);
      if (!response.ok || !result?.success) {
        console.error("Falha ao persistir a sequencia", {
          status: response.status,
          statusText: response.statusText,
          resposta: result,
          maquinaId: maquinaSelecionada.id,
        });

        const mensagem =
          result?.error || result?.details || "Resposta invalida da API";

        notificar(`Erro ao salvar sequência: ${mensagem}`);
        return;
      }

      alterar({ tipo: "salvar", pecas: sequencia });
      notificar("Sequência salva com sucesso!", true);
    } catch (error) {
      console.error("Falha ao persistir a sequencia", {
        error,
        maquinaId: maquinaSelecionada.id,
        sequencia: payload,
      });

      notificar("Erro ao salvar sequência");
    }
  }

  async function marcarProduzidas() {
    if (selecionadas.length === 0) return;

    const chaves = new Set(selecionadas);
    const pecasSelecionadas = sequencia.filter((peca) =>
      chaves.has(obterChavePeca(peca))
    );
    if (!pecasSelecionadas.length) return;
    if (pecasSelecionadas.length !== chaves.size) {
      notificar("Seleção ambígua. Confira se há referências repetidas na fila.");
      return;
    }
    if (!window.confirm(`Mover ${pecasSelecionadas.length} ficha(s) da máquina ${maquinaSelecionada.numero} para o histórico de produção?`)) return;
    const referenciasSelecionadas = pecasSelecionadas.map(criarReferenciaPeca);

    try {
      const response = await fetch("/api/fichas/produzidas", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          maquinaId: maquinaSelecionada.id,
          base: fila.salva.map(obterChavePeca),
          desenhos: pecasSelecionadas.map((peca) => peca.desenho),
          pecas: referenciasSelecionadas,
        }),
      });

      const result = await response.json();

      setConflito(response.status === 409);
      if (!response.ok || !result.success) {
        notificar(result.error || "Erro ao marcar produzidas");
        return;
      }

      alterar({ tipo: "produzir", chaves });
      atualizarHistorico();

      const chaveLimite = congelamento
        ? serializarReferenciaPeca(congelamento.ultimaPeca)
        : null;

      if (chaveLimite && chaves.has(chaveLimite)) {
        descongelarSequencia();
      }

      setSelecionadas([]);

      notificar(`Peças produzidas movidas para o histórico: ${result.movidas ?? pecasSelecionadas.length}`, true);
    } catch (error) {
      console.error(error);
      notificar("Erro ao marcar peças como produzidas");
    }
  }

  return {
    selecionadas,
    dragIndex,
    setDragIndex,
    congelamento,
    referenciaParaCongelar,
    setReferenciaParaCongelar,
    criarSequencia,
    moverItem,
    alternarSelecao,
    confirmarCongelamento,
    descongelarSequencia,
    gravando,
    conflito,
    recarregar,
    pendente: fila.pendente,
    podeDesfazer: fila.anteriores.length > 0,
    podeRefazer: fila.proximas.length > 0,
    voltarEdicao,
    salvarSequencia: () => executar(salvarSequencia),
    marcarProduzidas: () => executar(marcarProduzidas),
  };
}
