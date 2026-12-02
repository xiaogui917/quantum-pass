/**
 * Re-check a hybrid-signed transaction against the public QoreChain
 * testnet REST endpoint. This is the Quantum Pass proof check:
 *
 *   1. the transaction succeeded (tx_response.code == 0)
 *   2. it carries a PQCHybridSignature extension (secp256k1 + ML-DSA-87)
 *   3. validators emitted pqc_hybrid_verify with status "verified"
 *   4. optionally: the sender matches an expected qor1 address
 *
 *   npm run demo:verify -- <TX_HASH> [EXPECTED_QOR1_SENDER]
 *
 * With no arguments the hash (and sender, if present) are read from
 * deployments.json. No keys needed — anyone can run this.
 */
import { existsSync, readFileSync } from "node:fs";

const REST = "https://api-testnet.qore.host";

function fail(message: string): never {
  console.error(`FAIL  ${message}`);
  process.exit(1);
}

let hash = process.argv[2];
let expectedSender = process.argv[3];
if (!hash && existsSync("deployments.json")) {
  const deployments = JSON.parse(readFileSync("deployments.json", "utf8")) as {
    hybridTxHash?: string;
    issuerQor1?: string;
  };
  hash = deployments.hybridTxHash;
  expectedSender = expectedSender ?? deployments.issuerQor1;
}
if (!hash) fail("no transaction hash given and deployments.json has none");
hash = hash.replace(/^0x/i, "");
if (!/^[0-9a-fA-F]{64}$/.test(hash)) fail(`malformed transaction hash: ${hash}`);

const res = await fetch(`${REST}/cosmos/tx/v1beta1/txs/${hash}`);
if (!res.ok) fail(`REST lookup returned HTTP ${res.status}`);
const body = (await res.json()) as {
  tx_response?: {
    code?: number;
    txhash?: string;
    events?: Array<{
      type: string;
      attributes?: Array<{ key: string; value: string }>;
    }>;
  };
  tx?: {
    body?: {
      extension_options?: Array<{ "@type"?: string }>;
      non_critical_extension_options?: Array<{ "@type"?: string }>;
      messages?: Array<{ "@type"?: string; from_address?: string; sender?: string }>;
    };
  };
};

const txResponse = body.tx_response;
if (!txResponse) fail("response has no tx_response");
if (txResponse.code !== 0) fail(`tx_response.code is ${txResponse.code}, expected 0`);
console.log("PASS  transaction succeeded (code 0)");

const extensions = [
  ...(body.tx?.body?.extension_options ?? []),
  ...(body.tx?.body?.non_critical_extension_options ?? []),
];
const hasHybridExtension = extensions.some((ext) =>
  (ext["@type"] ?? "").includes("PQCHybridSignature"),
);
if (!hasHybridExtension) fail("no PQCHybridSignature extension on the transaction");
console.log("PASS  PQCHybridSignature extension present (secp256k1 + ML-DSA-87)");

const hybridEvents = (txResponse.events ?? []).filter(
  (event) => event.type === "pqc_hybrid_verify",
);
if (hybridEvents.length === 0) fail("no pqc_hybrid_verify event");
for (const event of hybridEvents) {
  const status = event.attributes?.find((attr) => attr.key === "status")?.value;
  if (status !== "verified") {
    fail(`pqc_hybrid_verify status is ${JSON.stringify(status)}, expected "verified"`);
  }
}
console.log(`PASS  pqc_hybrid_verify status=verified (${hybridEvents.length} event(s))`);

if (expectedSender) {
  const senders = (body.tx?.body?.messages ?? [])
    .map((msg) => msg.from_address ?? msg.sender)
    .filter(Boolean);
  if (!senders.includes(expectedSender)) {
    fail(`sender ${JSON.stringify(senders)} does not include expected ${expectedSender}`);
  }
  console.log(`PASS  sender matches ${expectedSender}`);
}

console.log(`\nHybrid proof verified for tx ${hash}`);
