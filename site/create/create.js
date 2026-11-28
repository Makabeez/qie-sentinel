// QIE Sentinel — public "create your capped vault" page.
// No keys, no backend. Reads go to the public QIE RPC; writes are eth_sendTransaction requests the
// user's own wallet must confirm. Transaction targets are restricted to the factory, QUSDC and
// vaults the connected account created through the factory.
// Official QIE endpoints, tried in order; a JSON-RPC error (e.g. a revert) is returned, not retried.
const RPCS = globalThis.__SENTINEL_TEST_RPC ? [globalThis.__SENTINEL_TEST_RPC]
  : ['https://rpc1mainnet.qie.digital', 'https://evm-rpc.qie.digital', 'https://mainnet.qie.digital/api/eth-rpc'];
const RPC = RPCS[0];
const EXPLORER = 'https://mainnet.qie.digital';
const CHAIN_ID = 1990;
const CHAIN_HEX = '0x7c6';
const FACTORY = '0x12eF30687F3640473ff1473dB98532c8Ce3F0BC9';
const QUSDC = '0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5';
const DEMO_AGENT = '0xD0612b00030AC351EAb6A7800E4b7679e3f7D95A';
const CAP_TX = 1_000_000n;
const CAP_DAY = 5_000_000n;
const TOPIC_VAULT_CREATED = '0x6d3049412176cd11b3d1c82b4511d11208ea1e496eb56a2ced66220652987836';

const SEL = {
  createVault: '0x486b0acb', getDeployedVaults: '0x47555688', totalVaults: '0x8d654023',
  setRecipient: '0xb33480ca', setAutoLimit: '0xde9a6690', transfer: '0xa9059cbb', balanceOf: '0x70a08231',
  owner: '0x8da5cb5b', executor: '0xc34c08e5', autoLimitPerTx: '0x5a9ace6c', guard: '0x7ceab3b1',
  balance: '0xb69ef8a8', remainingToday: '0xfc3c5515', paused: '0x5c975abb', pause: '0x8456cb59',
  unpause: '0x3f4ba83a', emergencyRecover: '0x9639011e', maxPerTransfer: '0xd1129bf3', dailyLimit: '0x67eeba0c',
};
const ERRORS = {
  '0x4d84baa8': 'AbovePreviewCap: limits exceed 1 QUSDC per payment / 5 QUSDC per day',
  '0x5a0df4d3': 'ExecutorMustDifferFromOwner: the agent address must not be your own wallet',
  '0x710c9497': 'InvalidExecutor: agent address is zero',
  '0x3a545181': 'AutoLimitExceeded: auto-pay limit must be ≤ max per payment',
  '0x118cdaa7': 'Not the vault owner',
  '0xd93c0665': 'Vault is paused',
  '0x8dfc202b': 'Pause the vault before withdrawing',
  '0xe55fb509': 'Invalid limits',
  '0xd92e233d': 'Zero address not allowed',
  '0x17858bbe': 'Recipient cannot be the vault itself',
  '0xa2f6c549': 'Invalid recovery amount',
  '0xe450d38c': 'Insufficient QUSDC balance',
  '0xea009932': 'Owner and agent must be different addresses',
};

const $ = (id) => document.getElementById(id);
const state = { account: null, vaults: [] };
const ADDR = /^0x[0-9a-fA-F]{40}$/;
// QIE ID: free, keyless, read-only name lookup published by the QIE team (Hackathon 3.0 builder checklist).
const QIE_ID_LOOKUP = 'https://sdk-live.qie.digital/api/v1/domains/public/lookup/';
const QIE_NAME = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.qie$/;
async function resolveQieName(input) {
  const name = String(input).trim().toLowerCase();
  if (!QIE_NAME.test(name)) throw new Error('Not a valid .qie name');
  const res = await fetch(QIE_ID_LOOKUP + encodeURIComponent(name), { headers: { accept: 'application/json' } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.status !== 'SUCCESS') throw new Error(`${name} is not a registered QIE ID`);
  const owner = body?.data?.owner;
  if (!ADDR.test(owner || '') || String(body.data.domainName).toLowerCase() !== name) throw new Error('QIE ID lookup returned an unexpected answer');
  return { name, address: owner, tier: body.data.domainType || 'unknown' };
}
async function recipientFromInput(raw) {
  const v = String(raw).trim();
  if (ADDR.test(v)) return { address: v, label: v };
  if (v.toLowerCase().endsWith('.qie')) {
    const r = await resolveQieName(v);
    log(`QIE ID ${r.name} → ${r.address} (${r.tier} tier). The vault stores this address; your wallet will show it.`);
    return { address: r.address, label: `${r.name} (${short(r.address)})` };
  }
  throw new Error('Recipient must be a 0x… address or a .qie name');
}

// ---------- ABI helpers ----------
const word = (hex) => hex.replace(/^0x/, '').toLowerCase().padStart(64, '0');
const encAddr = (a) => { if (!ADDR.test(a)) throw new Error('Invalid address'); return word(a); };
const encUint = (n) => { const v = BigInt(n); if (v < 0n) throw new Error('Negative'); return word(v.toString(16)); };
const encBool = (b) => word(b ? '1' : '0');
const decUint = (hex) => BigInt(hex && hex !== '0x' ? hex : '0x0');
const decAddr = (hex) => '0x' + hex.replace(/^0x/, '').slice(24, 64);
function decAddrArray(hex) {
  const h = hex.replace(/^0x/, '');
  if (h.length < 128) return [];
  const len = Number(BigInt('0x' + h.slice(64, 128)));
  const out = [];
  for (let i = 0; i < len && i < 200; i++) out.push(checksumless('0x' + h.slice(128 + i * 64 + 24, 128 + (i + 1) * 64)));
  return out;
}
const checksumless = (a) => a.toLowerCase();

// ---------- amounts (6 decimals, dot only) ----------
function parseQusdc(text, max) {
  const t = String(text).trim();
  if (!/^\d+(\.\d{1,6})?$/.test(t)) throw new Error('Use a plain number like 0.25 (dot decimal, max 6 decimals)');
  const [i, f = ''] = t.split('.');
  const v = BigInt(i) * 1_000_000n + BigInt((f + '000000').slice(0, 6));
  if (v === 0n) throw new Error('Amount must be greater than zero');
  if (max !== undefined && v > max) throw new Error(`Maximum is ${fmt(max)} QUSDC`);
  return v;
}
const fmt = (v) => { const s = BigInt(v).toString().padStart(7, '0'); return `${s.slice(0, -6)}.${s.slice(-6)}`.replace(/\.?0+$/, '') || '0'; };
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;

// ---------- RPC ----------
let rpcId = 0;
async function rpc(method, params) {
  let lastErr;
  for (const url of RPCS) {
    let body;
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: ctl.signal,
        body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }) });
      clearTimeout(t);
      body = await res.json();
    } catch (err) { lastErr = err; continue; } // endpoint down: try the next one
    if (body.error) { const e = new Error(body.error.message || 'RPC error'); e.data = body.error.data; throw e; }
    return body.result;
  }
  throw new Error(`All QIE RPC endpoints unreachable (${lastErr?.message || 'network'})`);
}
const call = (to, data) => rpc('eth_call', [{ to, data }, 'latest']);

// ---------- log ----------
function log(line, cls) {
  const el = $('log');
  const row = document.createElement('div');
  if (cls) row.className = cls;
  row.textContent = `${new Date().toLocaleTimeString()}  ${line}`;
  el.appendChild(row);
  el.scrollTop = el.scrollHeight;
}
function logLink(prefix, hash) {
  const el = $('log');
  const row = document.createElement('div');
  row.textContent = `${new Date().toLocaleTimeString()}  ${prefix} `;
  const a = document.createElement('a');
  a.href = `${EXPLORER}/tx/${hash}`; a.target = '_blank'; a.rel = 'noopener noreferrer';
  a.className = 'verified-link'; a.textContent = `${short(hash)} ↗`;
  row.appendChild(a); el.appendChild(row);
}
function explainError(err) {
  const data = typeof err?.data === 'string' ? err.data : err?.data?.data || err?.error?.data || '';
  const sel = typeof data === 'string' ? data.slice(0, 10) : '';
  if (ERRORS[sel]) return ERRORS[sel];
  if (err?.code === 4001) return 'Rejected in wallet — nothing was sent';
  return (err?.message || String(err)).slice(0, 220);
}

// ---------- wallet ----------
const eth = () => window.ethereum;
async function connect() {
  if (!eth()) { log('No browser wallet found. Install a wallet that supports custom EVM chains (QIE Wallet, MetaMask, Rabby).', 'warn'); return; }
  try {
    const [acct] = await eth().request({ method: 'eth_requestAccounts' });
    await ensureChain();
    state.account = acct.toLowerCase();
    $('connect').textContent = short(acct);
    $('wallet-status').textContent = `Connected ${acct} on QIE Mainnet.`;
    ['btn-create'].forEach((id) => { $(id).disabled = false; });
    await refresh();
  } catch (err) { log(explainError(err), 'warn'); }
}
async function ensureChain() {
  const current = await eth().request({ method: 'eth_chainId' });
  if (parseInt(current, 16) === CHAIN_ID) return;
  try {
    await eth().request({ method: 'wallet_switchEthereumChain', params: [{ chainId: CHAIN_HEX }] });
  } catch (err) {
    if (err?.code !== 4902) throw err;
    await eth().request({ method: 'wallet_addEthereumChain', params: [{ chainId: CHAIN_HEX, chainName: 'QIE Mainnet',
      nativeCurrency: { name: 'QIE', symbol: 'QIE', decimals: 18 }, rpcUrls: [RPC], blockExplorerUrls: [EXPLORER] }] });
  }
  const after = await eth().request({ method: 'eth_chainId' });
  if (parseInt(after, 16) !== CHAIN_ID) throw new Error('Please switch your wallet to QIE Mainnet (chain 1990)');
}

function allowedTarget(to) {
  const t = to.toLowerCase();
  return t === FACTORY.toLowerCase() || t === QUSDC.toLowerCase() || state.vaults.includes(t);
}
async function send(to, data, label) {
  if (!state.account) throw new Error('Connect a wallet first');
  if (!allowedTarget(to)) throw new Error('Refusing to send to an address that is not the factory, QUSDC or your own vault');
  await ensureChain();
  // Simulate first so the user sees the contract's reason before the wallet popup.
  try { await rpc('eth_call', [{ from: state.account, to, data }, 'latest']); }
  catch (err) { throw new Error(`Simulation refused: ${explainError(err)}`); }
  log(`${label}: confirm in your wallet…`);
  const hash = await eth().request({ method: 'eth_sendTransaction', params: [{ from: state.account, to, data, value: '0x0' }] });
  logLink(`${label}: sent`, hash);
  const receipt = await waitReceipt(hash);
  if (receipt.status !== '0x1') throw new Error(`${label}: transaction reverted on-chain`);
  log(`${label}: confirmed in block ${parseInt(receipt.blockNumber, 16)} ✓`);
  return receipt;
}
async function waitReceipt(hash) {
  for (let i = 0; i < 90; i++) {
    const r = await rpc('eth_getTransactionReceipt', [hash]).catch(() => null);
    if (r) return r;
    await new Promise((res) => setTimeout(res, 2000));
  }
  throw new Error('Still pending after 3 minutes; check the explorer link above');
}

// ---------- reads ----------
async function loadStats() {
  try { $('stat-vaults').textContent = decUint(await call(FACTORY, SEL.totalVaults)).toString(); }
  catch { $('stat-vaults').textContent = 'RPC unavailable'; }
}
async function loadVaults() {
  if (!state.account) return;
  const raw = await call(FACTORY, SEL.getDeployedVaults + encAddr(state.account));
  state.vaults = decAddrArray(raw);
}
async function readVault(v) {
  const [owner, executor, auto, bal, guardRaw, paused] = await Promise.all([
    call(v, SEL.owner), call(v, SEL.executor), call(v, SEL.autoLimitPerTx), call(v, SEL.balance), call(v, SEL.guard), call(v, SEL.paused)]);
  const guard = decAddr(guardRaw);
  const [maxTx, daily, remaining] = await Promise.all([call(guard, SEL.maxPerTransfer), call(guard, SEL.dailyLimit), call(guard, SEL.remainingToday)]);
  return { vault: v, owner: decAddr(owner), executor: decAddr(executor), auto: decUint(auto), bal: decUint(bal),
    guard, paused: decUint(paused) === 1n, maxTx: decUint(maxTx), daily: decUint(daily), remaining: decUint(remaining) };
}
async function refresh() {
  await loadStats();
  if (!state.account) return;
  try {
    await loadVaults();
    const bal = decUint(await call(QUSDC, SEL.balanceOf + encAddr(state.account)));
    $('qusdc-balance').textContent = `Your QUSDC balance: ${fmt(bal)}`;
    const select = $('vault-select');
    select.replaceChildren();
    if (!state.vaults.length) {
      select.appendChild(new Option('No vault yet — create one in step 1', ''));
    } else {
      [...state.vaults].reverse().forEach((v) => select.appendChild(new Option(v, v)));
    }
    const has = state.vaults.length > 0;
    ['btn-recipient', 'btn-autolimit', 'btn-fund'].forEach((id) => { $(id).disabled = !has; });
    await renderVaults();
  } catch (err) { log(`Could not read your vaults: ${explainError(err)}`, 'warn'); }
}
async function renderVaults() {
  const list = $('vault-list');
  list.replaceChildren();
  if (!state.vaults.length) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'No vaults created by this wallet yet.'; list.appendChild(p); return; }
  for (const v of [...state.vaults].reverse()) {
    const info = await readVault(v).catch(() => null);
    const item = document.createElement('article'); item.className = 'vault-item';
    const h = document.createElement('h3');
    const a = document.createElement('a'); a.className = 'verified-link'; a.href = `${EXPLORER}/address/${v}`; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = `${v} ↗`;
    h.appendChild(a); item.appendChild(h);
    if (!info) { const p = document.createElement('p'); p.className = 'warn'; p.textContent = 'RPC read failed for this vault.'; item.appendChild(p); list.appendChild(item); continue; }
    const kv = document.createElement('div'); kv.className = 'vault-kv';
    const cells = [
      ['BALANCE', `${fmt(info.bal)} QUSDC`], ['AGENT AUTO-PAY', info.auto === 0n ? 'off' : `≤ ${fmt(info.auto)}`],
      ['LEFT TODAY', `${fmt(info.remaining)} / ${fmt(info.daily)}`], ['STATUS', info.paused ? 'PAUSED' : 'active'],
      ['MAX PER PAYMENT', `${fmt(info.maxTx)} QUSDC`], ['AGENT', info.executor.toLowerCase() === DEMO_AGENT.toLowerCase() ? 'public demo agent' : short(info.executor)],
      ['OWNER', info.owner.toLowerCase() === state.account ? 'you' : short(info.owner)], ['GUARD', short(info.guard)],
    ];
    for (const [k, val] of cells) { const d = document.createElement('div'); const s = document.createElement('span'); s.textContent = k; const b = document.createElement('b'); b.textContent = val; d.append(s, b); kv.appendChild(d); }
    item.appendChild(kv);
    if (info.owner.toLowerCase() === state.account) {
      const actions = document.createElement('div'); actions.className = 'vault-actions';
      const mk = (label, fn, enabled = true) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn secondary'; b.textContent = label; b.disabled = !enabled; b.addEventListener('click', () => run(fn)); return b; };
      actions.append(
        mk(info.paused ? 'Unpause' : 'Pause agent', () => send(v, info.paused ? SEL.unpause : SEL.pause, info.paused ? 'Unpause' : 'Pause')),
        mk('Withdraw all to me', () => send(v, SEL.emergencyRecover + encAddr(state.account) + encUint(info.bal), 'Withdraw'), info.paused && info.bal > 0n),
      );
      item.appendChild(actions);
    }
    list.appendChild(item);
  }
}

// ---------- actions ----------
let busy = false;
async function run(fn) {
  if (busy) return; busy = true;
  try { await fn(); await refresh(); } catch (err) { log(err.message?.startsWith('Simulation') ? err.message : explainError(err), 'warn'); }
  finally { busy = false; }
}
function selectedVault() { const v = $('vault-select').value; if (!v || !state.vaults.includes(v.toLowerCase())) throw new Error('Pick one of your vaults'); return v; }

$('connect').addEventListener('click', connect);
$('executor-mode').addEventListener('change', (e) => {
  const own = e.target.value === 'own';
  $('executor').readOnly = !own;
  $('executor').value = own ? '' : DEMO_AGENT;
  if (own) $('executor').focus();
});
$('btn-create').addEventListener('click', () => run(async () => {
  const exec = $('executor').value.trim();
  if (!ADDR.test(exec)) throw new Error('Agent address must be a 0x… address');
  if (exec.toLowerCase() === state.account) throw new Error('The agent address must not be your own wallet');
  const maxTx = parseQusdc($('maxtx').value, CAP_TX);
  const daily = parseQusdc($('daily').value, CAP_DAY);
  if (maxTx > daily) throw new Error('Max per payment cannot exceed the daily budget');
  const receipt = await send(FACTORY, SEL.createVault + encAddr(exec) + encUint(maxTx) + encUint(daily), 'Create vault');
  const ev = (receipt.logs || []).find((l) => l.address?.toLowerCase() === FACTORY.toLowerCase() && l.topics?.[0] === TOPIC_VAULT_CREATED);
  if (ev) log(`Your vault: ${decAddr(ev.topics[2])} — now approve a recipient in step 2.`);
}));
$('btn-recipient').addEventListener('click', () => run(async () => {
  const v = selectedVault();
  const r = await recipientFromInput($('recipient').value);
  if (r.address.toLowerCase() === v.toLowerCase()) throw new Error('Recipient cannot be the vault itself');
  await send(v, SEL.setRecipient + encAddr(r.address) + encBool(true), `Approve ${r.label}`);
}));
$('recipient').addEventListener('change', async () => {
  const v = $('recipient').value.trim();
  if (!v.toLowerCase().endsWith('.qie')) return;
  try { const r = await resolveQieName(v); $('recipient-hint').textContent = `${r.name} → ${r.address} (QIE ID, ${r.tier})`; }
  catch (err) { $('recipient-hint').textContent = err.message; }
});
$('btn-autolimit').addEventListener('click', () => run(async () => {
  const v = selectedVault(); const info = await readVault(v);
  const lim = parseQusdc($('autolimit').value, info.maxTx);
  await send(v, SEL.setAutoLimit + encUint(lim), 'Set auto-pay limit');
}));
$('btn-fund').addEventListener('click', () => run(async () => {
  const v = selectedVault(); const amt = parseQusdc($('fund').value, CAP_DAY);
  await send(QUSDC, SEL.transfer + encAddr(v) + encUint(amt), 'Fund vault');
}));
if (eth()?.on) {
  eth().on('accountsChanged', () => { state.account = null; state.vaults = []; $('connect').textContent = 'Connect wallet'; $('wallet-status').textContent = 'Account changed — reconnect.'; });
  eth().on('chainChanged', () => window.location.reload());
}
loadStats();
export { resolveQieName, recipientFromInput, parseQusdc, fmt, decAddrArray, encAddr, encUint, allowedTarget, state, refresh, readVault, send, connect };
