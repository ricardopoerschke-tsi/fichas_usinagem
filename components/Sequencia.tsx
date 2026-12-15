import { ImpressaoSequencia } from "./ImpressaoSequencia";
import React, { useMemo, useState, useEffect, useDeferredValue } from "react";
import { buscar, prazo } from "@/lib/indicadores";
import { dataInicioHoje } from "@/sequencing/regrasFluxoProdutivo";
import Image from "next/image";
import { flushSync } from "react-dom";
import { ArrowLeft, ListChecks, GripVertical, AlertTriangle, CheckCircle2, Printer, LockKeyhole, UnlockKeyhole } from "lucide-react";
import { type Peca } from "@/types/peca";
import { type Machine } from "@/types/machine";
import { type Pagina, type Setup } from "@/types/painel";
import { getSetupLabel, usaSetupMorsaVacuo } from "@/lib/setup";
import { criarReferenciaPeca, localizarLimiteCongelado, obterChavePeca, referenciaPecaValida } from "@/sequencing/congelamento";
import type { useSequenciamento } from "@/hooks/useSequenciamento";

type ModoImpressao = "completa" | "congeladas";

export function Sequencia({ maquina, sequencia, pagina, setPagina, setupAtual, controle }: {
  maquina: Machine;
  sequencia: Peca[];
  pagina: Pagina;
  setPagina: (pagina: Pagina) => void;
  setupAtual: Setup;
  controle: ReturnType<typeof useSequenciamento>;
}) {
  const {
    gravando, conflito, pendente, recarregar, podeDesfazer, podeRefazer, voltarEdicao,
    selecionadas,
    dragIndex,
    setDragIndex,
    congelamento,
    referenciaParaCongelar,
    setReferenciaParaCongelar,
    moverItem,
    alternarSelecao,
    confirmarCongelamento,
    descongelarSequencia,
    salvarSequencia,
    marcarProduzidas,
  } = controle;
  const [modoImpressao, setModoImpressao] =
    useState<ModoImpressao>("completa");
  function imprimirSequencia(modo: ModoImpressao = "completa") {
    flushSync(() => {
      setModoImpressao(modo);
    });

    window.addEventListener(
      "afterprint",
      () => setModoImpressao("completa"),
      { once: true }
    );
    window.print();
  }

  const modoEdicao = pagina === "editarSequencia";
  const [texto, setTexto] = useState("");
  const busca = useDeferredValue(texto.trim());
  const [material, setMaterial] = useState("");
  const [faixa, setFaixa] = useState("");
  const [urgentes, setUrgentes] = useState(false);
  const materiais = useMemo(() => Array.from(new Set(
    sequencia.map(p => p.material?.trim() || "Sem material")
  )).sort(), [sequencia]);
  const visiveis = useMemo(() => {
    const hoje = new Date(dataInicioHoje());
    return sequencia.map((peca, index) => ({ peca, index })).filter(({ peca }) =>
      (!busca || buscar(peca, busca)) &&
      (!material || (peca.material?.trim() || "Sem material") === material) &&
      (!faixa || prazo(peca.prazo, hoje) === faixa) &&
      (!urgentes || peca.urgente)
    );
  }, [sequencia, busca, material, faixa, urgentes]);

  useEffect(() => {
    if (!modoEdicao) return;
    function atalho(e: KeyboardEvent) {
      if ((!e.ctrlKey && !e.metaKey) || e.altKey ||
          (e.target instanceof HTMLElement && e.target.closest("input,select,textarea,[contenteditable]"))) return;
      const tecla = e.key.toLowerCase();
      if (tecla !== "z" && tecla !== "y") return;
      e.preventDefault();
      voltarEdicao(tecla === "y" || e.shiftKey ? "refazer" : "desfazer");
    }
    window.addEventListener("keydown", atalho);
    return () => window.removeEventListener("keydown", atalho);
  }, [modoEdicao, voltarEdicao]);

  const limiteCongelado = localizarLimiteCongelado(
    sequencia,
    congelamento
  );
  const referenciaCongeladaEncontrada =
    !congelamento || limiteCongelado >= 0;
  const podeImprimirCongeladas =
    Boolean(congelamento) && referenciaCongeladaEncontrada;
  const selecionadasPorChave = useMemo(() => new Set(selecionadas), [selecionadas]);
  const { contagemReferencias, contagemOF } = useMemo(() => {
    const contagemReferencias: Record<string, number> = Object.create(null);
    const contagemOF: Record<string, number> = Object.create(null);
    for (const peca of sequencia) {
      const chave = obterChavePeca(peca);
      contagemReferencias[chave] = (contagemReferencias[chave] ?? 0) + 1;
      const of = peca.ordem;
      if (of && of !== "-" && of !== "Sem OF") {
        contagemOF[of] = (contagemOF[of] ?? 0) + 1;
      }
    }
    return { contagemReferencias, contagemOF };
  }, [sequencia]);

  const opcoesCongelamento = useMemo(() => {
    if (congelamento) return null;
    return sequencia.map((peca, index) => {
      const referencia = criarReferenciaPeca(peca);
      const chave = obterChavePeca(peca);
      const referenciaDuplicada =
        contagemReferencias[chave] > 1;
      const podeCongelar =
        referenciaPecaValida(referencia) &&
        !referenciaDuplicada;

      return (
        <option
          key={`freeze-${chave}-${index}`}
          value={chave}
          disabled={!podeCongelar}
        >
          {index + 1} — {peca.desenho || "Sem desenho"} — MES{" "}
          {peca.ordemMes?.trim() || "não informada"}
          {referenciaDuplicada
            ? " (chave duplicada)"
            : !podeCongelar
              ? " (dados incompletos)"
              : ""}
        </option>
      );
    });
  }, [congelamento, sequencia, contagemReferencias]);

  return (
    <div
      className="machine-workspace flow-workspace"
      data-machine={maquina.id}
    >
      <div className="machine-workspace__topbar">
        <button
          type="button"
          onClick={() => setPagina("maquina")}
          className="machine-back-button"
        >
          <ArrowLeft size={19} />
          Voltar
        </button>

        <Image
          src="/tramontina-logo.png"
          alt="Tramontina"
          width={1831}
          height={281}
          className="machine-workspace__logo"
        />
      </div>

      <main className="machine-workspace__content flow-workspace__content">
        <header className="sequence-header">
          <div className="sequence-header__identity">
            <span className="flow-header__eyebrow">
              {modoEdicao ? "Organização da produção" : "Modo de produção"}
            </span>
            <h1>
              {modoEdicao
                ? `Editar sequência - ${maquina.numero} ${maquina.nome}`
                : `Ver sequência - ${maquina.numero} ${maquina.nome}`}
            </h1>
            <p>
              {modoEdicao
                ? "Arraste uma peça para cima ou para baixo para ajustar a ordem manualmente."
                : "Modo de produção. Selecione os itens finalizados para enviar ao histórico."}
            </p>
          </div>

          <div className="sequence-header__controls">
            <div className="sequence-header__status">
              <span>Peças pendentes</span>
              <strong>{sequencia.length}</strong>
            </div>

            {usaSetupMorsaVacuo(maquina.id) && (
              <div className="sequence-header__setup">
                <span>Setup considerado na sequência</span>
                <strong>
                  {setupAtual === "morsa" ? "Morsa" : "Mesa de vácuo"}
                </strong>
              </div>
            )}

            {modoEdicao && (
              <button
                type="button"
                disabled={gravando}
                onClick={salvarSequencia}
                className="flow-button is-primary"
              >
                <ListChecks size={18} />
                {gravando ? "Salvando…" : "Salvar sequência"}
              </button>
            )}

            {!modoEdicao && (
              <div className="sequence-header__actions">
                <button
                  type="button"
                  onClick={() => imprimirSequencia("completa")}
                  className="flow-button is-secondary"
                >
                  <Printer size={18} />
                  Imprimir sequência completa
                </button>

                <button
                  type="button"
                  onClick={() => imprimirSequencia("congeladas")}
                  disabled={!podeImprimirCongeladas}
                  className="flow-button is-secondary"
                >
                  <Printer size={18} />
                  Imprimir somente peças congeladas
                </button>

                <button
                  type="button"
                  onClick={marcarProduzidas}
                  disabled={gravando || selecionadas.length === 0}
                  className="flow-button is-primary"
                >
                  <CheckCircle2 size={18} />
                  Marcar produzidas ({selecionadas.length})
                </button>
              </div>
            )}
          </div>
        </header>

        <section
          className={`sequence-freeze-panel ${
            congelamento ? "is-frozen" : ""
          } ${!referenciaCongeladaEncontrada ? "has-error" : ""}`}
          aria-live="polite"
        >
          <div className="sequence-freeze-panel__icon">
            {congelamento ? (
              <LockKeyhole size={23} />
            ) : (
              <UnlockKeyhole size={23} />
            )}
          </div>

          {congelamento ? (
            <>
              <div className="sequence-freeze-panel__content">
                <strong>🔒 Sequência congelada</strong>
                <span>Até a peça liberada ao operador</span>
              </div>

              <dl className="sequence-freeze-panel__details">
                <div>
                  <dt>Desenho</dt>
                  <dd>{congelamento.ultimaPeca.desenho}</dd>
                </div>
                <div>
                  <dt>Ordem MES</dt>
                  <dd>{congelamento.ultimaPeca.ordemMes}</dd>
                </div>
                <div>
                  <dt>Posição atual</dt>
                  <dd>
                    {referenciaCongeladaEncontrada
                      ? limiteCongelado + 1
                      : "Não localizada"}
                  </dd>
                </div>
              </dl>

              <button
                type="button"
                onClick={descongelarSequencia}
                className="flow-button is-secondary"
              >
                <UnlockKeyhole size={18} />
                Descongelar sequência
              </button>
            </>
          ) : (
            <>
              <div className="sequence-freeze-panel__content">
                <strong>Congelar programação liberada</strong>
                <span>
                  Selecione a última peça entregue ao operador. O limite será
                  salvo por Desenho + Ordem MES.
                </span>
              </div>

              <label className="sequence-freeze-panel__selector">
                <span>Última peça liberada</span>
                <select
                  value={referenciaParaCongelar}
                  onChange={(event) =>
                    setReferenciaParaCongelar(event.target.value)
                  }
                >
                  <option value="">Selecione uma peça</option>
                  {opcoesCongelamento}
                </select>
              </label>

              <button
                type="button"
                onClick={confirmarCongelamento}
                disabled={!referenciaParaCongelar}
                className="flow-button is-primary"
              >
                <LockKeyhole size={18} />
                Congelar sequência
              </button>
            </>
          )}

          {!referenciaCongeladaEncontrada && (
            <p className="sequence-freeze-panel__error">
              A peça de referência não está na fila atual. Por segurança, o
              sequenciamento e a movimentação manual permanecem bloqueados.
            </p>
          )}
        </section>

        <ImpressaoSequencia
          maquina={maquina}
          sequencia={sequencia}
          setupAtual={setupAtual}
          quantidade={modoImpressao === "congeladas" ? limiteCongelado + 1 : sequencia.length}
        />

        {conflito && (
          <div className="conflito" role="alert">
            Não foi possível gravar. Confira a fila antes de tentar novamente.
            <button disabled={gravando} onClick={recarregar}>Recarregar da planilha</button>
          </div>
        )}
        <section className="filtros" aria-label="Filtros da fila">
          <input type="search" value={texto} onChange={e => setTexto(e.target.value)}
            aria-label="Pesquisar fichas" placeholder="Desenho, MES, OF ou descrição" />
          <select value={material} aria-label="Material" onChange={e => setMaterial(e.target.value)}>
            <option value="">Todos os materiais</option>
            {materiais.map(m => <option key={m}>{m}</option>)}
          </select>
          <select value={faixa} aria-label="Prazo" onChange={e => setFaixa(e.target.value)}>
            <option value="">Todos os prazos</option>
            <option value="atrasadas">Atrasadas</option>
            <option value="proximas">Hoje até 3 dias</option>
            <option value="noPrazo">Mais de 3 dias</option>
            <option value="semData">Sem data válida</option>
          </select>
          <label><input type="checkbox" checked={urgentes} onChange={e => setUrgentes(e.target.checked)} /> Urgentes</label>
          <button onClick={() => { setTexto(""); setMaterial(""); setFaixa(""); setUrgentes(false); }}>Limpar</button>
        </section>
        <div className="comandos">
          <span>{visiveis.length} de {sequencia.length} fichas</span>
          {modoEdicao ? (
            <>
              <button disabled={!podeDesfazer || gravando} onClick={() => voltarEdicao("desfazer")} title="Ctrl+Z">Desfazer</button>
              <button disabled={!podeRefazer || gravando} onClick={() => voltarEdicao("refazer")} title="Ctrl+Y">Refazer</button>
              <button disabled={gravando} onClick={salvarSequencia}>{gravando ? "Salvando…" : "Salvar"}</button>
            </>
          ) : (
            <button disabled={gravando || !selecionadas.length} onClick={marcarProduzidas}>
              Produzidas ({selecionadas.length})
            </button>
          )}
          {modoEdicao && pendente && !conflito && (
            <button disabled={gravando} onClick={recarregar}>Descartar edição</button>
          )}
          <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>↑ Topo</button>
        </div>
        {visiveis.length < sequencia.length && (
          <p className="nota-fila">As posições são da fila completa. A impressão e a seleção de produzidas incluem fichas ocultas pelo filtro.</p>
        )}
        <div className="print-area sequence-list">
          {visiveis.map(({ peca, index }) => {
            const trocaSetup =
              usaSetupMorsaVacuo(maquina.id) &&
              index > 0 &&
              getSetupLabel(sequencia[index - 1]) !== getSetupLabel(peca);
            const selecionada = selecionadasPorChave.has(obterChavePeca(peca));
            const pecaCongelada =
              Boolean(congelamento) &&
              referenciaCongeladaEncontrada &&
              index <= limiteCongelado;
            const podeArrastar =
              modoEdicao && !gravando &&
              (!congelamento ||
                (referenciaCongeladaEncontrada &&
                  index > limiteCongelado));

            return (
              <React.Fragment key={`${obterChavePeca(peca)}-${index}`}>
                {trocaSetup && (
                  <div className="sequence-setup-divider">
                    Trocar setup para {getSetupLabel(peca)}
                  </div>
                )}

                <div
                  draggable={podeArrastar}
                  onDragStart={
                    podeArrastar ? () => setDragIndex(index) : undefined
                  }
                  onDragOver={
                    modoEdicao
                      ? (event) => {
                        event.preventDefault();

                        const limiteInferior = window.innerHeight - 120;
                        const limiteSuperior = 120;

                        if (event.clientY > limiteInferior) {
                          window.scrollBy(0, 12);
                        }

                        if (event.clientY < limiteSuperior) {
                          window.scrollBy(0, -12);
                        }
                      }
                      : undefined
                  }
                  onDrop={modoEdicao ? () => moverItem(dragIndex, index) : undefined}
                  onDragEnd={modoEdicao ? () => setDragIndex(null) : undefined}
                  className={`sequence-item ${
                    selecionada ? "is-selected" : ""
                  } ${podeArrastar ? "is-draggable" : ""} ${
                    pecaCongelada ? "is-frozen" : ""
                  }`}
                >
                  <div className="sequence-item__layout">
                    <div className="sequence-item__order">
                      {String(index + 1).padStart(2, "0")}
                    </div>

                    <div className="sequence-item__drag">
                      <GripVertical />
                    </div>

                    <div className="sequence-item__identity">
                      <div className="sequence-item__title">
                        <h2>{peca.desenho} - {peca.descricao}</h2>
                        {peca.urgente && (
                          <span className="sequence-item__urgent">
                            <AlertTriangle size={14} />
                            Urgente
                          </span>
                        )}
                      </div>
                      <p>Dimensões: {peca.dimensoes}</p>
                      <p>MES {peca.ordemMes || "—"} · OF {peca.ordem || "—"} · {peca.material || "Sem material"}</p>
                      {peca.ordem &&
                        contagemOF[peca.ordem] > 1 &&
                        peca.ordem !== "-" &&
                        peca.ordem !== "Sem OF" && (
                          <span className="sequence-item__of">
                            OF {peca.ordem}
                          </span>
                        )}
                    </div>

                    <div className="sequence-item__meta">
                      <span>Prazo</span>
                      <strong>{peca.prazo}</strong>
                    </div>

                    {usaSetupMorsaVacuo(maquina.id) && (
                      <div className="sequence-item__meta">
                        <span>Setup</span>
                        <strong
                          className={`sequence-item__setup ${
                            getSetupLabel(peca) === "Morsa"
                              ? "is-morsa"
                              : "is-vacuo"
                          }`}
                        >
                          {getSetupLabel(peca) === "Morsa"
                            ? "🔵 Morsa"
                            : "🟢 Vácuo"}
                        </strong>
                      </div>
                    )}

                    <div className="sequence-item__control">
                      {!modoEdicao ? (
                        <label className="sequence-produced-check">
                          <input
                            type="checkbox"
                            disabled={gravando}
                            checked={selecionada}
                            onChange={() => alternarSelecao(peca)}
                          />
                          Produzida
                        </label>
                      ) : pecaCongelada ? (
                        <span className="sequence-frozen-badge">
                          <LockKeyhole size={13} />
                          Congelada
                        </span>
                      ) : (
                        <form className="mover" onSubmit={event => {
                          event.preventDefault();
                          const campo = event.currentTarget.elements.namedItem("posicao") as HTMLInputElement;
                          moverItem(index, campo.valueAsNumber - 1);
                          campo.value = "";
                        }}>
                          <input name="posicao" type="number" required min={limiteCongelado + 2}
                            max={sequencia.length} placeholder="Nº" disabled={!podeArrastar}
                            aria-label={`Posição de destino da ficha ${index + 1}`} />
                          <button disabled={!podeArrastar}>Mover</button>
                        </form>
                      )}
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          })}
        </div>

        <footer className="dashboard-footer">
          © 2026 Tramontina · Fichas de Usinagem
        </footer>
      </main>
    </div>
  );
}
