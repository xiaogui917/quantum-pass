import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";
import { encodeAbiParameters, keccak256 } from "viem";

const DAY = 24n * 60n * 60n;

describe("QuantumPass", async () => {
  const { viem } = await network.create();
  const [issuer, holder, stranger] = await viem.getWalletClients();
  const publicClient = await viem.getPublicClient();

  async function deploy() {
    return viem.deployContract("QuantumPass", []);
  }

  async function issue(qp: Awaited<ReturnType<typeof deploy>>, ttl = 7n * DAY) {
    const block = await publicClient.getBlock();
    const expiresAt = block.timestamp + ttl;
    const passHash = await qp.read.computePassHash([
      holder.account.address,
      "Quantum Pass demo holder",
      expiresAt,
    ]);
    const hash = await qp.write.issuePass([holder.account.address, passHash, ttl]);
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    assert.equal(receipt.status, "success");
    return { passHash, expiresAt };
  }

  it("issues a pass and verifies it", async () => {
    const qp = await deploy();
    const { passHash, expiresAt } = await issue(qp);
    assert.equal(await qp.read.nextPassId(), 2n);
    const pass = await qp.read.getPass([1n]);
    assert.equal(pass.holder.toLowerCase(), holder.account.address.toLowerCase());
    assert.equal(pass.passHash, passHash);
    assert.equal(pass.expiresAt, expiresAt);
    assert.equal(pass.revoked, false);
    assert.equal(await qp.read.verifyPass([1n, passHash]), true);
  });

  it("computePassHash matches a manual keccak256(abi.encode(...))", async () => {
    const qp = await deploy();
    const manual = keccak256(
      encodeAbiParameters(
        [
          { type: "address" },
          { type: "string" },
          { type: "uint64" },
        ],
        [holder.account.address, "label", 1893456000n],
      ),
    );
    assert.equal(
      await qp.read.computePassHash([holder.account.address, "label", 1893456000n]),
      manual,
    );
  });

  it("rejects a wrong hash", async () => {
    const qp = await deploy();
    await issue(qp);
    const wrong = keccak256(encodeAbiParameters([{ type: "string" }], ["nope"]));
    assert.equal(await qp.read.verifyPass([1n, wrong]), false);
  });

  it("rejects unknown pass ids", async () => {
    const qp = await deploy();
    const { passHash } = await issue(qp);
    assert.equal(await qp.read.verifyPass([99n, passHash]), false);
    await assert.rejects(qp.read.getPass([99n]));
  });

  it("revoked passes no longer verify", async () => {
    const qp = await deploy();
    const { passHash } = await issue(qp);
    await qp.write.revokePass([1n]);
    assert.equal(await qp.read.verifyPass([1n, passHash]), false);
    assert.equal((await qp.read.getPass([1n])).revoked, true);
  });

  it("expired passes no longer verify", async () => {
    const qp = await deploy();
    const { passHash } = await issue(qp, 60n);
    assert.equal(await qp.read.verifyPass([1n, passHash]), true);
    await publicClient.request({ method: "evm_increaseTime", params: [120] } as never);
    await publicClient.request({ method: "evm_mine", params: [] } as never);
    assert.equal(await qp.read.verifyPass([1n, passHash]), false);
  });

  it("only the issuer can issue or revoke", async () => {
    const qp = await deploy();
    const { passHash } = await issue(qp);
    const asStranger = await viem.getContractAt("QuantumPass", qp.address, {
      client: { wallet: stranger },
    });
    await assert.rejects(
      asStranger.write.issuePass([holder.account.address, passHash, DAY]),
    );
    await assert.rejects(asStranger.write.revokePass([1n]));
    assert.equal(await qp.read.verifyPass([1n, passHash]), true);
    assert.equal(issuer.account.address.toLowerCase(), (await qp.read.issuer()).toLowerCase());
  });
});
