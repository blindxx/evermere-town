// A real, empty Redis for one test file, reached the way the site reaches its
// database. It listens on a private socket, never on the network, and is thrown
// away afterwards. Without redis-server these tests are skipped, for example in
// the Vercel build. Preview QA sets REQUIRE_REDIS so that they can never be
// skipped there without anyone noticing.
const { spawn } = require("node:child_process"),
  fs = require("node:fs"),
  net = require("node:net"),
  os = require("node:os"),
  path = require("node:path");

// One reply from the front of the bytes, and where it ends. Null if incomplete.
function parse(bytes, at = 0) {
  const end = bytes.indexOf("\r\n", at);
  if (end < 0) return null;
  const type = String.fromCharCode(bytes[at]),
    head = bytes.toString("utf8", at + 1, end),
    next = end + 2,
    size = Number(head);
  if (type === "-") return [{ error: head }, next];
  if (type === ":") return [size, next];
  if (type === "+") return [head, next];
  if (size < 0) return [null, next];
  if (type === "$")
    return bytes.length < next + size + 2
      ? null
      : [bytes.toString("utf8", next, next + size), next + size + 2];
  const list = [];
  let from = next;
  for (let i = 0; i < size; i++) {
    const item = parse(bytes, from);
    if (!item) return null;
    list.push(item[0]);
    from = item[1];
  }
  return [list, from];
}
async function openRedis() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "evermere-redis-")),
    socketPath = path.join(folder, "s"),
    server = spawn(
      "redis-server",
      ["--port", "0", "--unixsocket", socketPath, "--save", "", "--appendonly", "no"],
      { stdio: "ignore", cwd: folder },
    );
  const failed = new Promise((_, reject) => server.on("error", reject));
  const ready = (async () => {
    for (let i = 0; i < 200 && !fs.existsSync(socketPath); i++)
      await new Promise((r) => setTimeout(r, 25));
    if (!fs.existsSync(socketPath)) throw Error("Redis did not start.");
  })();
  try {
    await Promise.race([ready, failed]);
  } catch (error) {
    server.kill();
    fs.rmSync(folder, { recursive: true, force: true });
    if (error.code === "ENOENT" && !process.env.REQUIRE_REDIS) return null;
    throw error;
  }
  const command = (parts) =>
    new Promise((resolve, reject) => {
      const socket = net.connect(socketPath);
      let bytes = Buffer.alloc(0);
      socket.on("error", reject);
      socket.on("data", (more) => {
        bytes = Buffer.concat([bytes, more]);
        const reply = parse(bytes);
        if (!reply) return;
        socket.end();
        resolve(reply[0]);
      });
      socket.write(
        "*" +
          parts.length +
          "\r\n" +
          parts.map((p) => "$" + Buffer.byteLength(p) + "\r\n" + p + "\r\n").join(""),
      );
    });
  return {
    command,
    // The provider's REST replies: a refused command is a 400 with an error.
    async fetcher(url, init) {
      const result = await command(JSON.parse(init.body).map(String));
      return result?.error
        ? { ok: false, status: 400, json: async () => result }
        : { ok: true, status: 200, json: async () => ({ result }) };
    },
    async close() {
      const gone = new Promise((resolve) => server.on("exit", resolve));
      server.kill();
      await gone;
      fs.rmSync(folder, { recursive: true, force: true });
    },
  };
}
module.exports = { openRedis };
