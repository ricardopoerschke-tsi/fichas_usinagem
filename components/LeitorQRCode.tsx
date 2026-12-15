"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  Html5Qrcode,
  Html5QrcodeSupportedFormats,
} from "html5-qrcode";

interface LeitorQRCodeProps {
  onScanSuccess: (textoDecodificado: string) => void;
}

export default function LeitorQRCode({ onScanSuccess }: LeitorQRCodeProps) {
  const leitorId = `leitor-qr-${useId().replace(/:/g, "")}`;
  const callbackRef = useRef(onScanSuccess);
  const leituraConcluidaRef = useRef(false);
  const [erroCamera, setErroCamera] = useState("");

  useEffect(() => {
    callbackRef.current = onScanSuccess;
  }, [onScanSuccess]);

  useEffect(() => {
    let componenteAtivo = true;
    let encerramentoAtual: Promise<void> | null = null;
    const scanner = new Html5Qrcode(leitorId, {
      verbose: false,
      formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      experimentalFeatures: {
        useBarCodeDetectorIfSupported: true,
      },
    });

    async function encerrarScanner() {
      if (encerramentoAtual) {
        await encerramentoAtual;
      }

      const encerramento = (async () => {
        if (scanner.isScanning) {
          await scanner.stop().catch(() => undefined);
        }

        try {
          scanner.clear();
        } catch {
          // O elemento pode já ter sido limpo por uma finalização concorrente.
        }
      })();
      encerramentoAtual = encerramento;

      try {
        await encerramento;
      } finally {
        if (encerramentoAtual === encerramento) {
          encerramentoAtual = null;
        }
      }
    }

    async function iniciarCamera() {
      try {
        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 8,
            disableFlip: true,
            videoConstraints: {
              facingMode: { ideal: "environment" },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          async (decodedText) => {
            if (leituraConcluidaRef.current) return;

            leituraConcluidaRef.current = true;
            await encerrarScanner();

            if (componenteAtivo) {
              callbackRef.current(decodedText);
            }
          },
          () => {
            // A ausência de um QR Code em um quadro é esperada durante a leitura.
          }
        );

        if (!componenteAtivo) {
          await encerrarScanner();
        }
      } catch (error) {
        console.error("Não foi possível iniciar a câmera:", error);

        if (componenteAtivo) {
          setErroCamera(
            "Não foi possível abrir a câmera. Verifique a permissão do navegador e tente novamente."
          );
        }
      }
    }

    // Adia um ciclo para que a montagem de verificação do React em
    // desenvolvimento seja cancelada antes de solicitar a câmera.
    const inicioId = window.setTimeout(() => {
      void iniciarCamera();
    }, 0);

    return () => {
      componenteAtivo = false;
      window.clearTimeout(inicioId);
      void encerrarScanner();
    };
  }, [leitorId]);

  return (
    <div className="qr-reader">
      <div id={leitorId} className="qr-reader__camera" />
      {erroCamera && <p className="qr-reader__error">{erroCamera}</p>}
    </div>
  );
}
