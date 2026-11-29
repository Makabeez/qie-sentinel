<div align="center">

![QIE Sentinel — Autonomous proposals, human-controlled funds](assets/qie-sentinel-banner-v2.svg)

**Source-verified on QIE Mainnet · AI + Autonomous Agents · Hackathon 2026**

[![Solidity](https://img.shields.io/badge/Solidity-0.8.24-34495e?logo=solidity)](foundry.toml)
[![QIE Mainnet](https://img.shields.io/badge/QIE_Mainnet-chain_1990-0cae97)](https://mainnet.qie.digital/)
[![Contracts verified](https://img.shields.io/badge/Source-Verified-1aa98b)](https://mainnet.qie.digital/address/0xb752F05a55059C89a43a289d5d055F303B6DD96E?tab=contract)
[![Foundry CI](https://github.com/Makabeez/qie-sentinel/actions/workflows/foundry.yml/badge.svg)](https://github.com/Makabeez/qie-sentinel/actions/workflows/foundry.yml)
[![Agent CI](https://github.com/Makabeez/qie-sentinel/actions/workflows/agent-ci.yml/badge.svg)](https://github.com/Makabeez/qie-sentinel/actions/workflows/agent-ci.yml)

**[Live security lab](https://qie-sentinel-peach.vercel.app/#demo)** · **[Watch the 1:52 V37 demo](https://youtu.be/fXQMkjxJTO8)** · **[On-chain receipts](https://qie-sentinel-peach.vercel.app/#proof)** · **[Architecture](docs/ARCHITECTURE.md)** · **[Security disclosures](docs/SECURITY.md)**

</div>

## Give your AI agent a debit card, not your seed phrase

AI agents are starting to pay for things. Today you either hand them your whole wallet or approve every cent yourself. **QIE Sentinel is the third option:** the owner sets an allowance, small payments to approved recipients settle instantly with the agent's key, and anything bigger waits for the owner's exact EIP-712 signature. If the agent key is stolen, the most it can move is today's budget, to approved addresses only, and that limit lives in the contract, not on a server.

**The owner sets the allowance. The agent spends inside it. The blockchain enforces it.**

| In 60 seconds | |
|---|---|
| See the first agent payment with no owner signature | [0xe29947ac… on QIE explorer](https://mainnet.qie.digital/tx/0xe29947ac7b4a3c237e46aa20eda1dc51c5b8e6aec559957950a2f6458ef25d4e) |
| Create your own capped vault (approve recipients by `.qie` name) | [qie-sentinel-peach.vercel.app/create](https://qie-sentinel-peach.vercel.app/create/) |
| Try the read-only security lab | [qie-sentinel-peach.vercel.app](https://qie-sentinel-peach.vercel.app/#demo) |
| Reproduce every claim locally (no keys, no RPC writes) | `bash scripts/verify-all.sh` |
| Read the attacks we ran on ourselves | [`test/TaskforcePoC.t.sol`](test/TaskforcePoC.t.sol) · fixes in [`test/TaskforceFixes.t.sol`](test/TaskforceFixes.t.sol) |

**Scope:** hackathon prototype, not independently audited. The V37 factory hard-caps every vault at 1 QUSDC per payment and 5 QUSDC per day. The public site holds no keys and never signs or broadcasts.

## V37 bounded autonomy — live on QIE Mainnet (28 Nov 2026)

**The owner sets the allowance. The agent spends inside it. The blockchain enforces it.** Small payments to allowlisted recipients settle with the agent's executor key alone (`executeAuto`); anything above the owner-set auto-pay limit still needs the owner's exact EIP-712 signature (`execute`). A stolen agent key can move at most the daily budget, and only to allowlisted addresses.

| Contract | Address | Notes |
|---|---|---|
| SentinelFactoryV37 | [`0x12eF30687F3640473ff1473dB98532c8Ce3F0BC9`](https://mainnet.qie.digital/address/0x12eF30687F3640473ff1473dB98532c8Ce3F0BC9?tab=contract) | Source-verified. Permissionless; hard preview caps 1 QUSDC/payment, 5 QUSDC/day |
| SentinelVaultV37 (demo) | [`0xB83A73691C00fc45C6dEfafAf963D6C189Ac2fe8`](https://mainnet.qie.digital/address/0xB83A73691C00fc45C6dEfafAf963D6C189Ac2fe8) | Created by the factory; auto-pay limit 0.25 QUSDC |
| PolicyGuard (demo vault) | [`0xf55614bC196F04c7E1CF843015c1381E14DC6E29`](https://mainnet.qie.digital/address/0xf55614bC196F04c7E1CF843015c1381E14DC6E29) | Allowlist + per-payment + daily caps |

| Action | Explorer proof |
|---|---|
| Factory deployed | [0x723cf3de…638ef](https://mainnet.qie.digital/tx/0x723cf3de50749e5543fd3cb179e5bb7c9517e04a3a2d4142c1c3865c739638ef) |
| Vault created through factory | [0xaef98ec7…0e826](https://mainnet.qie.digital/tx/0xaef98ec71858c7e4c41fc8cd1cfa1e6f8337312a6d5607fbeabcc858931e0826) |
| Recipient allowlisted / auto-pay limit set | [setRecipient](https://mainnet.qie.digital/tx/0x0226a5edde0fa6d550edf6f6e4c6ec53c2c3a10124535ad8080313a56fce05d5) · [setAutoLimit](https://mainnet.qie.digital/tx/0x1807d361f372516d1af0e403e900e49b425c62203af0a963a5c0845f8d02d9c6) |
| Vault funded, 0.14 QUSDC | [0x84762ce5…0ad688](https://mainnet.qie.digital/tx/0x84762ce5316621294e2ea4352b2e0d8edfd1dc369237a9782208324d460ad688) |
| **Agent pays 0.10 QUSDC with no owner signature** | [**0xe29947ac…f25d4e**](https://mainnet.qie.digital/tx/0xe29947ac7b4a3c237e46aa20eda1dc51c5b8e6aec559957950a2f6458ef25d4e) |
| **Public create page → agent pays zeus.qie 0.004 QUSDC** (separate test wallet, recipient approved by QIE ID name, no owner signature) | [**0x91c5cf04…6f5ac5**](https://mainnet.qie.digital/tx/0x91c5cf0406735a2c60b28b4ecf7c20c1d929515364dc3575c625fd14866f5ac5) |
| Agent tries 0.30 QUSDC (> 0.25 limit) | Refused: `AutoLimitExceeded(300000, 250000)` (eth_call simulation, not a mined revert) |

**Evidence limitation:** the recipient is our own allowlisted test wallet. This proves bounded autonomous execution on mainnet, not adoption. V37 is unaudited; the factory's hard caps limit what any vault can expose. Reproduce every contract claim locally with `bash scripts/verify-all.sh`.

## Hackathon v1.1 deployment (submitted 21 Nov 2026)

Both contracts have **Contract Source Code Verified** status on the QIE explorer as of **21 November 2026**. Source verification establishes a match to deployed bytecode; it is **not** a security audit.

| Contract | Address | Source |
|---|---|---|
| SentinelVault | `0xb752F05a55059C89a43a289d5d055F303B6DD96E` | [Verified source](https://mainnet.qie.digital/address/0xb752F05a55059C89a43a289d5d055F303B6DD96E?tab=contract) |
| PolicyGuard | `0x532Ee81939386E23b8c58076e643D9FCe489F15C` | [Verified source](https://mainnet.qie.digital/address/0x532Ee81939386E23b8c58076e643D9FCe489F15C?tab=contract) |
| QUSDC | `0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5` | [Token address](https://mainnet.qie.digital/address/0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5) |

**Verified compiler configuration:** Solidity 0.8.24, Paris EVM, optimizer enabled, 200 runs. Vault constructor arguments shown on the explorer: QUSDC token, owner `0x395215ab5Dde403801868fa850b89e305F01725E`, executor `0xD0612b00030AC351EAb6A7800E4b7679e3f7D95A`, maximum transfer 1,000,000 raw units, daily limit 5,000,000 raw units.

### Historical transaction evidence

| Action | Result | Explorer proof |
|---|---|---|
| Vault deployment, block 12,006,079 | Confirmed | [Deployment transaction](https://mainnet.qie.digital/tx/0x8edf56430a508d1595e7cdbee0b0187dbcc4bc9a2c07b2683da4f9aef30a8d94) |
| Owner pauses vault | Confirmed | [Pause](https://mainnet.qie.digital/tx/0x6b039508ea4eb6a9c40b97a65ef1eb211b1c7f143e58a5bb144fecad54dcda1d) |
| Owner unpauses vault | Confirmed | [Unpause](https://mainnet.qie.digital/tx/0xdac70752ed0c6dd36593059109c2feb4c7c1519cbe226842016ce6eefcb26e35) |
| Earlier QUSDC payment | 0.25 QUSDC | [Receipt](https://mainnet.qie.digital/tx/0xf26e8863da1d116399bcf3d5cfb8efad378897446da585c16afb2eeaef3d9442) |
| Owner-signed executor payment, nonce 1 | 0.10 QUSDC | [Receipt](https://mainnet.qie.digital/tx/0x196dce5ce2ad7ad2f327eb5ff9d41c171dd0535bbcdb001742832b1862a5d59a) |
| Proposal queue → signed intent → executor, nonce 2 | 0.10 QUSDC | [Receipt](https://mainnet.qie.digital/tx/0x95f122e6b4679727751dd8e111ed4a5892fd9d85d07aa0554fcb1a52127c1b48) |

**Evidence limitation:** These three payments total **0.45 QUSDC** and went to the **same allowlisted wallet** (`0xce99cF8EdfD199dB02b830445d89E746B8c1C7ff`). They prove the payment mechanism executes on mainnet, **not** independent user adoption, a customer base, or meaningful transactional traction. Emergency recovery is implemented and tested locally, but no recovery transaction is claimed on mainnet. Displayed historical receipt counts are not a live vault balance.

## Interactive security lab

The [public website](https://qie-sentinel-peach.vercel.app/#demo) has **five** browser scenarios. They make **real read-only QIE Mainnet RPC requests** and never request a signature or broadcast a payment:

| Scenario | Evidence type | Expected result |
|---|---|---|
| Allowlisted wallet, 0.05 QUSDC | `PolicyGuard.validate` via `eth_call`; `isNonceUsed`; chain timestamp | Eligible for owner approval; not authorized to execute |
| Unknown recipient | `PolicyGuard.validate` `eth_call` | `RecipientNotAllowed` revert data, when exposed by RPC |
| 1.000001 QUSDC | `PolicyGuard.validate` `eth_call` | `TransferLimitExceeded` |
| Previously consumed nonce 1 | `SentinelVault.isNonceUsed(1)` `eth_call` | `true`; rejected in browser assessment |
| Expired intent | Compare proposed deadline with timestamp from `eth_getBlockByNumber` | Expired; rejected in browser assessment |

**Important distinctions:** RPC `eth_call` reverts are **not reverted mined transactions**. Nonce and expiry results are **read-only assessments using mainnet state**, not signed `execute()` attempts. The vault checks the signature before calling PolicyGuard; an invalid unsigned `execute()` would not prove each individual policy rejection. RPC failures produce **unavailable**, not a fabricated result.

## Agent → human → blockchain

```text
Local payment task → deterministic interpreter → live policy preflight
  ├─ invalid → off-chain rejection and SQLite audit
  └─ eligible → unsigned proposal in SQLite queue
                    ↓
       Human owner approves exact EIP-712 Payment
       (separate encrypted Foundry owner keystore)
                    ↓
       Independent executor submits signed Payment
       (different encrypted executor keystore)
                    ↓
       Verified SentinelVault → PolicyGuard → QUSDC
       (nonce bitmap and event receipts)
```

A read-only public demonstration of policy checks **is not the full agent UI**. The agent and its audit history run locally at `127.0.0.1:8765`; this private service must never be exposed to the public internet. The nonce-2 mainnet transaction above documents a completed local proposal→approval→execution workflow. The optional OpenAI risk adviser only provides explanations with explicit consent and cannot change policy or sign.

Read the [architecture and trust boundaries](docs/ARCHITECTURE.md), [security disclosures](docs/SECURITY.md), or [recorded demonstration](https://youtu.be/fXQMkjxJTO8).

## Repository guide

| Path | Purpose |
|---|---|
| [`src/SentinelVaultV37.sol`](src/SentinelVaultV37.sol) · [`src/SentinelFactoryV37.sol`](src/SentinelFactoryV37.sol) | **Current**: bounded-autonomy vault + permissionless capped factory (live on mainnet) |
| [`src/SentinelVaultV35.sol`](src/SentinelVaultV35.sol) | Owner/executor/signer epoch hardening that V37 inherits |
| [`src/SentinelVault.sol`](src/SentinelVault.sol) · [`src/PolicyGuard.sol`](src/PolicyGuard.sol) | Hackathon v1.1 contracts (live, source-verified); PolicyGuard is reused by V37 |
| [`src/PolicyGuardRolling.sol`](src/PolicyGuardRolling.sol) | Burst-bounded rolling budget (next release) |
| [`test/`](test/) | Foundry unit, fuzz, invariant, adversarial and red-team PoC tests |
| [`script/DeployV37.s.sol`](script/DeployV37.s.sol) | Chain-1990-only factory + demo-vault deployment |
| [`sentinel-agent/`](sentinel-agent/) | Local agent: proposals, offline-verified EIP-712 owner signing, executor, audit ledger |
| [`site/`](site/) | Public Vercel site and read-only mainnet lab |
| [`v2/`](v2/) | Offline EIP-712 signature labs (browser, no network) |
| [`src/legacy/`](src/legacy/) · [`test/legacy/`](test/legacy/) | Superseded design iterations V29–V36, still compiled and tested |
| [`archive/legacy-fastapi/`](archive/legacy-fastapi/) | Retired proposal-only FastAPI sandbox; never host it |

## Build and test locally

- Solidity **0.8.24**, OpenZeppelin **5.0.2**, Forge Std **1.9.7**, `evm_version="paris"`.
- Foundry unit, fuzz, invariant and adversarial tests; Python unit tests; GitHub Actions workflows for both. [CI status](https://github.com/Makabeez/qie-sentinel/actions).
- No external independent security audit. QIE components used: **QUSDC** (all payments), **QIE ID** (approve recipients by `.qie` name via the official keyless lookup API on the create page), and any EIP-1193 wallet such as **QIE Wallet** on chain 1990. QIEDEX and oracles are not integrated.

```bash
bash scripts/verify-all.sh        # everything below in one command
bash scripts/install-deps.sh
forge build
FOUNDRY_PROFILE=ci forge test -vv
python3 -m unittest discover -s sentinel-agent -p 'test_*.py' -v
python3 scripts/check-public-site.py
node --check site/app.js
```

Run the private dashboard locally only with `python3 sentinel-agent/server.py` or the existing PM2 service; **do not** start an old starter ZIP. No keys are needed for read-only tests.

### Evidence export

```bash
python3 sentinel-agent/demo.py run  # records unsigned / rejected preflight scenarios; does not spend
python3 sentinel-agent/evidence.py --output sentinel-evidence.json
python3 sentinel-agent/showcase.py --input sentinel-evidence.json --output sentinel-showcase.html
```

The exported local JSON contains transaction/proposal data and may be sensitive; keep it out of Git and Vercel. The public website contains curated evidence only.

## Public hosting

Vercel project: **`site/` as Root Directory**, framework preset `Other`, no backend, no environment variables. `site/app.js` performs limited public read-only RPC calls. Do not deploy `sentinel-agent/server.py`, SQLite, encrypted keystores, or local environment files.

**The agent proposes. The owner authorizes. The blockchain enforces.**
