import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ganache from 'ganache';
import { createWalletClient, createPublicClient, custom, parseEther, defineChain } from 'viem';

const { abi, bytecode } = JSON.parse(readFileSync(new URL('../src/registry.json', import.meta.url)));
const PRICES = ['0.05', '0.03', '0.01', '0.002'].map((p) => parseEther(p));
const DAY = 86400;

async function setup() {
  const provider = ganache.provider({ logging: { quiet: true }, chain: { chainId: 1337 }, miner: { defaultTransactionGasLimit: 8_000_000 } });
  // Ganache reports reverts as -32000; real nodes, X Layer included, use code 3.
  const transport = custom({
    request: (r) => provider.request(r).catch((e) => {
      throw Object.assign(new Error(e.message), { code: typeof e.data === 'string' ? 3 : e.code, data: e.data });
    }),
  });
  const chain = defineChain({ id: 1337, name: 't', nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 }, rpcUrls: { default: { http: [] } } });
  const pub = createPublicClient({ chain, transport, pollingInterval: 10, cacheTime: 0 });
  const wallet = createWalletClient({ chain, transport });
  const [admin, ann, bob] = await wallet.getAddresses();
  const hash = await wallet.deployContract({ abi, bytecode, args: [PRICES], account: admin });
  const { contractAddress: address } = await pub.waitForTransactionReceipt({ hash });
  const read = (functionName, ...args) => pub.readContract({ address, abi, functionName, args });
  const send = async (account, functionName, args, value = 0n) => {
    await pub.simulateContract({ address, abi, functionName, args, account, value });
    const h = await wallet.writeContract({ address, abi, functionName, args, account, value });
    return pub.waitForTransactionReceipt({ hash: h });
  };
  const forward = async (s) => {
    await provider.request({ method: 'evm_increaseTime', params: [s] });
    await provider.request({ method: 'evm_mine', params: [] });
  };
  return { pub, address, admin, ann, bob, read, send, forward, zero: '0x' + '0'.repeat(40) };
}
const same = (a, b) => assert.equal(a.toLowerCase(), b.toLowerCase());

test('register, resolve, primary, profile', async () => {
  const { ann, bob, read, send } = await setup();
  await assert.rejects(send(ann, 'register', ['abc', 1n, true], PRICES[3]), /WrongPayment/);
  await send(ann, 'register', ['abc', 2n, true], PRICES[0] * 2n);
  same(await read('resolve', 'abc'), ann);
  assert.equal(await read('primaryOf', ann), 'abc');
  await assert.rejects(send(bob, 'register', ['abc', 1n, false], PRICES[0]), /Unavailable/);
  const id = await read('idOf', 'abc');
  await assert.rejects(send(bob, 'setProfile', [id, 'x', '']), /NotNameOwner/);
  await send(ann, 'setProfile', [id, 'hello', 'https://example.com']);
  assert.equal((await read('nameById', id)).bio, 'hello');
  const uri = await read('tokenURI', id);
  assert.equal(JSON.parse(Buffer.from(uri.split(',')[1], 'base64')).name, 'abc.xeno');
});

test('label rules', async () => {
  const { read } = await setup();
  for (const l of ['abc', 'a-b', '007', 'a'.repeat(32)]) assert.equal(await read('valid', l), true, l);
  for (const l of ['', 'ab', 'Abc', '-ab', 'ab-', 'a b', 'a.b', 'é12', 'a'.repeat(33)]) assert.equal(await read('valid', l), false, l);
});

test('sale pays the seller, keeps the fee and resets the name', async () => {
  const { pub, address, admin, ann, bob, read, send } = await setup();
  await send(ann, 'register', ['trader', 1n, true], PRICES[3]);
  const id = await read('idOf', 'trader');
  await assert.rejects(send(bob, 'buy', [id], 1n), /NotForSale/);
  const price = parseEther('10');
  await send(ann, 'setProfile', [id, 'mine', '']);
  await send(ann, 'list', [id, price]);
  await assert.rejects(send(bob, 'buy', [id], price - 1n), /WrongPayment/);
  const before = await pub.getBalance({ address: ann });
  await send(bob, 'buy', [id], price);
  assert.equal(await pub.getBalance({ address: ann }) - before, parseEther('9.75'));
  assert.equal(await pub.getBalance({ address }), parseEther('0.25') + PRICES[3]);
  const n = await read('nameById', id);
  same(n.owner, bob);
  assert.equal(n.price, 0n);
  assert.equal(n.bio, '');
  assert.equal(await read('primaryOf', ann), '');
  assert.equal(await read('salesVolume'), price);
  await assert.rejects(send(ann, 'withdraw', []), /OwnableUnauthorizedAccount/);
  await send(admin, 'withdraw', []);
  assert.equal(await pub.getBalance({ address }), 0n);
});

test('a plain transfer cancels the listing', async () => {
  const { ann, bob, read, send } = await setup();
  await send(ann, 'register', ['gifted', 1n, false], PRICES[3]);
  const id = await read('idOf', 'gifted');
  await send(ann, 'list', [id, 5n]);
  await send(ann, 'transferFrom', [ann, bob, id]);
  assert.equal((await read('nameById', id)).price, 0n);
});

test('expiry, grace, renewal and re-registration', async () => {
  const { ann, bob, read, send, forward, zero } = await setup();
  await send(ann, 'register', ['fading', 1n, true], PRICES[3]);
  const id = await read('idOf', 'fading');
  await send(ann, 'list', [id, 5n]);
  await forward(366 * DAY);
  same(await read('resolve', 'fading'), zero);
  assert.equal(await read('primaryOf', ann), '');
  assert.equal(await read('available', 'fading'), false);
  await assert.rejects(send(bob, 'buy', [id], 5n), /Expired/);
  await send(bob, 'renew', [id, 1n], PRICES[3]);
  same(await read('resolve', 'fading'), ann);
  await forward(400 * DAY);
  await assert.rejects(send(ann, 'renew', [id, 1n], PRICES[3]), /Expired/);
  await send(bob, 'register', ['fading', 1n, false], PRICES[3]);
  same(await read('resolve', 'fading'), bob);
  assert.equal(await read('totalSupply'), 1n);
  assert.equal((await read('nameById', id)).price, 0n);
});

test('paging', async () => {
  const { ann, read, send } = await setup();
  for (const l of ['first1', 'second', 'third3']) await send(ann, 'register', [l, 1n, false], PRICES[3]);
  assert.deepEqual((await read('page', 1n, 50n)).map((n) => n.label), ['second', 'third3']);
  assert.deepEqual(await read('page', 9n, 5n), []);
  assert.equal((await read('namesOf', ann)).length, 3);
});
