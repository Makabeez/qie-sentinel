#!/usr/bin/env python3
"""QIE Sentinel public demo agent: one tiny autonomous payment per tester vault.

Scans every vault created by SentinelFactoryV37. For each vault that
  * names the public demo agent as executor,
  * has an auto-pay limit > 0, a balance > 0, is not paused, and
  * has at least one currently approved recipient,
it pays min(0.01 QUSDC, auto limit, balance, remaining daily budget) to the first approved
recipient with executeAuto(), at most ONCE per vault (ledger file). The contract enforces every
limit; this script only chooses not to do more than a single demo payment.

Dry run by default. Broadcast with --send (cast will prompt for the executor keystore password).
Requires Foundry `cast`. No private key is ever read by this script.
"""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

RPC = os.environ.get('QIE_RPC', 'https://rpc1mainnet.qie.digital')
FACTORY = os.environ.get('SENTINEL_FACTORY_V37', '0x12eF30687F3640473ff1473dB98532c8Ce3F0BC9')
AGENT = os.environ.get('SENTINEL_EXECUTOR', '0xD0612b00030AC351EAb6A7800E4b7679e3f7D95A').lower()
ACCOUNT = os.environ.get('SENTINEL_EXECUTOR_ACCOUNT', 'sentinel-executor')
# Local-fork testing only: send from an unlocked Anvil account instead of the keystore.
UNLOCKED = os.environ.get('SENTINEL_TEST_UNLOCKED') == '1'
FROM_BLOCK = int(os.environ.get('SENTINEL_FROM_BLOCK', '12221970'))
CAST = os.environ.get('SENTINEL_CAST', 'cast')
DEMO_AMOUNT = 10_000  # 0.01 QUSDC
LEDGER = Path(os.environ.get('SENTINEL_PAYOUT_LEDGER', Path.home() / '.sentinel-demo-payouts.json'))
# Vaults owned by these addresses are skipped (our own demo vault is not a tester).
SKIP_OWNERS = {a.strip().lower() for a in os.environ.get('SENTINEL_SKIP_OWNERS', '0x395215ab5Dde403801868fa850b89e305F01725E').split(',') if a.strip()}
TOPIC_RECIPIENT = '0x8e2765fc2f448ee3603fd3036cb54a9e4821b89abf8ca6706d14650c7d2a97c2'


def cast(*args):
    out = subprocess.run([CAST, *map(str, args)], capture_output=True, text=True, timeout=90)
    if out.returncode:
        raise RuntimeError(out.stderr.strip() or out.stdout.strip())
    return out.stdout.strip()


def call(to, sig, *args):
    return cast('call', to, sig, *args, '--rpc-url', RPC).split(' ')[0]


def as_int(v):
    return int(v.split(' ')[0], 0)


LOG_CHUNK = int(os.environ.get('SENTINEL_LOG_CHUNK', '1000'))  # QIE RPC: max 1000 blocks per eth_getLogs


def get_logs(address, topic0, from_block, to_block):
    """eth_getLogs paged in LOG_CHUNK-block windows (QIE RPC rejects wider ranges), fetched in parallel."""
    from concurrent.futures import ThreadPoolExecutor
    windows = [(a, min(a + LOG_CHUNK - 1, to_block)) for a in range(from_block, to_block + 1, LOG_CHUNK)]

    def fetch(win):
        params = json.dumps([{'address': address, 'topics': [topic0], 'fromBlock': hex(win[0]), 'toBlock': hex(win[1])}])
        return json.loads(cast('rpc', 'eth_getLogs', params, '--raw', '--rpc-url', RPC) or '[]')

    with ThreadPoolExecutor(max_workers=8) as pool:
        chunks = list(pool.map(fetch, windows))
    logs = [log for chunk in chunks for log in chunk]
    return sorted(logs, key=lambda l: (int(l['blockNumber'], 16), int(l['logIndex'], 16)))


def approved_recipients(guard):
    latest = int(cast('block-number', '--rpc-url', RPC))
    seen = []
    for log in get_logs(guard, TOPIC_RECIPIENT, FROM_BLOCK, latest):
        r = '0x' + log['topics'][1][-40:]
        if r not in seen:
            seen.append(r)
    # Event history only nominates candidates; current on-chain state decides.
    return [r for r in seen if call(guard, 'allowedRecipients(address)(bool)', r) == 'true']


def first_free_nonce(vault, start=1, limit=64):
    for n in range(start, start + limit):
        if call(vault, 'isNonceUsed(uint256)(bool)', n) == 'false':
            return n
    raise RuntimeError('no free nonce in range')


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--send', action='store_true', help='broadcast (default: dry run)')
    ap.add_argument('--include-paid', action='store_true', help='ignore the once-per-vault ledger')
    args = ap.parse_args()
    ledger = json.loads(LEDGER.read_text()) if LEDGER.exists() else {}
    total = as_int(call(FACTORY, 'totalVaults()(uint256)'))
    print(f'factory {FACTORY}: {total} vault(s); agent {AGENT}; mode {"SEND" if args.send else "DRY RUN"}')
    for i in range(total):
        vault = call(FACTORY, 'vaultAt(uint256)(address)', i).lower()
        tag = f'[{i}] {vault}'
        try:
            if call(vault, 'executor()(address)').lower() != AGENT:
                print(f'{tag} skip: different agent'); continue
            if call(vault, 'owner()(address)').lower() in SKIP_OWNERS:
                print(f'{tag} skip: our own vault'); continue
            if vault in ledger and not args.include_paid:
                print(f'{tag} skip: already paid ({ledger[vault]})'); continue
            if call(vault, 'paused()(bool)') == 'true':
                print(f'{tag} skip: paused'); continue
            auto = as_int(call(vault, 'autoLimitPerTx()(uint256)'))
            bal = as_int(call(vault, 'balance()(uint256)'))
            guard = call(vault, 'guard()(address)')
            remaining = as_int(call(guard, 'remainingToday()(uint256)'))
            amount = min(DEMO_AMOUNT, auto, bal, remaining)
            if amount == 0:
                print(f'{tag} skip: auto={auto} balance={bal} remaining={remaining}'); continue
            recipients = approved_recipients(guard)
            if not recipients:
                print(f'{tag} skip: no approved recipient'); continue
            recipient, nonce = recipients[0], first_free_nonce(vault)
            # Simulate as the agent first; the contract is the source of truth.
            cast('call', vault, 'executeAuto(address,uint256,uint256)', recipient, amount, nonce, '--from', AGENT, '--rpc-url', RPC)
            print(f'{tag} PAY {amount / 1e6:.6f} QUSDC -> {recipient} (nonce {nonce})')
            if args.send:
                out = json.loads(cast('send', vault, 'executeAuto(address,uint256,uint256)', recipient, amount, nonce,
                                      *(('--unlocked', '--from', AGENT) if UNLOCKED else ('--account', ACCOUNT)),
                                      '--rpc-url', RPC, '--json'))
                if out.get('status') != '0x1':
                    raise RuntimeError(f'reverted: {out.get("transactionHash")}')
                ledger[vault] = out['transactionHash']
                LEDGER.write_text(json.dumps(ledger, indent=2))
                print(f'{tag} OK https://mainnet.qie.digital/tx/{out["transactionHash"]}')
        except Exception as exc:  # one bad vault must not stop the sweep
            print(f'{tag} error: {str(exc)[:200]}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
