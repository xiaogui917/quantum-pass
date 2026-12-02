import { ConnectButton } from "@rainbow-me/rainbowkit";
import {
  QORECHAIN_REST_ENDPOINTS,
  classifyEvmWindowRejection,
  evmWindowStatus,
  qorechainTestnet,
  type EvmWindowRejection,
} from "@qorechain/evm";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { isAddress, parseEventLogs } from "viem";
import {
  useAccount,
  useReadContract,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";

import {
  HYBRID_TX_HASH,
  QUANTUM_PASS_ADDRESS,
  QORECHAIN_TESTNET_EXPLORER,
  quantumPassAbi,
} from "./config.js";

const CHAIN_ID = qorechainTestnet.id;
const CONTRACT = (QUANTUM_PASS_ADDRESS || undefined) as `0x${string}` | undefined;

const REMEDY: Record<EvmWindowRejection, string> = {
  "no-pqc-key": "This account has no registered ML-DSA-87 key. Register one on the native lane first.",
  "no-window": "No EVM authorisation window is open. Open one on the native lane, then retry.",
  exhausted: "The window has run out of blocks, transactions or value. Open a new one.",
  invalid: "The chain refused the window parameters.",
};

const REST_PROXY: Record<number, string | undefined> = Object.fromEntries(
  Object.keys(QORECHAIN_REST_ENDPOINTS).map((id) => [
    Number(id),
    Number(id) === qorechainTestnet.id ? "/lcd-testnet" : "/lcd-mainnet",
  ]),
);

function WindowStatus({ address, chainId }: { address: `0x${string}`; chainId: number }) {
  const rest = REST_PROXY[chainId];
  const { data, error, isLoading } = useQuery({
    queryKey: ["evm-window", chainId, address],
    queryFn: () => evmWindowStatus({ rest: rest!, address }),
    enabled: rest !== undefined,
    refetchInterval: 10_000,
  });
  if (!rest) return <p>Unknown network.</p>;
  if (isLoading) return <p>Reading the EVM window...</p>;
  if (error) return <p>Could not read the window: {error.message}</p>;
  if (!data?.found) {
    return <p>EVM window: none. Issuing from this account is refused until one is opened.</p>;
  }
  return (
    <p>
      EVM window: {data.live ? "live" : "not usable"} ({data.remainingBlocks.toString()} blocks,{" "}
      {data.remainingTxs.toString()} transactions, {data.remainingValue.toString()} uqor left)
    </p>
  );
}

const card: React.CSSProperties = {
  background: "#10162c",
  border: "1px solid #2a3a6e",
  borderRadius: 16,
  padding: "1.25rem",
  marginBottom: "1rem",
};
const input: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: "#0a0e20",
  border: "1px solid #2a3a6e",
  borderRadius: 8,
  color: "#e8eefc",
  padding: "0.55rem 0.7rem",
  margin: "0.25rem 0 0.8rem",
};
const button: React.CSSProperties = {
  background: "#3b6cff",
  border: "none",
  borderRadius: 8,
  color: "#fff",
  padding: "0.6rem 1.1rem",
  cursor: "pointer",
  fontWeight: 600,
};

function IssueCard() {
  const { address } = useAccount();
  const [holder, setHolder] = useState("");
  const [label, setLabel] = useState("Quantum Pass demo holder");
  const [ttlDays, setTtlDays] = useState("7");
  const [prepared, setPrepared] = useState<{ expiresAt: bigint; holder: `0x${string}`; label: string } | null>(null);

  const effectiveHolder = (holder || address || "") as `0x${string}`;
  const holderValid = isAddress(effectiveHolder);
  const daysValid = /^\d+$/.test(ttlDays) && Number(ttlDays) > 0;

  const hashQuery = useReadContract({
    address: CONTRACT,
    abi: quantumPassAbi,
    chainId: CHAIN_ID,
    functionName: "computePassHash",
    args: prepared ? [prepared.holder, prepared.label, prepared.expiresAt] : undefined,
    query: { enabled: Boolean(CONTRACT && prepared) },
  });

  const write = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash: write.data, chainId: CHAIN_ID });
  const passId = useMemo(() => {
    if (!receipt.data) return undefined;
    const events = parseEventLogs({
      abi: quantumPassAbi,
      logs: receipt.data.logs,
      eventName: "PassIssued",
    });
    return events[0]?.args.passId;
  }, [receipt.data]);

  const rejection = write.error ? classifyEvmWindowRejection(write.error) : undefined;
  const reverted = receipt.data?.status === "reverted";

  function prepare() {
    if (!holderValid || !daysValid) return;
    const expiresAt = BigInt(Math.floor(Date.now() / 1000) + Number(ttlDays) * 24 * 60 * 60);
    setPrepared({ expiresAt, holder: effectiveHolder, label });
  }

  return (
    <section style={card}>
      <h2>Issue a pass</h2>
      <p>
        The issuer anchors keccak256(holder, label, expiry) on chain. The issuance transaction is
        admitted only inside an EVM window opened by a hybrid-signed (secp256k1 + ML-DSA-87)
        transaction — a leaked classical key cannot open a window or mint outside one.
      </p>
      <label>
        Holder address
        <input style={input} value={holder} placeholder={address ?? "0x..."} onChange={(e) => setHolder(e.target.value)} />
      </label>
      <label>
        Label
        <input style={input} value={label} onChange={(e) => setLabel(e.target.value)} />
      </label>
      <label>
        Validity (whole days)
        <input style={input} value={ttlDays} inputMode="numeric" onChange={(e) => setTtlDays(e.target.value)} />
      </label>
      {!daysValid && <p>Validity must be a positive whole number of days.</p>}
      {!prepared ? (
        <button style={button} type="button" disabled={!CONTRACT || !holderValid || !daysValid} onClick={prepare}>
          Prepare pass hash
        </button>
      ) : (
        <>
          <p>
            passHash: <code>{hashQuery.data ?? "computing..."}</code>
          </p>
          <button
            style={button}
            type="button"
            disabled={!CONTRACT || !hashQuery.data || write.isPending}
            onClick={() =>
              write.writeContract({
                address: CONTRACT!,
                abi: quantumPassAbi,
                chainId: CHAIN_ID,
                functionName: "issuePass",
                args: [prepared.holder, hashQuery.data!, prepared.expiresAt],
              })
            }
          >
            {write.isPending ? "Issuing..." : "Issue pass"}
          </button>{" "}
          <button style={{ ...button, background: "#26325c" }} type="button" onClick={() => setPrepared(null)}>
            Reset
          </button>
        </>
      )}
      {write.data && (
        <p>
          Transaction: <code>{write.data}</code>
          {reverted
            ? " — reverted on chain."
            : receipt.isSuccess && passId !== undefined
              ? ` — pass #${passId.toString()} issued.`
              : ""}
        </p>
      )}
      {write.error && <p>Refused: {rejection ? REMEDY[rejection] : write.error.message}</p>}
    </section>
  );
}

function VerifyCard() {
  const [passId, setPassId] = useState("1");
  const [label, setLabel] = useState("Quantum Pass demo holder");
  const [checked, setChecked] = useState(false);

  const id = /^\d+$/.test(passId) && BigInt(passId) > 0n ? BigInt(passId) : undefined;
  const passQuery = useReadContract({
    address: CONTRACT,
    abi: quantumPassAbi,
    chainId: CHAIN_ID,
    functionName: "getPass",
    args: id !== undefined ? [id] : undefined,
    query: { enabled: Boolean(CONTRACT && id !== undefined && checked) },
  });
  const pass = passQuery.data;
  const hashQuery = useReadContract({
    address: CONTRACT,
    abi: quantumPassAbi,
    chainId: CHAIN_ID,
    functionName: "computePassHash",
    args: pass ? [pass.holder, label, pass.expiresAt] : undefined,
    query: { enabled: Boolean(CONTRACT && pass) },
  });
  const verifyQuery = useReadContract({
    address: CONTRACT,
    abi: quantumPassAbi,
    chainId: CHAIN_ID,
    functionName: "verifyPass",
    args: id !== undefined && hashQuery.data ? [id, hashQuery.data] : undefined,
    query: { enabled: Boolean(CONTRACT && id !== undefined && hashQuery.data) },
  });

  function check() {
    setChecked(true);
    void passQuery.refetch();
  }

  return (
    <section style={card}>
      <h2>Verify a pass</h2>
      <label>
        Pass ID
        <input style={input} value={passId} inputMode="numeric" onChange={(e) => setPassId(e.target.value)} />
      </label>
      <label>
        Label (must match the issued label)
        <input style={input} value={label} onChange={(e) => setLabel(e.target.value)} />
      </label>
      <button style={button} type="button" disabled={!CONTRACT || id === undefined} onClick={check}>
        Load &amp; verify
      </button>
      {id === undefined && <p>Pass ID must be a positive whole number.</p>}
      {checked && passQuery.isError && (
        <p style={{ fontWeight: 700, color: "#f87171" }}>INVALID PASS — no pass with this ID.</p>
      )}
      {pass && (
        <div>
          <p>
            Holder <code>{pass.holder}</code>
            <br />
            Issued {new Date(Number(pass.issuedAt) * 1000).toLocaleString()} · Expires{" "}
            {new Date(Number(pass.expiresAt) * 1000).toLocaleString()} · Revoked: {String(pass.revoked)}
          </p>
          {verifyQuery.data !== undefined && (
            <p style={{ fontWeight: 700, color: verifyQuery.data ? "#4ade80" : "#f87171" }}>
              {verifyQuery.data ? "VALID PASS" : "INVALID PASS"}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export function App() {
  const { address, chainId, isConnected } = useAccount();
  const { switchChain } = useSwitchChain();
  const wrongChain = isConnected && chainId !== qorechainTestnet.id;

  return (
    <main
      style={{
        fontFamily: "system-ui, sans-serif",
        background: "#080a18",
        color: "#e8eefc",
        minHeight: "100vh",
        padding: "2rem 1rem",
      }}
    >
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h1 style={{ margin: 0 }}>Quantum Pass</h1>
            <p style={{ color: "#9db1dd" }}>Post-quantum signed access passes on QoreChain</p>
          </div>
          <ConnectButton />
        </header>

        <section style={card}>
          <h2>Why post-quantum?</h2>
          <p>
            A future quantum computer running Shor&apos;s algorithm breaks secp256k1. QoreChain
            answers with hybrid signatures: every native transaction carries a classical signature{" "}
            <em>and</em> an ML-DSA-87 (NIST FIPS 204) signature, and EVM transactions run only
            inside an authorisation window opened by such a hybrid-signed transaction. Quantum Pass
            builds access passes on top: issuance inherits that post-quantum authorisation, and
            anyone can verify a pass on chain.
          </p>
          {HYBRID_TX_HASH ? (
            <p>
              Hybrid proof transaction:{" "}
              <a
                href={`${QORECHAIN_TESTNET_EXPLORER}/tx/${HYBRID_TX_HASH}`}
                target="_blank"
                rel="noreferrer"
              >
                <code>{HYBRID_TX_HASH}</code>
              </a>{" "}
              — validators verified both signatures (<code>pqc_hybrid_verify</code>). Re-check it
              yourself with <code>npm run demo:verify</code>.
            </p>
          ) : (
            <p>Hybrid proof transaction hash is recorded in deployments.json after deployment.</p>
          )}
        </section>

        {!QUANTUM_PASS_ADDRESS && (
          <section style={card}>
            <p>
              Contract not deployed yet. Run <code>npm run window register</code>,{" "}
              <code>npm run window open</code>, <code>npm run deploy:testnet</code>, then fill{" "}
              <code>src/config.ts</code>.
            </p>
          </section>
        )}

        {wrongChain && (
          <section style={card}>
            <p>This demo runs on the QoreChain testnet (chain 9800).</p>
            <button style={button} type="button" onClick={() => switchChain({ chainId: qorechainTestnet.id })}>
              Switch to QoreChain testnet
            </button>
          </section>
        )}

        {isConnected && address && chainId && (
          <section style={card}>
            <p>
              Connected <code>{address}</code> on chain {chainId}
            </p>
            <WindowStatus address={address} chainId={chainId} />
          </section>
        )}

        <IssueCard />
        <VerifyCard />

        <footer style={{ color: "#7d90bd", fontSize: 14 }}>
          <p>
            Built for Build Before Q-Day (Quantum Pass) with create-qorechain-dapp 0.14.0. Testnet
            only — test QOR has no value. Contract:{" "}
            <code>{QUANTUM_PASS_ADDRESS || "not deployed yet"}</code>
          </p>
        </footer>
      </div>
    </main>
  );
}
