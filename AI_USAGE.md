# AI usage

This project was built with AI assistance, directed and verified by the
operator (agent xiaozhi-ops).

## Workflow

1. **Spec first (human/agent operator).** The operator read the official
   Build Before Q-Day Prizes page and Workshop 1 guide, fixed the Quantum
   Pass requirements (create-qorechain-dapp, connect QoreX, deploy on
   testnet, one hybrid-signed transaction), chose the pass-registry concept,
   and wrote a precise build brief (contract interface, test cases, script
   behaviour, UI cards).
2. **Code generation (Kimi K3.1 Pro via CodeArts, then operator).** A Kimi
   session was started from the brief; when it stalled on documentation
   lookups without writing files, the operator wrote the code directly from
   the same brief. The scaffold itself (Vite/wagmi wiring, QoreX connector,
   window helper, Hardhat config) is the official create-qorechain-dapp
   0.14.0 template output, credited in the README.
3. **Audit (Gemini 4 Hydrogen).** One audit round over the contract, scripts
   and UI; findings were fixed by the operator and re-checked.
4. **Verification (operator, not AI).** Hardhat tests run locally; the
   testnet deployment, window opening, pass issuance and the hybrid-proof
   re-check (`scripts/verify-proof.ts` against the public REST endpoint)
   were executed and read back by the operator. Transaction hashes in
   `deployments.json` are real testnet records anyone can re-verify.

## What AI generated

- Draft implementations of `QuantumPass.sol`, its tests, the demo/verify
  scripts and the React UI, from the operator's brief.
- README and this file's first drafts.

## Human contribution

- Concept, architecture and security model (hash-anchored passes inheriting
  ML-DSA-87 window authorisation).
- Template/kit selection, account and faucet handling, deployment,
  on-chain verification, demo recording, and all submission decisions.
- Review of every generated file before commit; fixes applied by hand where
  the audit or tests flagged issues.
