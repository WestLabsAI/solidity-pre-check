# solidity-pre-check

A small, free pattern check for Solidity contracts. **It is not an audit.**

It compiles your contract with the official Solidity compiler ([solc-js](https://github.com/ethereum/solc-js)) and looks for a handful of well-known bug patterns in the syntax tree. Every hit is a *raw hit*: it still has to be reviewed (real bug, note or false positive).

```
git clone https://github.com/WestLabsAI/solidity-pre-check.git
cd solidity-pre-check
npm install
node check.js examples/Spardose.sol
node check.js MyContract.sol --json
npm test
```

Requires Node.js 18 or newer. The compiler version is pinned to solc 0.8.28 in `package.json`. Single files only; imports are not resolved yet. Inheritance is followed within the same file: state variables and owner checks of a base contract count for the contracts that inherit from it (see `examples/Inherited.sol`). Base contracts pulled in via `import` are not seen.

## What it looks for

| Rule | Severity | Pattern |
|---|---|---|
| `reentrancy` | high | external `call` before a state variable is written in the same function |
| `tx-origin` | high | authorisation via `tx.origin` |
| `missing-access-control` | high | public function writes a variable that is elsewhere compared to `msg.sender`, without checking the caller and without a modifier |
| `delegatecall` | high | `delegatecall` anywhere |
| `unchecked-return` | medium | return value of `call`, `send` or `delegatecall` ignored |
| `selfdestruct` | medium | `selfdestruct` anywhere |
| `timestamp` | info | `block.timestamp` used |
| `floating-pragma` | info | `pragma solidity ^…` or `>=…` |
| `compiler-warning` / `compiler-error` | info / high | everything solc reports |

## What it does not find

- Errors in business logic (a wrong formula, a wrong order of steps that is not a known pattern)
- Economic attacks: price manipulation, flash loans, oracle risks, MEV
- Risks in third-party contracts your code calls, and in upgrade mechanisms
- Problems that only appear through base contracts in other files (imports), or through what a modifier actually checks: any modifier counts as a caller check
- Any pattern not in the table above

Mature tools know far more patterns. Use them: [Slither](https://github.com/crytic/slither), [Aderyn](https://github.com/Cyfrin/aderyn), [Mythril](https://github.com/Consensys/mythril). This script exists because it runs anywhere Node runs, with no Python and no native build.

For code that manages real money, neither this script nor any automated check replaces an audit.

## Example

`examples/Spardose.sol` is a contract we wrote ourselves with four planted bugs (German identifiers: *Spardose* = piggy bank, *besitzer* = owner, *guthaben* = balance). `examples/SpardoseKorrigiert.sol` is the corrected version. `examples/Spardose-report.md` shows the raw output and how each hit was reviewed. `CHECKLIST.md` lists what to check by hand before deploying.

```
$ node check.js examples/Spardose.sol
solc 0.8.28+commit.7893614a.Emscripten.clang · 8 raw hits
[high] reentrancy Spardose.sol:24 – auszahlen: external call (line 24) before writing "guthaben" (line 26). The recipient can call the function again.
[high] tx-origin Spardose.sol:31 – notfallAuszahlung: authorisation via tx.origin. A third-party contract called by the owner passes the check.
[high] missing-access-control Spardose.sol:37 – setzeBesitzer: sets the permission variable "besitzer" without checking the caller. Anyone can change it.
[medium] unchecked-return Spardose.sol:43 – auszahlenAn: return value of send is not checked; a failure goes unnoticed.
...
```

## Reviewed pre-check

If you want each hit reviewed and explained, with a fix, before an audit or a hackathon submission, see the [pre-check for businesses](https://kryptovorsorgemappe.de/vorabcheck/en/) ([sample report](https://kryptovorsorgemappe.de/vorabcheck/en/sample-report.html)). No human auditor is involved.

## Contributing

Issues and pull requests are welcome, especially false positives and missed patterns with a minimal example.

## License

MIT, see `LICENSE`. solc-js is MIT-licensed and installed via npm; it is not part of this repository.
