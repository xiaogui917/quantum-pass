/**
 * Quantum Pass deployment config.
 *
 * Fill QUANTUM_PASS_ADDRESS and HYBRID_TX_HASH after deploying to the
 * QoreChain testnet (see README "Run it yourself"); the same values are
 * recorded in deployments.json at the repo root.
 */

export const QORECHAIN_TESTNET_EXPLORER = "https://explore.qore.network";

/** Deployed QuantumPass contract address on qorechain-diana ("" until deployed). */
export const QUANTUM_PASS_ADDRESS = "0xCFb0f22E9CD63CD5ef1F4038Af69b3222Cd40A1f" as `0x${string}` | "";

/** Hash of the hybrid-signed (secp256k1 + ML-DSA-87) window-open transaction. */
export const HYBRID_TX_HASH = "30E8661DF84F7806D7F7C5E965176F2E54B3CDD43A71CC1816D6DABA7E30F178";

export const quantumPassAbi = [
  {
    type: "function",
    name: "computePassHash",
    stateMutability: "pure",
    inputs: [
      { name: "holder", type: "address" },
      { name: "label", type: "string" },
      { name: "expiresAt", type: "uint64" },
    ],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "issuePass",
    stateMutability: "nonpayable",
    inputs: [
      { name: "holder", type: "address" },
      { name: "passHash", type: "bytes32" },
      { name: "expiresAt", type: "uint64" },
    ],
    outputs: [{ name: "passId", type: "uint256" }],
  },
  {
    type: "function",
    name: "revokePass",
    stateMutability: "nonpayable",
    inputs: [{ name: "passId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "getPass",
    stateMutability: "view",
    inputs: [{ name: "passId", type: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "holder", type: "address" },
          { name: "passHash", type: "bytes32" },
          { name: "issuedAt", type: "uint64" },
          { name: "expiresAt", type: "uint64" },
          { name: "revoked", type: "bool" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "verifyPass",
    stateMutability: "view",
    inputs: [
      { name: "passId", type: "uint256" },
      { name: "passHash", type: "bytes32" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "issuer",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "event",
    name: "PassIssued",
    inputs: [
      { name: "passId", type: "uint256", indexed: true },
      { name: "holder", type: "address", indexed: true },
      { name: "passHash", type: "bytes32", indexed: false },
      { name: "expiresAt", type: "uint64", indexed: false },
    ],
  },
  {
    type: "event",
    name: "PassRevoked",
    inputs: [{ name: "passId", type: "uint256", indexed: true }],
  },
] as const;
