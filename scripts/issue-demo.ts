/**
 * issue-demo.ts — end-to-end Quantum Pass demo on the QoreChain testnet.
 *
 * Prerequisites (see README):
 *   1. .env filled (PRIVATE_KEY + QORE_PQC_RECOVERY_CODE, throwaway testnet account)
 *   2. npm run window register   (once: registers the ML-DSA-87 key)
 *   3. npm run window open       (hybrid-signed; opens the EVM window)
 *   4. npm run deploy:testnet    (deploys QuantumPass inside the window)
 *   5. deployments.json contains { "quantumPass": "0x..." }
 *
 * This script issues one pass to the deployer account, reads it back and
 * verifies it on chain, then records the result in deployments.json.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

import { qorechainTestnet } from "@qorechain/evm";
import {
  createPublicClient,
  createWalletClient,
  http,
  parseEventLogs,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { quantumPassAbi } from "../src/config.js";

const DEPLOYMENTS = new URL("../deployments.json", import.meta.url);

function loadDeployments(): Record<string, string> {
  if (!existsSync(DEPLOYMENTS)) return {};
  return JSON.parse(readFileSync(DEPLOYMENTS, "utf8"));
}

async function main() {
  const deployments = loadDeployments();
  const contract = deployments.quantumPass as `0x${string}` | undefined;
  if (!contract) {
    console.error(
      "deployments.json has no quantumPass address yet.\n" +
        "Run: npm run window register && npm run window open && npm run deploy:testnet\n" +
        'then put the deployed address into deployments.json as { "quantumPass": "0x..." }.',
    );
    process.exit(1);
  }
  const pk = process.env.PRIVATE_KEY as Hex | undefined;
  if (!pk) {
    console.error("PRIVATE_KEY is not set (expected via --env-file=.env).");
    process.exit(1);
  }

  const account = privateKeyToAccount(pk);
  const publicClient = createPublicClient({ chain: qorechainTestnet, transport: http() });
  const walletClient = createWalletClient({ account, chain: qorechainTestnet, transport: http() });

  const ttlSeconds = 7n * 24n * 60n * 60n;
  const block = await publicClient.getBlock();
  const expiresAt = block.timestamp + ttlSeconds;
  const label = "Quantum Pass demo holder";

  const passHash = await publicClient.readContract({
    address: contract,
    abi: quantumPassAbi,
    functionName: "computePassHash",
    args: [account.address, label, expiresAt],
  });
  console.log(`holder:    ${account.address}`);
  console.log(`label:     ${label}`);
  console.log(`expiresAt: ${expiresAt} (${new Date(Number(expiresAt) * 1000).toISOString()})`);
  console.log(`passHash:  ${passHash}`);

  const txHash = await walletClient.writeContract({
    address: contract,
    abi: quantumPassAbi,
    functionName: "issuePass",
    args: [account.address, passHash, ttlSeconds],
  });
  console.log(`issue tx:  ${txHash}`);
  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") {
    console.error("issuePass transaction reverted.");
    process.exit(1);
  }

  const events = parseEventLogs({ abi: quantumPassAbi, logs: receipt.logs, eventName: "PassIssued" });
  const passId = events[0]?.args.passId;
  console.log(`passId:    ${passId}`);

  const valid = await publicClient.readContract({
    address: contract,
    abi: quantumPassAbi,
    functionName: "verifyPass",
    args: [passId, passHash],
  });
  console.log(`verifyPass(${passId}): ${valid}`);

  deployments.passId = String(passId);
  deployments.issueTxHash = txHash;
  deployments.holder = account.address;
  writeFileSync(DEPLOYMENTS, JSON.stringify(deployments, null, 2) + "\n");

  console.log("\n=== Quantum Pass demo summary ===");
  console.log(`contract:  ${contract}`);
  console.log(`passId:    ${passId}`);
  console.log(`issue tx:  ${txHash}`);
  console.log(`explorer:  https://explore.qore.network (switch to Testnet, search the tx hash)`);
  if (!valid) process.exit(1);
}

main().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`issue-demo failed: ${msg}`);
  if (/window/i.test(msg)) {
    console.error("Hint: the EVM authorisation window may be exhausted — run: npm run window open");
  }
  process.exit(1);
});
