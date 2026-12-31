import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";

const YEAR = 365n * 24n * 3600n;
const E18 = 10n ** 18n;
const OKB_USD = 40n * E18; // $40

async function deploy() {
  const [owner, team, alice, bob, keeper] = await ethers.getSigners();

  const Registrar = await ethers.getContractFactory("XenoRegistrar");
  const registrar = await Registrar.deploy(owner.address);
  const resolver = await (await ethers.getContractFactory("XenoResolver")).deploy(registrar);
  const price = await (await ethers.getContractFactory("ManualPriceSource")).deploy(owner.address, OKB_USD, 3600, 2000);

  const controller = await (await ethers.getContractFactory("XenoController")).deploy(
    owner.address, registrar, resolver, price, team.address,
  );
  await registrar.setController(controller, true);

  return { owner, team, alice, bob, keeper, registrar, resolver, price, controller };
}

async function cost(controller: any, label: string, years: bigint, who: string) {
  const [, okb] = await controller.registerPrice(label, years * YEAR, who);
  return okb as bigint;
}

describe("XenoController", () => {
  it("validates labels", async () => {
    const { controller } = await deploy();
    for (const ok of ["abc", "budi", "a-b", "x9-z", "a".repeat(63)]) expect(await controller.valid(ok), ok).to.equal(true);
    for (const bad of ["ab", "-ab", "ab-", "a--b", "Abc", "a b", "a.b", "a".repeat(64), "ümlaut"])
      expect(await controller.valid(bad), bad).to.equal(false);
  });

  it("prices by length in USD and converts to OKB", async () => {
    const { controller, alice } = await deploy();
    const [usd3, okb3] = await controller.registerPrice("abc", YEAR, alice.address);
    expect(usd3).to.equal(5n * E18);
    expect(okb3).to.equal((5n * E18 * E18) / OKB_USD);
    const [usd6] = await controller.registerPrice("abcdef", 2n * YEAR, alice.address);
    expect(usd6).to.equal(0n);
  });

  it("registers, mints the NFT, sets primary, refunds the excess and pays the treasury", async () => {
    const { controller, registrar, resolver, team, alice } = await deploy();
    const teamBefore = await ethers.provider.getBalance(team);
    const c = await cost(controller, "budi", 1n, alice.address);
    const before = await ethers.provider.getBalance(alice.address);
    const tx = await controller.connect(alice).register("budi", YEAR, true, { value: c + E18 });
    const r = await tx.wait();
    const gas = r!.gasUsed * r!.gasPrice;
    expect(await ethers.provider.getBalance(alice.address)).to.equal(before - c - gas);
    expect(await ethers.provider.getBalance(team)).to.equal(teamBefore + c);

    const id = await registrar.idOf("budi");
    expect(await registrar.ownerOf(id)).to.equal(alice.address);
    expect(await registrar.labelOf(id)).to.equal("budi");
    expect(await resolver.resolve("budi")).to.equal(alice.address);
    expect(await resolver.primaryName(alice.address)).to.equal("budi.xeno");
    expect(await registrar.tokenURI(id)).to.match(/^data:application\/json;base64,/);
  });

  it("rejects taken, invalid, underpaid and too-short registrations", async () => {
    const { controller, alice, bob } = await deploy();
    const c = await cost(controller, "budi", 1n, alice.address);
    await controller.connect(alice).register("budi", YEAR, false, { value: c });
    await expect(controller.connect(bob).register("budi", YEAR, false, { value: c })).to.be.revertedWithCustomError(
      { interface: (await ethers.getContractFactory("XenoRegistrar")).interface } as any, "NotAvailable",
    );
    await expect(controller.connect(bob).register("Bad", YEAR, false, { value: c })).to.be.revertedWithCustomError(controller, "InvalidName");
    await expect(controller.connect(bob).register("other", YEAR, false, { value: 1n })).to.be.revertedWithCustomError(controller, "InsufficientPayment");
    await expect(controller.connect(bob).register("other", YEAR - 1n, false, { value: c })).to.be.revertedWithCustomError(controller, "InvalidDuration");
  });

  it("charges the surcharge from the third name and caps at five", async () => {
    const { controller, alice } = await deploy();
    for (const [i, l] of ["one-a", "two-b", "three", "four-d", "five-e"].entries()) {
      const [usd, okb] = await controller.registerPrice(l, YEAR, alice.address);
      expect(usd).to.equal(((l.length === 5 ? 1n : 0n) + (i >= 2 ? 100n : 0n)) * E18);
      await controller.connect(alice).register(l, YEAR, false, { value: okb });
    }
    const [, okb] = await controller.registerPrice("sixth", YEAR, alice.address);
    await expect(controller.connect(alice).register("sixth", YEAR, false, { value: okb })).to.be.revertedWithCustomError(controller, "WalletLimit");
  });

  it("makes 6+ character names free when the default price is 0, keeping short names paid", async () => {
    const { controller, registrar, team, owner, alice } = await deploy();
    const teamBefore = await ethers.provider.getBalance(team);
    await controller.connect(owner).setYearlyPrices([3, 4, 5], [5n * E18, 3n * E18, 1n * E18], 0);
    const [usd, okb] = await controller.registerPrice("freebie", YEAR, alice.address);
    expect(usd).to.equal(0n);
    expect(okb).to.equal(0n);
    await controller.connect(alice).register("freebie", YEAR, true); // no OKB sent at all
    expect(await registrar.ownerOf(await registrar.idOf("freebie"))).to.equal(alice.address);
    expect(await ethers.provider.getBalance(team)).to.equal(teamBefore);
    const [, renew] = await controller.renewPrice("freebie", YEAR);
    expect(renew).to.equal(0n);
    await controller.connect(alice).renew("freebie", YEAR);
    // Short names still cost money.
    const [usd5] = await controller.registerPrice("abcde", YEAR, alice.address);
    expect(usd5).to.equal(E18);
    await expect(controller.connect(alice).setYearlyPrices([3], [1], 0)).to.be.revertedWithCustomError(controller, "OwnableUnauthorizedAccount");
  });

  it("reverts on a stale price", async () => {
    const { controller, price, alice } = await deploy();
    await time.increase(3601);
    await expect(controller.registerPrice("budi", YEAR, alice.address)).to.be.revertedWithCustomError(price, "Stale");
  });

  it("renews, expires, blocks transfers when expired and frees the name after the grace period", async () => {
    const { controller, registrar, resolver, alice, bob } = await deploy();
    await controller.connect(alice).register("budi", YEAR, true, { value: await cost(controller, "budi", 1n, alice.address) });
    const id = await registrar.idOf("budi");
    const exp1 = await registrar.expiries(id);
    const [, renewCost] = await controller.renewPrice("budi", YEAR);
    await controller.connect(bob).renew("budi", YEAR, { value: renewCost });
    expect(await registrar.expiries(id)).to.equal(exp1 + YEAR);

    await time.increaseTo(exp1 + YEAR + 1n);
    await expect(registrar.ownerOf(id)).to.be.revertedWithCustomError(registrar, "Expired");
    expect(await resolver.resolve("budi")).to.equal(ethers.ZeroAddress);
    expect(await resolver.primaryName(alice.address)).to.equal("");
    await expect(registrar.connect(alice).transferFrom(alice.address, bob.address, id)).to.be.revertedWithCustomError(registrar, "Expired");
    expect(await controller.available("budi")).to.equal(false); // grace period

    await time.increase(30 * 24 * 3600);
    // Keep the price source fresh for the new registration.
    expect(await controller.available("budi")).to.equal(true);
  });

  it("lets anyone re-register a lapsed name", async () => {
    const { controller, registrar, price, owner, alice, bob } = await deploy();
    await controller.connect(alice).register("budi", YEAR, false, { value: await cost(controller, "budi", 1n, alice.address) });
    await time.increase(YEAR + 31n * 24n * 3600n);
    await price.connect(owner).update(OKB_USD);
    await controller.connect(bob).register("budi", YEAR, false, { value: await cost(controller, "budi", 1n, bob.address) });
    expect(await registrar.ownerOf(await registrar.idOf("budi"))).to.equal(bob.address);
  });
});

describe("XenoResolver", () => {
  it("scopes records to the current owner so they reset on transfer", async () => {
    const { controller, registrar, resolver, alice, bob } = await deploy();
    await controller.connect(alice).register("budi", YEAR, true, { value: await cost(controller, "budi", 1n, alice.address) });
    const id = await registrar.idOf("budi");
    await resolver.connect(alice).setText(id, "description", "halo");
    await resolver.connect(alice).setAddr(id, bob.address);
    expect(await resolver.text(id, "description")).to.equal("halo");
    expect(await resolver.resolve("budi")).to.equal(bob.address);
    expect(await resolver.primaryName(alice.address)).to.equal(""); // no longer points to alice
    await expect(resolver.connect(bob).setText(id, "description", "x")).to.be.revertedWithCustomError(resolver, "NotNameOwner");

    await registrar.connect(alice).transferFrom(alice.address, bob.address, id);
    expect(await resolver.text(id, "description")).to.equal("");
    expect(await resolver.resolve("budi")).to.equal(bob.address);
    await resolver.connect(bob).setPrimary(id);
    expect(await resolver.primaryName(bob.address)).to.equal("budi.xeno");
  });

  it("only lets controllers set primary on behalf of others", async () => {
    const { controller, registrar, resolver, alice, bob } = await deploy();
    await controller.connect(alice).register("budi", YEAR, false, { value: await cost(controller, "budi", 1n, alice.address) });
    await expect(resolver.connect(bob).setPrimaryFor(alice.address, await registrar.idOf("budi"))).to.be.revertedWithCustomError(resolver, "NotController");
    await expect(resolver.connect(bob).setPrimary(await registrar.idOf("budi"))).to.be.revertedWithCustomError(resolver, "NotResolvingToCaller");
  });
});

describe("ManualPriceSource", () => {
  it("limits keeper moves but not the owner", async () => {
    const { price, owner, keeper } = await deploy();
    await expect(price.connect(keeper).update(OKB_USD)).to.be.revertedWithCustomError(price, "NotKeeper");
    await price.setKeeper(keeper.address, true);
    await price.connect(keeper).update((OKB_USD * 119n) / 100n);
    await expect(price.connect(keeper).update(OKB_USD * 2n)).to.be.revertedWithCustomError(price, "MoveTooLarge");
    await price.connect(owner).update(OKB_USD * 2n);
    expect(await price.okbUsd()).to.equal(OKB_USD * 2n);
  });
});

describe("XenoRegistrar listing", () => {
  it("pages through names and does not repeat a re-registered one", async () => {
    const { controller, registrar, price, owner, alice, bob } = await deploy();
    for (const l of ["free-one", "free-two", "xyz"])
      await controller.connect(alice).register(l, YEAR, false, { value: await cost(controller, l, 1n, alice.address) });
    expect(await registrar.count()).to.equal(3n);
    expect((await registrar.page(1, 50)).map((n: any) => n.label)).to.deep.equal(["free-two", "xyz"]);
    expect((await registrar.page(0, 2)).length).to.equal(2);
    expect((await registrar.page(9, 5)).length).to.equal(0);

    await time.increase(YEAR + 31n * 24n * 3600n);
    expect((await registrar.page(0, 1))[0].owner).to.equal(ethers.ZeroAddress);
    await price.connect(owner).update(OKB_USD);
    await controller.connect(bob).register("free-one", YEAR, false);
    expect(await registrar.count()).to.equal(3n);
    expect((await registrar.page(0, 1))[0].owner).to.equal(bob.address);
  });
});
