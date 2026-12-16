import { emAndamento, type ControleQR } from "@/hooks/useLeitorQRCode";
import type { Alteracao, Fila } from "@/lib/rascunho";
import Image from "next/image";
import { ArrowLeft, ListChecks, Edit3, Eye, PlusCircle, History, CheckCircle2 } from "lucide-react";
import { type Peca } from "@/types/peca";
import { type Machine } from "@/types/machine";
import { type Pagina, type Setup } from "@/types/painel";
import { usaSetupMorsaVacuo } from "@/lib/setup";
import { ActionCard } from "@/components/ui/ActionCard";
import dynamic from "next/dynamic";
import { useSequenciamento } from "@/hooks/useSequenciamento";
import { Historico } from "./Historico";
import { Sequencia } from "./Sequencia";


const AdicionarFichas = dynamic(() => import("./AdicionarFichas"), { ssr: false });

export function Maquina({ maquina, qr, pagina, setPagina, fila, recarregar, alterar,
  historico, atualizarHistorico, erroHistorico, setupAtual, setSetupAtual }: {
  maquina: Machine;
  qr: ControleQR;
  pagina: Pagina;
  setPagina: (pagina: Pagina) => void;
  fila: Fila;
  recarregar: () => void;
  alterar: (acao: Alteracao) => void;
  historico?: Peca[];
  atualizarHistorico: () => void;
  erroHistorico: boolean;
  setupAtual: Setup;
  setSetupAtual: (setup: Setup) => void;
}) {
  const sequencia = fila.atual;
  const controle = useSequenciamento(
    maquina, fila, alterar, setupAtual, setPagina, atualizarHistorico, recarregar
  );
  const { criarSequencia } = controle;
  const processando = qr.leituras.some(item => item.maquinaId === maquina.id && emAndamento(item));

  if (pagina === "adicionarFichas") {
    return <AdicionarFichas maquinaSelecionada={maquina} setPagina={setPagina}
      qr={qr} />;
  }

  if (pagina === "historico") {
    return <Historico maquina={maquina} historico={historico} erro={erroHistorico} setPagina={setPagina} />;
  }

  if (pagina === "verSequencia" || pagina === "editarSequencia") {
    return <Sequencia maquina={maquina} sequencia={sequencia} pagina={pagina}
      setPagina={setPagina} setupAtual={setupAtual} controle={controle} />;
  }

  return (
    <div
      className="machine-workspace"
      data-machine={maquina.id}
    >
      <div className="machine-workspace__topbar">
        <button
          type="button"
          disabled={controle.gravando}
          onClick={() => setPagina("home")}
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

      <main className="machine-workspace__content">
        <section
          className={`machine-hero ${
            usaSetupMorsaVacuo(maquina.id)
              ? ""
              : "without-setup"
          }`}
        >
          <span className="machine-hero__glow" aria-hidden="true" />

          <div className="machine-hero__identity">
            <span className="machine-hero__eyebrow">
              Máquina selecionada
            </span>
            <div className="machine-hero__title-line">
              <span className="machine-hero__number">{maquina.numero}</span>
              <div>
                <h1>{maquina.nome}</h1>
                <p>{maquina.tipo}</p>
              </div>
            </div>

            <div className="machine-hero__details">
              <span>
                Material padrão
                <strong>{maquina.material}</strong>
              </span>
              <span>
                Status
                <strong className="machine-hero__active">
                  <i />
                  Ativa
                </strong>
              </span>
            </div>
          </div>

          {usaSetupMorsaVacuo(maquina.id) && (
            <div className="machine-setup-card">
              <label htmlFor="setup-atual">Setup atual</label>
              <p>Defina o setup usado no sequenciamento.</p>
              <select
                id="setup-atual"
                disabled={controle.gravando}
                value={setupAtual}
                onChange={(event) =>
                  setSetupAtual(event.target.value as Setup)
                }
              >
                <option value="morsa">Morsa</option>
                <option value="vacuo">Mesa de vácuo</option>
              </select>
            </div>
          )}
        </section>

        <section className="machine-summary" aria-label="Resumo da máquina">
          <div className="machine-summary__card">
            <span className="machine-summary__icon is-blue">
              <ListChecks size={27} />
            </span>
            <div>
              <span>Peças na fila</span>
              <strong>{sequencia.length}</strong>
              <small>Aguardando produção</small>
            </div>
          </div>

          <div className="machine-summary__card">
            <span className="machine-summary__icon is-green">
              <CheckCircle2 size={27} />
            </span>
            <div>
              <span>Produzidas no histórico</span>
              <strong>{erroHistorico ? "—" : historico?.length ?? "…"}</strong>
              <small>Registros concluídos</small>
            </div>
          </div>
        </section>

        <section className="machine-actions-section">
          <div className="machine-actions-section__heading">
            <div>
              <span className="dashboard-eyebrow">Operações</span>
              <h2>Ações da máquina</h2>
            </div>
            <p>Escolha uma opção para continuar.</p>
          </div>

          <div className="machine-actions-grid">
            <ActionCard
              icon={<PlusCircle />}
              title="Adicionar fichas"
              description="Ler o QR Code da ficha com a câmera."
              onClick={controle.gravando ? undefined : () => setPagina("adicionarFichas")}
            />
            <ActionCard icon={<ListChecks />} title={controle.gravando ? "Buscando fichas…" : "Criar sequência"}
              description={processando ? "Disponível após salvar as fichas desta máquina." : "Gerar sugestão usando setup, urgência e prazo."}
              onClick={processando || controle.gravando ? undefined : criarSequencia} />
            <ActionCard icon={<Edit3 />} title="Editar sequência" description="Arrastar peças para ajustar posição." onClick={controle.gravando ? undefined : () => setPagina("editarSequencia")} />
            <ActionCard icon={<Eye />} title="Ver sequência" description="Selecionar produzidas e consultar fila." onClick={controle.gravando ? undefined : () => setPagina("verSequencia")} />
            <ActionCard icon={<History />} title="Histórico" description="Consultar peças produzidas." onClick={controle.gravando ? undefined : () => setPagina("historico")} />
          </div>
        </section>

        <footer className="dashboard-footer">
          © 2026 Tramontina · Fichas de Usinagem
        </footer>
      </main>
    </div>
  );
}
