import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";
export default async function setup() {
  const first = await start();
  const token = randomBytes(32).toString("hex");
  try {
    const second = await start(token);
    process.env.PH_TEST_ADMIN = token;
    return async () => {
      await Promise.all([first(), second()]);
    };
  } catch (e) {
    await first();
    throw e;
  }
}
async function start(token = "") {
  const command =
    process.env.PH_PYTHON ||
    (process.platform === "win32" ? ".venv/Scripts/python.exe" : "python");
  const child = spawn(command, ["-m", "scripts.ui_fixture"], {
    cwd: resolve(".."),
    env: { ...process.env, PH_TEST_ADMIN: token },
    windowsHide: true,
    stdio: ["pipe", "pipe", "inherit"],
  });
  const exit = once(child, "exit");
  const port = await Promise.race([
    once(child.stdout, "data").then(([v]) => Number(String(v).trim())),
    exit.then(() => 0),
  ]);
  if (!port) throw Error("Could not start isolated fixture");
  const url = "http://127.0.0.1:" + port;
  process.env[token ? "PH_TEST_ORG" : "PH_TEST_URL"] = url;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(url)).ok)
        return async () => {
          child.stdin.end("stop\n");
          await exit;
        };
    } catch {}
    await new Promise((r) => setTimeout(r, 80));
  }
  child.stdin.end();
  throw Error("Fixture did not become ready");
}
