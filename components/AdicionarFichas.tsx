import Image from "next/image";
import { ArrowLeft, AlertTriangle, CheckCircle2 } from "lucide-react";
import { type Peca } from "@/types/peca";
import { type Machine } from "@/types/machine";
import { type Pagina } from "@/types/painel";
import LeitorQRCode from "@/components/LeitorQRCode";
import { useLeitorQRCode } from "@/hooks/useLeitorQRCode";

export default function AdicionarFichas({ maquinaSelecionada, setPagina, adicionar }: {
  maquinaSelecionada: Machine;
  setPagina: (pagina: Pagina) => void;
  adicionar: (peca: Peca) => void;
}) {
  const {
    conteudoQRCode,
    sessaoLeitor,
    fichaQRCode,
    carregandoFichaQRCode,
    erroFichaQRCode,
    statusAdicaoQRCode,
    erroAdicaoQRCode,
    contadoresLeitura,
    reiniciarLeitorQRCode,
    encerrarLoteQRCode,
    processarQRCode,
  } = useLeitorQRCode(maquinaSelecionada, setPagina, adicionar);

  return (
    <div className="machine-workspace" data-machine={maquinaSelecionada.id}>
      <div className="machine-workspace__topbar">
        <button
          type="button"
          disabled={carregandoFichaQRCode} onClick={encerrarLoteQRCode}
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

      <main className="machine-workspace__content qr-workspace__content">
        <section className="flow-header qr-header qr-header--batch">
          <div>
            <span className="flow-header__eyebrow">Adicionar fichas</span>
            <h1>Leitura rápida de fichas</h1>
            <p>
              A próxima leitura abre automaticamente após cada resultado.
            </p>
          </div>
          <div className="flow-header__summary">
            <span>Máquina selecionada</span>
            <strong>{maquinaSelecionada.numero}</strong>
          </div>
        </section>

        <section className="qr-panel">
          <div className="qr-batch-summary" aria-label="Resumo do lote">
            <span>
              <strong>{contadoresLeitura.adicionadas}</strong>
              adicionadas
            </span>
            <span>
              <strong>{contadoresLeitura.duplicadas}</strong>
              já lidas
            </span>
            <span>
              <strong>{contadoresLeitura.erros}</strong>
              erros
            </span>
          </div>

          {!conteudoQRCode ? (
            <>
              <LeitorQRCode
                key={sessaoLeitor}
                onScanSuccess={processarQRCode}
              />
              <p className="qr-panel__hint">
                Aponte para o QR Code e retire a ficha após a confirmação.
              </p>
            </>
          ) : carregandoFichaQRCode ? (
            <div className="qr-result qr-result--compact">
              <span className="qr-result__loader" aria-hidden="true" />
              <strong>Lendo e salvando ficha...</strong>
              <span>Aguarde a confirmação antes de trocar a ficha.</span>
            </div>
          ) : erroFichaQRCode ? (
            <div className="qr-result qr-result--compact">
              <span className="qr-result__error-icon">
                <AlertTriangle size={34} />
              </span>
              <strong>Não foi possível ler a ficha</strong>
              <span>{erroFichaQRCode}</span>
              <div className="qr-result__actions">
                <button
                  type="button"
                  className="flow-button is-primary"
                  onClick={reiniciarLeitorQRCode}
                >
                  Tentar novamente
                </button>
              </div>
            </div>
          ) : fichaQRCode ? (
            <div className={`qr-result qr-result--compact is-${statusAdicaoQRCode}`}>
              {statusAdicaoQRCode === "erro" ? (
                <span className="qr-result__error-icon">
                  <AlertTriangle size={34} />
                </span>
              ) : (
                <span className="qr-result__icon">
                  <CheckCircle2 size={34} />
                </span>
              )}

              <strong>
                {statusAdicaoQRCode === "adicionada" && "Ficha lida com sucesso"}
                {statusAdicaoQRCode === "duplicada" && "Ficha já lida"}
                {statusAdicaoQRCode === "atualizada" && "Ficha já lida — prazo atualizado"}
                {statusAdicaoQRCode === "erro" && "Erro ao salvar ficha"}
              </strong>
              <span>
                {fichaQRCode.desenho || "Sem desenho"} · MES {fichaQRCode.ordemMes || "-"}
              </span>

              {statusAdicaoQRCode === "erro" ? (
                <>
                  <span>{erroAdicaoQRCode}</span>
                  <button
                    type="button"
                    className="flow-button is-primary"
                    onClick={reiniciarLeitorQRCode}
                  >
                    Tentar novamente
                  </button>
                </>
              ) : (
                <span className="qr-result__next">Preparando próxima leitura...</span>
              )}
            </div>
          ) : null}

          <button
            type="button"
            className="flow-button is-secondary qr-batch-finish"
            disabled={carregandoFichaQRCode} onClick={encerrarLoteQRCode}
          >
            Encerrar lote
          </button>
        </section>
      </main>
    </div>
  );
}
