// Real failures for the end-to-end suite, on loopback: a TCP relay in front of Postgres that can be cut, and a small
// identity provider that can stop answering. Switches: POST /db/off, /db/on, /idp/off, /idp/on.
import http from "node:http";
import net from "node:net";

const target = new URL(process.env.JANUS_E2E_DATABASE_URL.replace(/^postgresql\+\w+:/, "postgresql:"));
const port = Number(process.env.E2E_FAULTS_PORT);
const up = { db: true, idp: true };
const open = new Set();

net.createServer((client) => {
  if (!up.db) return client.destroy();
  const server = net.connect(Number(target.port || 5432), target.hostname);
  for (const [from, to] of [[client, server], [server, client]]) {
    open.add(from);
    from.on("error", () => to.destroy());
    from.on("close", () => { open.delete(from); to.destroy(); });
    from.pipe(to);
  }
}).listen(port + 1, "127.0.0.1");

http.createServer((req, res) => {
  const [, what, state] = req.url.split("/");
  if (req.method === "POST" && what in up) {
    up[what] = state === "on";
    if (!up.db) for (const socket of open) socket.destroy();
    return res.end();
  }
  if (!up.idp) return req.socket.destroy();
  const issuer = `http://127.0.0.1:${port}`;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token` }));
}).listen(port, "127.0.0.1");
