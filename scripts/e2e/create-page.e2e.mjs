// End-to-end: run site/create/create.js against real V37 contracts on a local chain-1990 Anvil.
const [,, RPCURL, PAGE] = process.argv;
const els = {};
const el = (id) => els[id] ??= { id, value: '', textContent: '', disabled: false, readOnly: false, className: '',
  children: [], listeners: {}, scrollTop: 0, scrollHeight: 0,
  addEventListener(t, f) { this.listeners[t] = f; }, appendChild(c) { this.children.push(c); return c; },
  append(...c) { this.children.push(...c); }, replaceChildren() { this.children = []; }, focus() {} };
globalThis.document = { getElementById: el, createElement: () => el('tmp' + Math.random()) };
globalThis.Option = class { constructor(t, v) { this.text = t; this.value = v; } };
globalThis.window = globalThis;
globalThis.__SENTINEL_TEST_RPC = RPCURL;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  if (String(url).startsWith('https://sdk-live.qie.digital/')) {
    const name = decodeURIComponent(String(url).split('/').pop());
    const known = { 'demo.qie': '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC' };
    const ok = name in known;
    return { ok, json: async () => ok ? { status: 'SUCCESS', data: { owner: known[name], domainName: name, domainType: 'free' } } : { status: 'FAIL' } };
  }
  return realFetch(url, opts);
};
const ACCOUNT = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8'; // anvil #1 (unlocked)
let id = 0;
const raw = async (method, params) => { const r = await fetch(RPCURL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) }).then((x) => x.json()); if (r.error) { const e = new Error(r.error.message); e.data = r.error.data; throw e; } return r.result; };
globalThis.ethereum = { request: async ({ method, params }) => method === 'eth_requestAccounts' ? [ACCOUNT] : raw(method, params || []), on() {} };
const page = await import(PAGE);
const logs = () => els.log.children.map((c) => c.textContent).join('\n');
const click = async (bid) => { await els[bid].listeners.click(); await new Promise((r) => setTimeout(r, 50)); };
const assert = (c, m) => { if (!c) { console.log(logs()); throw new Error('FAIL: ' + m); } console.log('ok -', m); };

// unit checks
assert(page.parseQusdc('0.25') === 250000n, 'parseQusdc 0.25');
let threw = false; try { page.parseQusdc('1,000'); } catch { threw = true; } assert(threw, 'parseQusdc rejects comma');
threw = false; try { page.parseQusdc('1.5', 1000000n); } catch { threw = true; } assert(threw, 'parseQusdc enforces cap');
assert(page.fmt(1050000n) === '1.05' && page.fmt(5000000n) === '5', 'fmt');

await page.connect();
assert(els['btn-create'].disabled === false, 'connected, create enabled');
// try above-cap -> must refuse before wallet
el('executor').value = '0xD0612b00030AC351EAb6A7800E4b7679e3f7D95A'; el('maxtx').value = '0.5'; el('daily').value = '1';
await click('btn-create');
assert(page.state.vaults.length === 1, 'vault created and listed via getDeployedVaults');
assert(/Your vault: 0x[0-9a-f]{40}/.test(logs()), 'VaultCreated event parsed');
const vault = page.state.vaults[0];
el('vault-select').value = vault;
el('recipient').value = 'nobody.qie'; await click('btn-recipient');
assert(/not a registered QIE ID/.test(logs()), 'unregistered .qie name refused before any transaction');
el('recipient').value = 'demo.qie'; await click('btn-recipient');
assert(/QIE ID demo\.qie → 0x3C44/.test(logs()), 'QIE ID demo.qie resolved to its owner address');
el('autolimit').value = '0.6'; await click('btn-autolimit');
assert(/Maximum is 0.5 QUSDC/.test(logs()), 'auto limit above max-per-payment refused client-side');
el('autolimit').value = '0.05'; await click('btn-autolimit');
let info = await page.readVault(vault);
assert(info.auto === 50000n && info.maxTx === 500000n && info.daily === 1000000n, 'limits on-chain match form');
el('fund').value = '0.2'; await click('btn-fund');
info = await page.readVault(vault);
assert(info.bal === 200000n, 'vault funded 0.2 QUSDC');
// foreign target must be refused
threw = false; try { await page.send('0x000000000000000000000000000000000000dEaD', '0x', 'x'); } catch (e) { threw = /Refusing/.test(e.message); }
assert(threw, 'send() refuses non-whitelisted targets');
assert((await raw('eth_call',[{to:info.guard,data:'0x4df6d6cc'+'0'.repeat(24)+'3c44cdddb6a900fa2b585dd299e03d12fa4293bc'},'latest'])).endsWith('1'), 'recipient allowlisted on-chain');
// agent pays alone (impersonated demo agent)
const AG='0xd0612b00030ac351eab6a7800e4b7679e3f7d95a';
await raw('anvil_impersonateAccount',[AG]); await raw('anvil_setBalance',[AG,'0xde0b6b3a7640000']);
const enc=(h)=>h.replace(/^0x/,'').padStart(64,'0');
const pay=async(amt,nonce)=>{const h=await raw('eth_sendTransaction',[{from:AG,to:vault,data:'0x669ecd31'+enc('3c44cdddb6a900fa2b585dd299e03d12fa4293bc')+enc(amt.toString(16))+enc(nonce.toString(16))}]); for(let i=0;i<20;i++){const r=await raw('eth_getTransactionReceipt',[h]); if(r) return r.status; await new Promise(x=>setTimeout(x,200));}};
assert(await pay(50000n,1)==='0x1', 'demo agent paid 0.05 alone (no owner signature)');
let refused=false; try{ refused=(await pay(60000n,2))!=='0x1';}catch{refused=true;} assert(refused,'agent 0.06 > 0.05 auto limit refused');
// owner pauses + withdraws via page code
info = await page.readVault(vault);
await page.send(vault,'0x8456cb59','Pause');
info = await page.readVault(vault); assert(info.paused,'paused from page');
refused=false; try{ refused=(await pay(10000n,3))!=='0x1';}catch{refused=true;} assert(refused,'agent blocked while paused');
await page.send(vault,'0x9639011e'+page.encAddr(page.state.account)+page.encUint(info.bal),'Withdraw');
info = await page.readVault(vault); assert(info.bal===0n,'owner withdrew remaining balance from page');
console.log(logs().split('\n').slice(-6).join('\n'));

process.exit(0);
