/**
 * verify-proof.ts — independently verify the hybrid signature proof.
 *
 * Fetches the window-open transaction (hybrid-signed: secp256k1 +
 * ML-DSA-87) from the public testnet REST endpoint and checks:
 *   1. tx_response.code == 0
 *   2. the tx carries a PQCHybridSignature extension
 *   3. a pqc_hybrid_verify event with status "verified"
 *
 * Usage: npm run demo:verify -- <HASH>   (or set hybridTxHash in deployments.json)
 */
import { readFileSync, existsSync } from "node:fs";

const REST = "https://api-testnet.qore.host";

function hashFromDeployments(): string | undefined {
  const path = new URL("../deployments.json", import.meta.url);
  if (!existsSync(path)) return undefined;
  const d = JSON.parse(readFileSync(path, "utf8"));
  return d.hybridTxHash as string | undefined;
}

async function main() {
  const hash = (process.argv[2] ?? hashFromDeployments() ?? "").replace(/^0x/, "");
  if (!hash) {
    console.error("No hybrid tx hash given (pass one as an argument or set hybridTxHash in deployments.json).");
    process.exit(1);
  }

  const res = await fetch(`${REST}/cosmos/tx/v1beta1/txs/${hash}`);
  if (!res.ok) {
    console.error(`REST lookup failed: HTTP ${res.status} (tx may not be final yet — wait 10s and retry)`);
    process.exit(1);
  }
  const body = await res.json();
  const text = JSON.stringify(body);
  const txResponse = body.tx_response ?? {};

  const checks: Array<[string, boolean]> = [];
  checks.push(["tx_response.code == 0", txResponse.code === 0]);
  checks.push(["PQCHybridSignature extension present", text.includes("PQCHybridSignature")]);

  const events: Array<{ type: string; attributes?: Array<{ key: string; value: string }> }> =
    txResponse.events ?? [];
  const verifyEvent = events.find((e) => e.type === "pqc_hybrid_verify");
  const status = verifyEvent?.attributes?.find((a) => a.key === "status")?.value;
  checks.push(["pqc_hybrid_verify event present", Boolean(verifyEvent)]);
  checks.push(['pqc_hybrid_verify status == "verified"', status === "verified"]);

  let ok = true;
  for (const [name, pass] of checks) {
    console.log(`${pass ? "PASS" : "FAIL"}  ${name}`);
    if (!pass) ok = false;
  }
  console.log(`\ntx: ${hash}`);
  console.log(`explorer: https://explore.qore.network (Testnet) — signature security should read quantum-safe / ML-DSA-87`);
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error(`verify-proof failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
