// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title QuantumPass — post-quantum authorised access passes on QoreChain.
/// @notice The issuer anchors a hash commitment of (holder, label, expiry).
/// Issuance transactions are EVM transactions admitted only inside an EVM
/// authorisation window opened by a hybrid-signed (secp256k1 + ML-DSA-87)
/// native transaction, so minting requires the issuer's post-quantum key to
/// have authorised the window. Windows are short-lived and bounded in
/// blocks/transactions/value; operators should open minimal windows
/// (e.g. 1 transaction) around issuance. Verification is permissionless.
contract QuantumPass {
    struct Pass {
        address holder;
        bytes32 passHash;
        uint64 issuedAt;
        uint64 expiresAt;
        bool revoked;
    }

    address public issuer;
    uint256 public nextPassId = 1;
    mapping(uint256 => Pass) private passes;

    event PassIssued(
        uint256 indexed passId,
        address indexed holder,
        bytes32 passHash,
        uint64 expiresAt
    );
    event PassRevoked(uint256 indexed passId);
    event IssuerTransferred(address indexed previousIssuer, address indexed newIssuer);

    error NotIssuer();
    error PassNotFound(uint256 passId);
    error InvalidHolder();
    error InvalidPassHash();
    error InvalidExpiry();
    error AlreadyRevoked(uint256 passId);
    error InvalidIssuer();

    modifier onlyIssuer() {
        if (msg.sender != issuer) revert NotIssuer();
        _;
    }

    constructor() {
        issuer = msg.sender;
    }

    /// @notice The canonical pass hash for a (holder, label, expiry) triple.
    function computePassHash(
        address holder,
        string calldata label,
        uint64 expiresAt
    ) external pure returns (bytes32) {
        return keccak256(abi.encode(holder, label, expiresAt));
    }

    /// @notice Issue a pass. `expiresAt` is explicit so the committed hash
    /// and the stored expiry always agree.
    function issuePass(
        address holder,
        bytes32 passHash,
        uint64 expiresAt
    ) external onlyIssuer returns (uint256 passId) {
        if (holder == address(0)) revert InvalidHolder();
        if (passHash == bytes32(0)) revert InvalidPassHash();
        if (expiresAt <= block.timestamp) revert InvalidExpiry();
        passId = nextPassId++;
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
        Pass storage pass = passes[passId];
        if (pass.holder == address(0)) revert PassNotFound(passId);
        if (pass.revoked) revert AlreadyRevoked(passId);
        pass.revoked = true;
        emit PassRevoked(passId);
    }

    /// @notice Rotate the issuer key (e.g. after a suspected leak). The new
    /// issuer should register its own ML-DSA-87 key and open its own windows.
    function transferIssuer(address newIssuer) external onlyIssuer {
        if (newIssuer == address(0)) revert InvalidIssuer();
        emit IssuerTransferred(issuer, newIssuer);
        issuer = newIssuer;
    }

    function getPass(uint256 passId) external view returns (Pass memory) {
        Pass memory pass = passes[passId];
        if (pass.holder == address(0)) revert PassNotFound(passId);
        return pass;
    }

    /// @notice A pass is valid iff it exists, the hash matches, it has not
    /// expired and it has not been revoked.
    function verifyPass(uint256 passId, bytes32 passHash) external view returns (bool) {
        Pass memory pass = passes[passId];
        if (pass.holder == address(0)) return false;
        if (pass.revoked) return false;
        if (block.timestamp >= pass.expiresAt) return false;
        return pass.passHash == passHash;
    }
}
