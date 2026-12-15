import { readFileSync } from "node:fs";
import { createServer } from "node:https";
import { resolve } from "node:path";
import next from "next";

const hostname = "0.0.0.0";
const port = Number(process.env.PORT || 3000);
const app = next({ dev: false, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();

const server = createServer(
  {
    key: readFileSync(resolve("certificates/fichas-usinagem-key.pem")),
    cert: readFileSync(resolve("certificates/fichas-usinagem-cert.pem")),
  },
  (request, response) => handle(request, response)
);

server.listen(port, hostname, () => {
  console.log(`Fichas de Usinagem disponível em https://localhost:${port}`);
});
