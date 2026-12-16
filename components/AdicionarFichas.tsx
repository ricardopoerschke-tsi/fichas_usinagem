import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import { useRef, useState } from "react";
import { type Machine } from "@/types/machine";
import { type Pagina } from "@/types/painel";
import LeitorQRCode from "@/components/LeitorQRCode";
import { type ControleQR, falhou, emAndamento } from "@/hooks/useLeitorQRCode";

export default function AdicionarFichas({ maquinaSelecionada, setPagina, qr }: {
  maquinaSelecionada: Machine;
  setPagina: (pagina: Pagina) => void;
  qr: ControleQR;
}) {
  const [lote] = useState(() => crypto.randomUUID());
  const codigos = useRef(new Set<string>());
  const leituras = qr.leituras.filter(item => item.lote === lote);
  const erros = leituras.filter(falhou);
  const pendentes = leituras.filter(emAndamento).length;
  const enviando = leituras.some(item => item.status === "Enviando");
  const ultima = leituras.findLast(item => !emAndamento(item) && !falhou(item));

  function processarQRCode(texto: string) {
    const codigo = texto.trim();
    if (!codigo || codigos.current.has(codigo)) return;
    codigos.current.add(codigo);
    qr.capturar(maquinaSelecionada.id, lote, codigo, codigos.current.size);
  }

  function encerrarLoteQRCode() {
    if (!enviando) setPagina("maquina");
  }

  return (
    <div className="machine-workspace" data-machine={maquinaSelecionada.id}>
      <div className="machine-workspace__topbar">
        <button
          type="button"
          disabled={enviando} onClick={encerrarLoteQRCode}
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
              Passe uma ficha por vez. Troque assim que o contador subir.
            </p>
          </div>
          <div className="flow-header__summary">
            <span>Máquina selecionada</span>
            <strong>{maquinaSelecionada.numero}</strong>
          </div>
        </section>

        <section className="qr-panel">
          <div className="qr-batch-summary" aria-label="Resumo do lote">
            <span><strong>{pendentes}</strong>pendentes</span>
            <span><strong>{leituras.filter(item => item.status === "Adicionada").length}</strong>adicionadas</span>
            <span><strong>{leituras.filter(item => item.status === "Já lida").length}</strong>já lidas</span>
            <span><strong>{erros.length}</strong>erros</span>
          </div>

          <div className="qr-live">
            <LeitorQRCode onScanSuccess={processarQRCode} />
            {leituras.length > 0 && (
              <span key={leituras.length} className="qr-flash" aria-hidden="true" />
            )}
          </div>
          <p className="qr-count" role="status">
            {leituras.length ? `Capturadas: ${leituras.length} · Passe a próxima` : "Aponte para o primeiro QR Code"}
          </p>
          <p className="qr-panel__hint">
            {enviando ? "Enviando ao computador… " : pendentes > 0 && "Recebido pelo computador. Pode encerrar o lote. "}
            {ultima && `${ultima.status} · ${ultima.detalhe}`}
          </p>
          {erros.map(item => (
            <div key={item.id} className="qr-reader__error" role="alert">
              <p>Ficha {item.numero} · {item.status} · {item.detalhe}</p>
              <button type="button" className="flow-button is-primary" onClick={() => qr.repetir(item)}>
                Tentar novamente
              </button>
            </div>
          ))}

          <button
            type="button"
            className="flow-button is-secondary qr-batch-finish"
            disabled={enviando} onClick={encerrarLoteQRCode}
          >
            {enviando ? "Enviando ao computador…" : "Encerrar lote"}
          </button>
        </section>
      </main>
    </div>
  );
}
