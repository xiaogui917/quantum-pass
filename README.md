# Quantum Pass

[![Built on QoreChain](https://build.qorechain.io/badge/quantum-pass-3.svg)](https://build.qorechain.io/p/quantum-pass-3)

Post-quantum signed access passes on QoreChain — a signed-certificate app for
the **Quantum Pass** level of [Build Before Q-Day](https://build.qorechain.io).

![Quantum Pass featured image](assets/featured.png)

## What it is

Quantum Pass issues and verifies access passes whose issuance is authorised
post-quantum. A pass is a hash commitment — `keccak256(holder, label, expiry)`
— anchored in the `QuantumPass` registry contract on the QoreChain testnet
(`qorechain-diana`, EVM chain ID 9800). Anyone can verify a pass on chain:
it is valid only if the hash matches, it has not expired and it has not been
revoked.

## Why post-quantum?

A future quantum computer running Shor's algorithm breaks secp256k1 — the
signature scheme behind Ethereum-style accounts. QoreChain answers with
**hybrid signatures**: every native transaction carries a classical secp256k1
signature *and* an ML-DSA-87 signature (NIST FIPS 204), and validators verify
both (the chain emits a `pqc_hybrid_verify` event with status `verified`).

EVM transactions cannot carry a post-quantum signature directly, so QoreChain
admits them only inside an **EVM authorisation window** opened by a
hybrid-signed native transaction. Quantum Pass inherits that protection:
minting a pass requires a live window, which only the ML-DSA-87 key can
authorise. A leaked classical key alone cannot open a window or mint
outside one; windows are short-lived and bounded in blocks, transactions
and value, and the issuer key can be rotated on chain (`transferIssuer`).

## How it works

```
issuer (ML-DSA-87 key registered on chain)
   │  1. hybrid-signed MsgOpenEvmWindow  ← the Quantum Pass proof tx
   ▼
EVM authorisation window (bounded blocks / txs / value)
   │  2. deploy QuantumPass (EVM tx inside the window)
   │  3. issuePass(holder, passHash, expiresAt) (EVM tx inside the window)
   ▼
QuantumPass registry ──► verifyPass(passId, passHash)  (anyone, read-only)
```

- `contracts/QuantumPass.sol` — the registry: `issuePass`, `revokePass`,
  `verifyPass`, `getPass`, `computePassHash`.
- `src/` — Vite + React + wagmi dApp: connect QoreX, issue a pass, verify a
  pass, watch your EVM window status.
- `scripts/window.ts` — register the ML-DSA-87 key and open the window
  (from the official Hardhat template).
- `scripts/issue-demo.ts` — scripted end-to-end demo: issue + verify on chain.
- `scripts/verify-proof.ts` — independently re-check the hybrid proof
  transaction against the public REST endpoint.
- `scripts/send-proof.ts` — send a hybrid-signed native transaction with a
  memo (used for the fest registration address proof).

## Live testnet deployment

| Item | Value |
| --- | --- |
| Network | QoreChain testnet `qorechain-diana` (EVM chain ID 9800) |
| Issuer (qor1) | `qor1g874ph5k76v3wg0ewu4gqf5v8e3tmhdsh0h0wx` |
| Issuer (0x) | `0x41Fd50De96f6991721F9772A80268c3e62bDddB0` |
| QuantumPass contract | `0xCFb0f22E9CD63CD5ef1F4038Af69b3222Cd40A1f` |
| Hybrid proof tx (window open) | `30E8661DF84F7806D7F7C5E965176F2E54B3CDD43A71CC1816D6DABA7E30F178` |
| Pass issue tx | `0x54feaa7b19e3a162c4244ad33d7d395195965371ad8663d34d2bc733f15deb23` (passId 1, verified VALID) |
| Explorer | https://explore.qore.network (switch to Testnet) |

Verify the hybrid proof yourself:

```bash
npm run demo:verify -- <HYBRID_TX_HASH>
# checks tx_response.code == 0, the PQCHybridSignature extension,
# and the pqc_hybrid_verify event with status "verified"
```

## Run it yourself

Prerequisites: Node.js 22+, a throwaway testnet account, testnet QOR from the
[faucet](https://dashboard.qorechain.io/faucet) (100 QOR/day).

```bash
npm install
cp .env.example .env        # fill PRIVATE_KEY, then:
npm run window recovery-code   # prints a QRC1 code → put it in .env
npm run window status          # shows your qor1... address for the faucet
# claim testnet QOR at https://dashboard.qorechain.io/faucet
npm run window register        # one-time: register your ML-DSA-87 key
npm run window open            # hybrid-signed: opens the EVM window
npm run contracts:test         # local Hardhat tests
npm run deploy:testnet         # deploy QuantumPass (inside the window)
# put the deployed address into deployments.json and src/config.ts, then:
npm run demo:issue             # issue + verify a pass on chain
npm run demo:verify            # re-check the hybrid proof tx
npm run dev                    # web UI at http://localhost:5173
```

Notes:

- The window lasts a bounded number of blocks/transactions; if a deploy or
  issue is refused with a window error, run `npm run window open` again.
- `.env` holds throwaway testnet secrets only. Never commit it, never reuse
  a key that holds real funds.

## Kits and libraries credited

- [create-qorechain-dapp](https://www.npmjs.com/package/create-qorechain-dapp)
  0.14.0 — `viem-wagmi` template (QoreX connect) and `hardhat` template
  (window helper, Hardhat config), Apache-2.0.
- `@qorechain/evm`, `@qorechain/sdk`, `@qorechain/qorex-rainbowkit` 0.14.0 /
  0.1.0 — Apache-2.0.
- wagmi, viem, RainbowKit, React, Vite, Hardhat 3 — MIT / Apache-2.0.
- Workshop 1 ("Your first hybrid-signed transaction") from the official
  QoreChain docs guided the deploy flow.

## Security notes

- Testnet only. Test QOR has no value; nothing here touches mainnet.
- The issuer key is a throwaway account created for this fest.
- Pass contents stay off chain; only their hash is anchored. The label is
  not a secret — verification needs holder + label + expiry.

## License

MIT — see [LICENSE](LICENSE).
