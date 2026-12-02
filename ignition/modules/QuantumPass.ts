import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * Deploys QuantumPass. On QoreChain the deployer needs a registered
 * ML-DSA-87 key and a live EVM authorisation window first
 * (npm run window register && npm run window open).
 */
export default buildModule("QuantumPassModule", (m) => {
  const quantumPass = m.contract("QuantumPass", []);
  return { quantumPass };
});
