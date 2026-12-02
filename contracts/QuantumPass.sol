// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title QuantumPass
/// @notice A registry of post-quantum-signed access passes on QoreChain.
/// @dev A pass is a hash commitment (holder + label + expiry) anchored on
/// chain. Issuance is an ordinary EVM transaction, but on QoreChain every
/// EVM transaction is admitted only inside an authorisation window that was
/// opened by a hybrid-signed native transaction (secp256k1 + ML-DSA-87,
/// NIST FIPS 204). The pass therefore inherits post-quantum authorisation:
/// a leaked classical key alone cannot mint passes.
contract QuantumPass {
    struct Pass {
        address holder;
        bytes32 passHash;
        uint64 issuedAt;
        uint64 expiresAt;
        bool revoked;
    }

    address public immutable issuer;
    uint256 public nextPassId = 1;
    mapping(uint256 => Pass) public passes;

    event PassIssued(
        uint256 indexed passId,
        address indexed holder,
        bytes32 passHash,
        uint64 expiresAt
    );
    event PassRevoked(uint256 indexed passId);

    error NotIssuer();
    error PassNotFound(uint256 passId);

    constructor() {
        issuer = msg.sender;
    }

    modifier onlyIssuer() {
        if (msg.sender != issuer) revert NotIssuer();
        _;
    }

    /// @notice The canonical pass hash: keccak256(abi.encode(holder, label, expiresAt)).
    function computePassHash(
        address holder,
        string calldata label,
        uint64 expiresAt
    ) external pure returns (bytes32) {
        return keccak256(abi.encode(holder, label, expiresAt));
    }

    /// @notice Issue a pass. `passHash` must be computePassHash(holder, label, expiry)
    /// for the expiry the verifier will use; the contract stores the expiry
    /// derived from `ttlSeconds` so verifiers can recompute the hash from
    /// getPass() output alone.
    function issuePass(
        address holder,
        bytes32 passHash,
        uint64 ttlSeconds
    ) external onlyIssuer returns (uint256 passId) {
        passId = nextPassId++;
        uint64 expiresAt = uint64(block.timestamp) + ttlSeconds;
        passes[passId] = Pass({
            holder: holder,
            passHash: passHash,
            issuedAt: uint64(block.timestamp),
            expiresAt: expiresAt,
            revoked: false
        });
        emit PassIssued(passId, holder, passHash, expiresAt);
    }

    function revokePass(uint256 passId) external onlyIssuer {
        if (passId == 0 || passId >= nextPassId) revert PassNotFound(passId);
        passes[passId].revoked = true;
        emit PassRevoked(passId);
    }

    /// @notice True only if the pass exists, the hash matches, it is not
    /// revoked and it has not expired.
    function verifyPass(
        uint256 passId,
        bytes32 passHash
    ) external view returns (bool) {
        if (passId == 0 || passId >= nextPassId) return false;
        Pass storage p = passes[passId];
        if (p.revoked) return false;
        if (p.passHash != passHash) return false;
        if (block.timestamp > p.expiresAt) return false;
        return true;
    }

    function getPass(uint256 passId) external view returns (Pass memory) {
        if (passId == 0 || passId >= nextPassId) revert PassNotFound(passId);
        return passes[passId];
    }
}
