import { createSandboxReceiver } from "./receiver.mjs";
const TOKEN_SHA256 = "bf153272631aed35219b357bb27b4f8564c2f44ac058f1ff378845a16f381c24";

Deno.serve(createSandboxReceiver({
  tokenSha256: TOKEN_SHA256,
  getEnv: (name: string) => Deno.env.get(name),
  fetchImpl: fetch,
  cryptoImpl: crypto,
}));
