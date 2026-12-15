import { useState, useEffect, useRef } from "react";
import { type Peca } from "@/types/peca";
import { type Machine } from "@/types/machine";
import { type Pagina } from "@/types/painel";
import { extrairLargura } from "@/lib/fichas";

type FichaQRCode = {
  quantidadeCorte: string;
  quantidade: string;
  material: string;
  dimensoes: string;
  observacoes: string;
  desenho: string;
  descricao: string;
  projeto: string;
  ordemFabricacao: string;
  referencia: string;
  numeroMaquina: string;
  secao: string;
  solicitacao: string;
  codigoGpp: string;
  materialUrgente: string;
  peso: string;
  motivo: string;
  responsavel: string;
  ordemMes: string;
  dataSolicitado: string;
  prazoUsinagem: string;
  dataEntrada: string;
};

export function useLeitorQRCode(
  maquinaSelecionada: Machine,
  setPagina: (pagina: Pagina) => void,
  adicionar: (peca: Peca) => void,
) {
  const [conteudoQRCode, setConteudoQRCode] = useState("");
  const [sessaoLeitor, setSessaoLeitor] = useState(0);
  const [fichaQRCode, setFichaQRCode] = useState<FichaQRCode | null>(null);
  const [carregandoFichaQRCode, setCarregandoFichaQRCode] = useState(false);
  const [erroFichaQRCode, setErroFichaQRCode] = useState("");
  const [statusAdicaoQRCode, setStatusAdicaoQRCode] = useState<
    "" | "salvando" | "adicionada" | "duplicada" | "atualizada" | "erro"
  >("");
  const [erroAdicaoQRCode, setErroAdicaoQRCode] = useState("");
  const [contadoresLeitura, setContadoresLeitura] = useState({
    adicionadas: 0,
    duplicadas: 0,
    erros: 0,
  });
  const proximaLeituraRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (proximaLeituraRef.current !== null) {
        window.clearTimeout(proximaLeituraRef.current);
      }
    };
  }, []);

  function reiniciarLeitorQRCode() {
    if (proximaLeituraRef.current !== null) {
      window.clearTimeout(proximaLeituraRef.current);
      proximaLeituraRef.current = null;
    }

    setConteudoQRCode("");
    setFichaQRCode(null);
    setErroFichaQRCode("");
    setCarregandoFichaQRCode(false);
    setStatusAdicaoQRCode("");
    setErroAdicaoQRCode("");
    setSessaoLeitor((atual) => atual + 1);
  }

  function agendarProximaLeitura() {
    if (proximaLeituraRef.current !== null) {
      window.clearTimeout(proximaLeituraRef.current);
    }

    proximaLeituraRef.current = window.setTimeout(() => {
      proximaLeituraRef.current = null;
      reiniciarLeitorQRCode();
    }, 1200);
  }

  function encerrarLoteQRCode() {
    reiniciarLeitorQRCode();
    setPagina("maquina");
  }

  function vibrarLeitura(tipo: "sucesso" | "duplicada" | "erro") {
    if (!("vibrate" in navigator)) return;

    const padrao =
      tipo === "sucesso"
        ? 80
        : tipo === "duplicada"
          ? [60, 70, 60]
          : [180, 90, 180];

    navigator.vibrate(padrao);
  }

  async function processarQRCode(texto: string) {
    let fichaFoiCarregada = false;

    setConteudoQRCode(texto);
    setFichaQRCode(null);
    setErroFichaQRCode("");
    setCarregandoFichaQRCode(true);
    setStatusAdicaoQRCode("");
    setErroAdicaoQRCode("");

    try {
      const response = await fetch("/api/fichas/qrcode", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ urlQr: texto }),
      });
      const result = await response.json();

      if (!response.ok || !result?.success || !result?.ficha) {
        throw new Error(result?.error || "Não foi possível carregar a ficha");
      }

      const ficha = result.ficha as FichaQRCode;
      fichaFoiCarregada = true;
      setFichaQRCode(ficha);
      setStatusAdicaoQRCode("salvando");

      const responseAdicao = await fetch("/api/fichas/adicionar", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          maquinaId: maquinaSelecionada.id,
          ficha,
        }),
      });
      const resultadoAdicao = await responseAdicao.json();

      if (!responseAdicao.ok || !resultadoAdicao?.success) {
        throw new Error(
          resultadoAdicao?.error || "Não foi possível adicionar a ficha à fila"
        );
      }

      if (resultadoAdicao.duplicada) {
        setStatusAdicaoQRCode(
          resultadoAdicao.atualizada ? "atualizada" : "duplicada"
        );
        vibrarLeitura("duplicada");
        setContadoresLeitura((atual) => ({
          ...atual,
          duplicadas: atual.duplicadas + 1,
        }));
        agendarProximaLeitura();
      } else {
        setStatusAdicaoQRCode("adicionada");
        vibrarLeitura("sucesso");
        setContadoresLeitura((atual) => ({
          ...atual,
          adicionadas: atual.adicionadas + 1,
        }));
        agendarProximaLeitura();

        adicionar({
          desenho: ficha.desenho,
          descricao: ficha.descricao,
          dimensoes: ficha.dimensoes,
          largura: extrairLargura(ficha.dimensoes),
          prazo: ficha.prazoUsinagem || ficha.dataEntrada,
          quantidade: ficha.quantidade,
          ordem: ficha.ordemFabricacao,
          ordemMes: ficha.ordemMes,
          observacoes: [
            ficha.observacoes,
            ficha.referencia ? `Referência: ${ficha.referencia}` : "",
          ]
            .filter(Boolean)
            .join(" | "),
          material: ficha.material,
          urgente: Boolean(ficha.materialUrgente.trim()) &&
            normalizarTexto(ficha.materialUrgente) !== "nao se aplica",
        });
      }
    } catch (error) {
      const mensagem =
        error instanceof Error ? error.message : "Não foi possível carregar a ficha";

      if (fichaFoiCarregada) {
        setStatusAdicaoQRCode("erro");
        setErroAdicaoQRCode(mensagem);
      } else {
        setErroFichaQRCode(mensagem);
      }

      setContadoresLeitura((atual) => ({
        ...atual,
        erros: atual.erros + 1,
      }));
      vibrarLeitura("erro");
    } finally {
      setCarregandoFichaQRCode(false);
    }
  }

  return {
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
  };
}

function normalizarTexto(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}
