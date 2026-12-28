// GitHub out of connections, as Deploy #1561 met it on 2026-12-27. The status
// line is recorded, from that run's log (#412), where raw.githubusercontent.com
// gave it. As an answer to git's clone it's made up: none has been seen there.
// Real git asks this server, so what git says of the answer is git's own.
import { createServer } from "node:http";

export async function startMaxedOutGitHub() {
  let asked = 0;
  const server = createServer((_, response) => {
    asked += 1;
    response.writeHead(503, "Backend.max_conn reached");
    response.end();
  });
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve())
  );
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("The server has no port");
  }
  return {
    url: `http://127.0.0.1:${address.port}/jesters-privilege.git`,
    asked: () => asked,
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
