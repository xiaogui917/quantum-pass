import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { network } from "hardhat";
import { parseEventLogs } from "viem";

const LABEL = "Quantum Pass demo holder";

async function deploy() {
  const { viem } = await network.connect();
  const [issuerClient, holderClient] = await viem.getWalletClients();
  const publicClient = await viem.getPublicClient();
  const contract = await viem.deployContract("QuantumPass");
  return { viem, issuerClient, holderClient, publicClient, contract };
}

async function issue(ctx: Awaited<ReturnType<typeof deploy>>, ttlSeconds = 3600n) {
  const block = await ctx.publicClient.getBlock();
  const expiresAt = block.timestamp + ttlSeconds;
  const passHash = await ctx.contract.read.computePassHash([
    ctx.holderClient.account.address,
    LABEL,
    expiresAt,
  ]);
  const hash = await ctx.contract.write.issuePass([
    ctx.holderClient.account.address,
    passHash,
    expiresAt,
  ]);
  const receipt = await ctx.publicClient.waitForTransactionReceipt({ hash });
  const events = parseEventLogs({
    abi: ctx.contract.abi,
    logs: receipt.logs,
    eventName: "PassIssued",
  });
  const passId = events[0]!.args.passId;
  return { passId, passHash, expiresAt };
}

describe("QuantumPass", () => {
  it("issues a pass that verifies through the verifier path", async () => {
    const ctx = await deploy();
    const { passId } = await issue(ctx);
    const pass = await ctx.contract.read.getPass([passId]);
    const recomputed = await ctx.contract.read.computePassHash([
      pass.holder,
      LABEL,
      pass.expiresAt,
    ]);
    assert.equal(recomputed, pass.passHash);
    assert.equal(await ctx.contract.read.verifyPass([passId, recomputed]), true);
  });

  it("rejects a wrong hash", async () => {
    const ctx = await deploy();
    const { passId } = await issue(ctx);
    const wrong = await ctx.contract.read.computePassHash([
      ctx.holderClient.account.address,
      "someone else",
      1n,
    ]);
    assert.equal(await ctx.contract.read.verifyPass([passId, wrong]), false);
  });

  it("rejects unknown and zero pass ids", async () => {
    const ctx = await deploy();
    const { passHash } = await issue(ctx);
    assert.equal(await ctx.contract.read.verifyPass([999n, passHash]), false);
    assert.equal(await ctx.contract.read.verifyPass([0n, passHash]), false);
    await assert.rejects(ctx.contract.read.getPass([999n]));
  });

  it("revoked passes no longer verify and double revoke reverts", async () => {
    const ctx = await deploy();
    const { passId, passHash } = await issue(ctx);
    await ctx.contract.write.revokePass([passId]);
    assert.equal(await ctx.contract.read.verifyPass([passId, passHash]), false);
    await assert.rejects(ctx.contract.write.revokePass([passId]));
  });

  it("expired passes no longer verify", async () => {
    const ctx = await deploy();
    const { passId, passHash } = await issue(ctx, 5n);
    const testClient = await ctx.viem.getTestClient();
    await testClient.increaseTime({ seconds: 10 });
    await testClient.mine({ blocks: 1 });
    assert.equal(await ctx.contract.read.verifyPass([passId, passHash]), false);
  });

  it("only the issuer can issue or revoke", async () => {
    const ctx = await deploy();
    const { passId, passHash, expiresAt } = await issue(ctx);
    const asHolder = await ctx.viem.getContractAt("QuantumPass", ctx.contract.address, {
      client: { wallet: ctx.holderClient },
    });
    await assert.rejects(
      asHolder.write.issuePass([ctx.holderClient.account.address, passHash, expiresAt]),
    );
    await assert.rejects(asHolder.write.revokePass([passId]));
  });

  it("rejects invalid issuance inputs", async () => {
    const ctx = await deploy();
    const block = await ctx.publicClient.getBlock();
    const future = block.timestamp + 3600n;
    const hash = await ctx.contract.read.computePassHash([
      ctx.holderClient.account.address,
      LABEL,
      future,
    ]);
    await assert.rejects(
      ctx.contract.write.issuePass([
        "0x0000000000000000000000000000000000000000",
        hash,
        future,
      ]),
    );
    await assert.rejects(
      ctx.contract.write.issuePass([
        ctx.holderClient.account.address,
        "0x0000000000000000000000000000000000000000000000000000000000000000",
        future,
      ]),
    );
    await assert.rejects(
      ctx.contract.write.issuePass([
        ctx.holderClient.account.address,
        hash,
        block.timestamp,
      ]),
    );
  });

  it("issuer can be rotated", async () => {
    const ctx = await deploy();
    await ctx.contract.write.transferIssuer([ctx.holderClient.account.address]);
    assert.equal(
      (await ctx.contract.read.issuer()).toLowerCase(),
      ctx.holderClient.account.address.toLowerCase(),
    );
  });
});
