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
  MsgSend,
  PqcClient,
  QoreChainClient,
  type NativeSigner,
} from "@qorechain/sdk";
import { assertIsDeliverTxSuccess } from "@cosmjs/stargate";

const QORE_NETWORK = process.env.QORE_NETWORK ?? "testnet";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`${name} is not set (see .env.example).`);
    process.exit(1);
  }
  return value;
}

async function account(): Promise<NativeSigner> {
  const mnemonic = process.env.QORE_MNEMONIC;
  if (mnemonic) {
    const { DirectSecp256k1HdWallet } = await import("@cosmjs/proto-signing");
    const wallet = await DirectSecp256k1HdWallet.fromMnemonic(mnemonic, {
      prefix: "qor",
    });
    const [first] = await wallet.getAccounts();
    return { address: first!.address, signDirect: wallet.signDirect.bind(wallet) };
  }
  const privateKey = required("PRIVATE_KEY").replace(/^0x/, "");
  if (!/^[0-9a-fA-F]{64}$/.test(privateKey)) {
    console.error("PRIVATE_KEY must be 64 hex characters.");
    process.exit(1);
  }
  const pqcClient = new PqcClient(QORE_NETWORK === "mainnet" ? "mainnet" : "testnet");
  const pqcKeypair = await pqcClient.keypairFromRecoveryCode(
    required("QORE_PQC_RECOVERY_CODE"),
  );
  return EthNativeSigner.fromPrivateKey(privateKey, pqcKeypair);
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

const signer = await account();
const client = await QoreChainClient.connectWithSigner(
  QORE_NETWORK === "mainnet" ? "mainnet" : "testnet",
  signer,
);

const to = toAddress ?? signer.address;
const msg = MsgSend.fromPartial({
  fromAddress: signer.address,
  toAddress: to,
  amount: [{ denom: "uqor", amount: amountUqor }],
});
const res = await client.signAndBroadcast(
  signer.address,
  [{ typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: msg }],
  { amount: [{ denom: "uqor", amount: "5000" }], gas: "200000" },
  proofCode,
);
assertIsDeliverTxSuccess(res);
console.log(`from      ${signer.address}`);
console.log(`to        ${to}`);
console.log(`amount    ${amountUqor} uqor`);
console.log(`memo      ${proofCode}`);
console.log(`tx hash   ${res.transactionHash}`);
console.log("proof transaction broadcast and accepted");
