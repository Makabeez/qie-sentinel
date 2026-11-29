#!/usr/bin/env python3
"""Regression for publicly accessible read-only RPC lab."""
from pathlib import Path
import json,re
root=Path(__file__).resolve().parents[1]
site=root/'site'
for filename in ('index.html','style.css','app.js','vercel.json'):
    assert (site/filename).is_file(), filename
html=(site/'index.html').read_text(); js=(site/'app.js').read_text(); config=json.loads((site/'vercel.json').read_text())
assert 'https://github.com/Makabeez/qie-sentinel' in html
assert 'pause and unpause were exercised' in html
assert 'pause and recovery controls were exercised' not in html
assert 'SIMULATION · NO WALLET' not in html
assert 'LIVE READ-ONLY · NO WALLET' in html
assert '4 <small>test cases</small>' in html
assert "eth_call" in js and "eth_chainId" in js and "eth_getBlockByNumber" in js
assert 'fetch(' in js and 'No policy verdict inferred from failed RPC' in js
assert 'mainnet.qie.digital/tx/' in html
assert config['framework'] is None
csp=next(h['value'] for rule in config['headers'] for h in rule['headers'] if h['key']=='Content-Security-Policy')
assert 'connect-src https://rpc1mainnet.qie.digital https://mainnet.qie.digital' in csp
assert "script-src 'self'" in csp
for body in (html,js):
    assert not re.search(r'OPENAI_API_KEY|PRIVATE_KEY|SENTINEL_OWNER_KEY|api/agent|api/proposals|eth_sendTransaction|eth_sendRawTransaction|personal_sign|eth_signTypedData',body,re.I)

# v1.1: evidence must not regress to stale claims or omit historical receipts.
assert "source-verified" in html.lower()
assert "verification is pending" not in html.lower()
assert '0xf26e8863da1d116399bcf3d5cfb8efad378897446da585c16afb2eeaef3d9442' in html
assert '0x196dce5ce2ad7ad2f327eb5ff9d41c171dd0535bbcdb001742832b1862a5d59a' in html
assert '0x95f122e6b4679727751dd8e111ed4a5892fd9d85d07aa0554fcb1a52127c1b48' in html
assert html.count('class="verified-link"') >= 2
assert 'independent customer adoption' in html
# v3.7: first V37 autonomous (no owner signature) receipt must stay on the evidence wall.
assert '0xe29947ac7b4a3c237e46aa20eda1dc51c5b8e6aec559957950a2f6458ef25d4e' in html
assert 'AutoLimitExceeded' in html
assert '0x91c5cf0406735a2c60b28b4ecf7c20c1d929515364dc3575c625fd14866f5ac5' in html  # 2nd autonomous payment via the public create page
assert 'HISTORICAL AGENT WORKFLOW' in html
assert 'Read-only' in html

# v3.8: public create-vault page — wallet-signed writes only, restricted targets, no key or signing material.
create=site/'create'
for filename in ('index.html','create.js','create.css'):
    assert (create/filename).is_file(), f'create/{filename}'
chtml=(create/'index.html').read_text(); cjs=(create/'create.js').read_text()
assert 'href="create/"' in html, 'index must link to the create page'
assert '0x12eF30687F3640473ff1473dB98532c8Ce3F0BC9' in cjs and 'function allowedTarget' in cjs
assert 'if (!allowedTarget(to))' in cjs, 'send() must enforce the target allowlist'
assert 'eth_sendTransaction' in cjs and "value: '0x0'" in cjs
assert re.search(r'<script[^>]*\bsrc="create\.js"', chtml) and not re.search(r'<script(?![^>]*\bsrc=)[^>]*>', chtml), 'no inline scripts'
assert 'Unaudited preview' in chtml
assert 'No token approvals' in chtml and '0x095ea7b3' not in cjs and 'approve(' not in cjs, 'create page must never request ERC-20 approvals'
assert 'https://evm-rpc.qie.digital' in csp, 'official QIE RPC fallback must be allowed by CSP'
assert 'https://sdk-live.qie.digital' in csp and 'sdk-live.qie.digital/api/v1/domains/public/lookup/' in cjs, 'QIE ID name lookup must be wired and allowed'
for body in (chtml, cjs):
    assert not re.search(r'OPENAI_API_KEY|PRIVATE_KEY|privateKey|mnemonic|api/agent|api/proposals|eth_sendRawTransaction|personal_sign|eth_sign\b|eth_signTypedData|innerHTML', body, re.I)

print('Public site checks passed: live RPC only, verified contracts, 5 receipts (3 signed + 2 autonomous), no signing or admin endpoints; create page wallet-only with restricted targets.')
