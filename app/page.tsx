"use client";

import { useState } from "react";
import { useNavegacao } from "@/hooks/useNavegacao";
import type { Setup } from "@/types/painel";
import { Notificacoes } from "@/components/Notificacoes";
import { Configuracoes } from "@/components/Configuracoes";
import { Painel } from "@/components/Painel";
import { Maquina } from "@/components/Maquina";
import { useFilas } from "@/hooks/useFilas";
import { useLeitorQRCode, emAndamento, falhou } from "@/hooks/useLeitorQRCode";

export default function Sequenciador() {
  const [setupAtual, setSetupAtual] = useState<Setup>("morsa");
  const {
    estados, horarios, conflitos, recarregar, atualizarPainel, carregarProducao,
    filas, historicos, abrirMaquina, atualizarFila, atualizarHistorico,
    erros, carregando, pendentesDeSalvar, adicionarQR,
  } = useFilas();
  const qr = useLeitorQRCode(adicionarQR);
  const enviando = qr.leituras.some(item => item.status === "Enviando");
  const pendentes = qr.leituras.filter(emAndamento);
  const falhas = qr.leituras.filter(falhou);
  const { pagina, maquina, abrir, setPagina } = useNavegacao(
    abrirMaquina, pendentesDeSalvar.length > 0 || enviando
  );

  function renderizarTela() {
    if (pagina === "configuracoes") return <Configuracoes setPagina={setPagina} />;
    if (pagina === "home" || !maquina) {
      return <Painel horarios={horarios} historicos={historicos} atualizar={() => atualizarPainel(true)}
        carregarProducao={carregarProducao} erros={erros} pecasPorMaquina={filas} setPagina={setPagina} abrir={abrir} />;
    }

    if (carregando[maquina.id] || erros[maquina.apiFila] || !filas[maquina.id]) {
      return (
        <main className="machine-workspace">
          <button className="machine-back-button" onClick={() => setPagina("home")}>Voltar</button>
          <p role="status">{erros[maquina.apiFila]
            ? "Erro ao carregar a fila"
            : "Carregando fila"} da máquina {maquina.numero}</p>
        </main>
      );
    }

    const conflito = conflitos[maquina.id];
    if (conflito) {
      return (
        <main className="machine-workspace">
          <section className="machine-workspace__content conflito">
            <h1>Rascunho da máquina {maquina.numero}</h1>
            <p>A fila mudou ou contém referências ambíguas. A ordem local foi preservada e não foi aplicada à planilha.</p>
            <a download={`rascunho-${maquina.id}.json`} href={"data:application/json;charset=utf-8," + encodeURIComponent(conflito)}>Baixar rascunho</a>
            <button onClick={() => recarregar(maquina)}>Usar fila da planilha</button>
            <button onClick={() => setPagina("home")}>Voltar</button>
          </section>
        </main>
      );
    }
    if ((pagina === "editarSequencia" || pagina === "verSequencia") &&
        pendentes.some(item => item.maquinaId === maquina.id)) {
      return (
        <main className="machine-workspace">
          <button className="machine-back-button" onClick={() => setPagina("maquina")}>Voltar</button>
          <p role="status">A sequência será exibida quando as fichas desta máquina forem processadas.</p>
        </main>
      );
    }
    return (
      <Maquina
        key={maquina.id}
        qr={qr}
        maquina={maquina}
        pagina={pagina}
        setPagina={setPagina}
        fila={estados[maquina.id]}
        recarregar={() => recarregar(maquina)}
        alterar={(acao) => atualizarFila(maquina.id, acao)}
        historico={historicos[maquina.id]}
        erroHistorico={erros[maquina.apiHistorico]}
        atualizarHistorico={() => atualizarHistorico(maquina)}
        setupAtual={setupAtual}
        setSetupAtual={setSetupAtual}
      />
    );
  }

  return (
    <>
      <Notificacoes />
      {pagina !== "adicionarFichas" && (pendentes.length > 0 || falhas.length > 0) && (
        <aside className="qr-progress" role="status">
          {pendentes.length > 0 && (
            <strong>
              {enviando ? "Enviando ao computador. Mantenha a página aberta."
                : qr.offline ? "Sem conexão para consultar o andamento."
                : "O computador está salvando. Pode fechar a página."}
              {" "}Pendentes ({pendentes.length}) · Máquina {Array.from(new Set(pendentes.map(l => l.maquinaId))).join(", ")}
            </strong>
          )}
          {falhas.map(item => (
            <div key={item.id}>
              Máquina {item.maquinaId} · Ficha {item.numero} · {item.status} · {item.detalhe}
              <button onClick={() => qr.repetir(item)}>Tentar novamente</button>
              <button onClick={() => {
                if (window.confirm("Remover este aviso sem reenviar a ficha?")) qr.descartar(item);
              }}>Dispensar</button>
            </div>
          ))}
        </aside>
      )}
      {pendentesDeSalvar.length > 0 && (
        <aside className="aviso-rascunho" role="status">
          <strong>Sequência não salva</strong>
          <span>{pendentesDeSalvar.length === 1 ? "Máquina" : "Máquinas"} {pendentesDeSalvar.join(", ")}</span>
          <span>Use “Salvar sequência” para enviar as alterações à planilha.</span>
        </aside>
      )}
      {renderizarTela()}
    </>
  );
}
