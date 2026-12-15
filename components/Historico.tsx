import Image from "next/image";
import { ArrowLeft, History } from "lucide-react";
import { type Peca } from "@/types/peca";
import { type Machine } from "@/types/machine";
import { type Pagina } from "@/types/painel";
import { getSetupLabel, usaSetupMorsaVacuo } from "@/lib/setup";

export function Historico({ maquina, historico, erro, setPagina }: {
  maquina: Machine;
  historico?: Peca[];
  erro: boolean;
  setPagina: (pagina: Pagina) => void;
}) {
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
        <header className="flow-header">
          <div>
            <span className="flow-header__eyebrow">Registros concluídos</span>
            <h1>Histórico - {maquina.numero} {maquina.nome}</h1>
            <p>Consulta das peças já produzidas, com data de sequenciamento e data de conclusão.</p>
          </div>

          <div className="flow-header__summary">
            <span>Produzidas no histórico</span>
            <strong>{historico?.length ?? "…"}</strong>
          </div>
        </header>

        {erro ? <p>Erro ao carregar histórico.</p> : !historico ? <p>Carregando histórico…</p> : historico.length === 0 ? (
          <div className="flow-empty-state">
            <span className="flow-empty-state__icon">
              <History size={29} />
            </span>
            Nenhuma peça produzida registrada no histórico.
          </div>
        ) : (
          <div className="history-list">
            {historico.map((peca, index) => (
              <div
                key={`${peca.desenho}-hist-${index}`}
                className="history-card"
              >
                <span className="history-card__index">
                  {String(index + 1).padStart(2, "0")}
                </span>

                <div className="history-card__identity">
                  <span>Peça produzida</span>
                  <h2>{peca.desenho} - {peca.descricao}</h2>
                </div>

                <div className="history-card__metadata">
                  <div>
                    <span>Sequenciado em</span>
                    <strong>{peca.dataSequenciamento || "—"}</strong>
                  </div>
                  <div>
                    <span>Produzido em</span>
                    <strong>{peca.dataProduzido}</strong>
                  </div>
                  {usaSetupMorsaVacuo(maquina.id) && (
                    <div>
                      <span>Setup</span>
                      <strong
                        className={`history-card__setup ${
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
                </div>
              </div>
            ))}
          </div>
        )}

        <footer className="dashboard-footer">
          © 2026 Tramontina · Fichas de Usinagem
        </footer>
      </main>
    </div>
  );
}
