/**
 * Shared deployment constants. Filled in after the testnet deployment
 * (see deployments.json at the repo root for the machine-readable record).
 */
export const QUANTUM_PASS_ADDRESS = "" as `0x${string}` | "";

/** Hash of the hybrid-signed window-open transaction (the Quantum Pass proof). */
export const HYBRID_TX_HASH = "";

export const QORECHAIN_TESTNET_EXPLORER = "https://explore.qore.network";
export const QORECHAIN_TESTNET_REST = "https://api-testnet.qore.host";

export const quantumPassAbi = [
  {
    type: "constructor",
    inputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "issuer",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "nextPassId",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "passes",
    inputs: [{ name: "", type: "uint256" }],
    outputs: [
      { name: "holder", type: "address" },
      { name: "passHash", type: "bytes32" },
      { name: "issuedAt", type: "uint64" },
      { name: "expiresAt", type: "uint64" },
      { name: "revoked", type: "bool" },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "computePassHash",
    inputs: [
      { name: "holder", type: "address" },
      { name: "label", type: "string" },
      { name: "expiresAt", type: "uint64" },
    ],
    outputs: [{ name: "", type: "bytes32" }],
    stateMutability: "pure",
  },
  {
    type: "function",
    name: "issuePass",
    inputs: [
      { name: "holder", type: "address" },
      { name: "passHash", type: "bytes32" },
      { name: "ttlSeconds", type: "uint64" },
    ],
    outputs: [{ name: "passId", type: "uint256" }],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "revokePass",
    inputs: [{ name: "passId", type: "uint256" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "verifyPass",
    inputs: [
      { name: "passId", type: "uint256" },
      { name: "passHash", type: "bytes32" },
    ],
    outputs: [{ name: "", type: "bool" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getPass",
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
    stateMutability: "view",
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
  { type: "error", name: "NotIssuer", inputs: [] },
  {
    type: "error",
    name: "PassNotFound",
    inputs: [{ name: "passId", type: "uint256" }],
  },
] as const;
