/**
 * send-proof.ts — send the registration proof transaction.
 *
 * The Build Before Q-Day registration asks you to prove control of your
 * QoreX testnet address ("Send the proof from QoreX"). The proof is an
 * on-chain transaction from that address carrying the code the site shows.
 * This script sends exactly that with the project's throwaway testnet
 * account: a hybrid-signed (secp256k1 + ML-DSA-87) native bank send whose
 * memo is the proof code.
 *
 * Usage:
 *   npm run proof:send -- <MEMO_CODE> [TO_QOR1_ADDRESS] [AMOUNT_UQOR]
 * Defaults: send 1 uqor to yourself.
 *
 * Prerequisites: .env filled, account funded from the faucet, PQC key
 * registered (npm run window register) — native sends must be hybrid-signed.
 */
import { StargateClient } from "@cosmjs/stargate";
import {
  EthNativeSigner,
  isValidRecoveryCode,
  unifiedAccountFromSeed,
  type UnifiedAccount,
} from "@qorechain/sdk";

const NET = {
  chainId: "qorechain-diana",
  rest: "https://api-testnet.qore.host",
  rpc: "https://rpc-testnet.qore.host",
};
const FEE = { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" };

function account(): UnifiedAccount {
  const key = process.env.PRIVATE_KEY?.trim();
  const recoveryCode = process.env.QORE_PQC_RECOVERY_CODE?.trim();
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error("PRIVATE_KEY missing/invalid in .env");
  if (!recoveryCode || !isValidRecoveryCode(recoveryCode)) {
    throw new Error("QORE_PQC_RECOVERY_CODE missing/invalid in .env (run: npm run window recovery-code)");
  }
  return unifiedAccountFromSeed(Uint8Array.from(Buffer.from(key.slice(2), "hex")), { recoveryCode });
}

async function accountSequence(address: string): Promise<{ accountNumber: bigint; sequence: bigint }> {
  const res = await fetch(`${NET.rest}/cosmos/auth/v1beta1/accounts/${address}`);
  if (res.status === 404) throw new Error(`${address} does not exist on chain yet: claim the faucet first`);
  if (!res.ok) throw new Error(`account query failed: HTTP ${res.status}`);
  const body = (await res.json()) as { account?: Record<string, unknown> };
  const acc = (body.account?.base_account ?? body.account ?? {}) as Record<string, string>;
  return { accountNumber: BigInt(acc.account_number ?? "0"), sequence: BigInt(acc.sequence ?? "0") };
}

async function main() {
  const memo = process.argv[2];
  if (!memo) {
    console.error("Usage: npm run proof:send -- <MEMO_CODE> [TO_QOR1_ADDRESS] [AMOUNT_UQOR]");
    process.exit(1);
  }
  const acc = account();
  const to = process.argv[3] ?? acc.cosmos;
  const amount = process.argv[4] ?? "1";

  const { accountNumber, sequence } = await accountSequence(acc.cosmos);
  const signer = new EthNativeSigner(acc, { signMode: "hybrid", rest: NET.rest });
  const transport = await StargateClient.connect(NET.rpc);
  try {
    const res = await signer.signAndBroadcast(transport, {
      chainId: NET.chainId,
      accountNumber,
      sequence,
      fee: FEE,
      memo,
      messages: [
        {
          typeUrl: "/cosmos.bank.v1beta1.MsgSend",
          value: {
            fromAddress: acc.cosmos,
            toAddress: to,
            amount: [{ denom: "uqor", amount }],
          },
        },
      ],
    });
    console.log(`proof tx: ${res.transactionHash}`);
    console.log(`from:     ${acc.cosmos}`);
    console.log(`to:       ${to}`);
    console.log(`memo:     ${memo}`);
    console.log(`verify:   npm run demo:verify -- ${res.transactionHash}`);
  } finally {
    transport.disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
