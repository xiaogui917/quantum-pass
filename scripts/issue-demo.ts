/**
 * End-to-end demo: issue a Quantum Pass on the QoreChain testnet and
 * verify it through the verifier path (getPass -> computePassHash ->
 * verifyPass). Requires a live EVM window (see scripts/window.ts) and a
 * deployed QuantumPass contract (deployments.json).
 *
 *   npm run demo:issue
 */
import { readFileSync, writeFileSync } from "node:fs";

import { qorechainTestnet } from "@qorechain/evm";
import {
  createPublicClient,
  createWalletClient,
  http,
  isAddress,
  parseEventLogs,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { quantumPassAbi } from "../src/config.js";

const LABEL = "Quantum Pass demo holder";
const TTL_SECONDS = 7n * 24n * 60n * 60n;

type Deployments = {
  network: string;
  quantumPass: string;
  hybridTxHash?: string;
  issueTxHash?: string;
  passId?: string;
};

const deployments = JSON.parse(readFileSync("deployments.json", "utf8")) as Deployments;
if (!isAddress(deployments.quantumPass)) {
  console.error("deployments.json: quantumPass is not a valid address. Deploy first.");
  process.exit(1);
}
const contract = deployments.quantumPass as `0x${string}`;

const privateKey = process.env.PRIVATE_KEY;
if (!privateKey || !/^(0x)?[0-9a-fA-F]{64}$/.test(privateKey)) {
  console.error("PRIVATE_KEY missing or malformed in .env (expected 64 hex chars).");
  process.exit(1);
}
const account = privateKeyToAccount(
  (privateKey.startsWith("0x") ? privateKey : `0x${privateKey}`) as `0x${string}`,
);

const publicClient = createPublicClient({
  chain: qorechainTestnet,
  transport: http(),
});
const walletClient = createWalletClient({
  account,
  chain: qorechainTestnet,
  transport: http(),
});

const block = await publicClient.getBlock();
const expiresAt = block.timestamp + TTL_SECONDS;
const passHash = await publicClient.readContract({
  address: contract,
  abi: quantumPassAbi,
  functionName: "computePassHash",
  args: [account.address, LABEL, expiresAt],
});
console.log(`holder   ${account.address}`);
console.log(`label    ${LABEL}`);
console.log(`expires  ${new Date(Number(expiresAt) * 1000).toISOString()}`);
console.log(`passHash ${passHash}`);

const hash = await walletClient.writeContract({
  address: contract,
  abi: quantumPassAbi,
  functionName: "issuePass",
  args: [account.address, passHash, expiresAt],
});
console.log(`issue tx ${hash}`);
const receipt = await publicClient.waitForTransactionReceipt({ hash });
if (receipt.status !== "success") {
  console.error("issue transaction reverted");
  process.exit(1);
}
const events = parseEventLogs({
  abi: quantumPassAbi,
  logs: receipt.logs,
  eventName: "PassIssued",
});
const passId = events[0]?.args.passId;
if (passId === undefined) {
  console.error("PassIssued event not found in receipt — wrong contract address?");
  process.exit(1);
}
console.log(`passId   ${passId.toString()}`);

// Verifier path: read the pass back, recompute its hash, verify on chain.
const pass = await publicClient.readContract({
  address: contract,
  abi: quantumPassAbi,
  functionName: "getPass",
  args: [passId],
});
const recomputed = await publicClient.readContract({
  address: contract,
  abi: quantumPassAbi,
  functionName: "computePassHash",
  args: [pass.holder, LABEL, pass.expiresAt],
});
const valid = await publicClient.readContract({
  address: contract,
  abi: quantumPassAbi,
  functionName: "verifyPass",
  args: [passId, recomputed],
});
console.log(`verify   ${valid ? "VALID PASS" : "INVALID PASS"}`);
if (!valid) process.exit(1);

// Record only after the pass is confirmed valid on chain.
deployments.issueTxHash = hash;
deployments.passId = passId.toString();
writeFileSync("deployments.json", `${JSON.stringify(deployments, null, 2)}\n`);
console.log("deployments.json updated");
