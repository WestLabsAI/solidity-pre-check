// Self-test: the check finds all 4 planted bugs in Spardose.sol and none in the corrected version.
'use strict';
const { execFileSync } = require('child_process');
const path = require('path');
const run = f => JSON.parse(execFileSync(process.execPath, [path.join(__dirname, 'check.js'), path.join(__dirname, 'examples', f), '--json'])).hits;
let failed = 0;
const ok = (b, t) => { console.log((b ? 'ok     ' : 'MISSING') + ' ' + t); if (!b) failed++; };
const a = run('Spardose.sol');
for (const [rule, line] of [['reentrancy', 24], ['tx-origin', 31], ['missing-access-control', 37], ['unchecked-return', 43]]) ok(a.some(h => h.rule === rule && h.line === line), `Spardose: ${rule} line ${line}`);
ok(a.filter(h => h.severity !== 'info').length === 4, 'Spardose: exactly 4 hits high/medium');
const k = run('SpardoseKorrigiert.sol');
ok(k.filter(h => h.severity !== 'info').length === 0, 'Corrected: 0 hits high/medium');
ok(!k.some(h => h.rule === 'floating-pragma'), 'Corrected: pragma pinned');
console.log(failed ? `${failed} failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
