/**
 * Send a hybrid-signed (secp256k1 + ML-DSA-87) native bank transfer with a
 * memo. Used for the Build Before Q-Day registration address proof: the
 * registration page shows a proof code, and sending a transaction whose
 * memo carries that code proves control of the qor1 address.
 *
 *   npm run proof:send -- <PROOF_CODE> [TO_QOR1_ADDRESS] [AMOUNT_UQOR]
 *
 * Defaults: send 1 uqor to our own address (self-send), memo = proof code.
 * Requires the account's ML-DSA-87 key to be registered (window register).
 */
import {
  EthNativeSigner,
  bank,
  isValidRecoveryCode,
  unifiedAccountFromSeed,
  type UnifiedAccount,
} from "@qorechain/sdk";
import { StargateClient } from "@cosmjs/stargate";

const QORE_NETWORK = process.env.QORE_NETWORK ?? "testnet";

const NETWORKS = {
  testnet: {
    chainId: "qorechain-diana",
    rest: "https://api-testnet.qore.host",
    rpc: "https://rpc-testnet.qore.host",
  },
  mainnet: {
    chainId: "qorechain-vladi",
    rest: "https://api.qore.host",
    rpc: "https://rpc.qore.host",
  },
} as const;

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`${name} is not set (see .env.example).`);
    process.exit(1);
  }
  return value;
}

async function account(): Promise<UnifiedAccount> {
  const mnemonic = process.env.QORE_MNEMONIC?.trim();
  if (mnemonic) {
    const { deriveUnifiedAccount } = await import("@qorechain/sdk");
    return deriveUnifiedAccount(mnemonic, 0);
  }
  const key = required("PRIVATE_KEY").trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) {
    console.error("PRIVATE_KEY must be 0x followed by 64 hex characters.");
    process.exit(1);
  }
  const recoveryCode = required("QORE_PQC_RECOVERY_CODE").trim();
  if (!isValidRecoveryCode(recoveryCode)) {
    console.error("QORE_PQC_RECOVERY_CODE is not a valid QRC1 recovery code.");
    process.exit(1);
  }
  return unifiedAccountFromSeed(Uint8Array.from(Buffer.from(key.slice(2), "hex")), {
    recoveryCode,
  });
}

async function accountSequence(
  rest: string,
  address: string,
): Promise<{ accountNumber: bigint; sequence: bigint }> {
  const res = await fetch(`${rest}/cosmos/auth/v1beta1/accounts/${address}`);
  if (!res.ok) throw new Error(`account query failed: HTTP ${res.status}`);
  const body = (await res.json()) as { account?: Record<string, unknown> };
  const acc = (body.account?.base_account ?? body.account ?? {}) as Record<string, string>;
  return { accountNumber: BigInt(acc.account_number ?? "0"), sequence: BigInt(acc.sequence ?? "0") };
}

const proofCode = process.argv[2];
if (!proofCode) {
  console.error("usage: npm run proof:send -- <PROOF_CODE> [TO_QOR1_ADDRESS] [AMOUNT_UQOR]");
  process.exit(1);
}
const toAddress = process.argv[3];
if (toAddress && !/^qor1[023456789acdefghjklmnpqrstuvwxyz]{38,}$/.test(toAddress)) {
  console.error(`TO_QOR1_ADDRESS does not look like a qor1 address: ${toAddress}`);
  process.exit(1);
}
const amountUqor = process.argv[4] ?? "1";
if (!/^[1-9][0-9]*$/.test(amountUqor)) {
  console.error(`AMOUNT_UQOR must be a positive integer: ${amountUqor}`);
  process.exit(1);
}

const acc = await account();
const net = NETWORKS[QORE_NETWORK === "mainnet" ? "mainnet" : "testnet"];
const to = toAddress ?? acc.cosmos;
const { accountNumber, sequence } = await accountSequence(net.rest, acc.cosmos);
const signer = new EthNativeSigner(acc, { signMode: "hybrid", rest: net.rest });
const transport = await StargateClient.connect(net.rpc);
let res: { transactionHash: string; code: number; rawLog?: string };
try {
  res = await signer.signAndBroadcast(transport, {
    chainId: net.chainId,
    accountNumber,
    sequence,
    // Hybrid transactions are large; use the same generous fee as window.ts.
    fee: { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" },
    messages: [
      bank.send({
        fromAddress: acc.cosmos,
        toAddress: to,
        amount: [{ denom: "uqor", amount: amountUqor }],
      }),
    ],
    memo: proofCode,
  });
} finally {
  transport.disconnect();
}
if (res.code !== 0) {
  console.error(`proof transaction failed with code ${res.code}: ${res.rawLog ?? ""}`);
  process.exit(1);
}
console.log(`from      ${acc.cosmos}`);
console.log(`to        ${to}`);
console.log(`amount    ${amountUqor} uqor`);
console.log(`memo      ${proofCode}`);
console.log(`tx hash   ${res.transactionHash}`);
console.log("proof transaction broadcast and accepted");
