import { readFileSync } from "node:fs";
import { createServer, request } from "node:https";
import { resolve } from "node:path";
import next from "next";

const hostname = "0.0.0.0";
const port = Number(process.env.PORT || 3000);
const app = next({ dev: false, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();

const cert = readFileSync(resolve("certificates/fichas-usinagem-cert.pem"));
const server = createServer(
  {
    key: readFileSync(resolve("certificates/fichas-usinagem-key.pem")),
    cert,
  },
  (request, response) => handle(request, response)
);

server.listen(port, hostname, () => {
  console.log(`Fichas de Usinagem disponível em https://localhost:${port}`);
  // Inicializa a fila persistida mesmo se o celular estiver desconectado.
  const inicio = request({
    hostname: "127.0.0.1", port, ca: cert, allowPartialTrustChain: true,
    path: "/api/fichas/lotes", method: "POST",
    headers: { "Content-Type": "application/json" },
  }, resposta => {
    resposta.resume();
    if (resposta.statusCode !== 200) console.error("Erro ao retomar leituras", resposta.statusCode);
  });
  inicio.on("error", erro => console.error("Erro ao retomar leituras", erro));
  inicio.end(JSON.stringify({ ids: [] }));
});
