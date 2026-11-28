# Sample report: Spardose.sol

`Spardose.sol` is a contract we wrote ourselves with four deliberately planted bugs. It is not deployed anywhere and must not be used. German identifiers: *Spardose* = piggy bank, *besitzer* = owner, *guthaben* = balance, *betrag* = amount, *ziel* = target.

The review of the raw hits below was done by an AI system, not by a human auditor. This is not an audit.

## Raw output

```
$ node check.js examples/Spardose.sol
solc 0.8.28+commit.7893614a.Emscripten.clang · 8 raw hits
[high] reentrancy Spardose.sol:24 – auszahlen: external call (line 24) before writing "guthaben" (line 26). The recipient can call the function again.
[high] tx-origin Spardose.sol:31 – notfallAuszahlung: authorisation via tx.origin. A third-party contract called by the owner passes the check.
[high] missing-access-control Spardose.sol:37 – setzeBesitzer: sets the permission variable "besitzer" without checking the caller. Anyone can change it.
[medium] unchecked-return Spardose.sol:43 – auszahlenAn: return value of send is not checked; a failure goes unnoticed.
[info] floating-pragma Spardose.sol:4 – Compiler version not pinned (^0.8.20).
[info] timestamp Spardose.sol:13 – constructor: uses block.timestamp. Block producers can shift it by seconds.
[info] compiler-warning Spardose.sol:43 – Failure condition of 'send' ignored. Consider using 'transfer' instead.
[info] timestamp Spardose.sol:48 – freigeben: uses block.timestamp. Block producers can shift it by seconds.
```

## Review

8 raw hits: 4 real bugs, 3 notes without action needed, 1 duplicate (the compiler warning about `send` is the same issue as bug 4).

| No. | Finding | Severity | Location |
|---|---|---|---|
| 1 | Reentrancy: payout before the balance is reset | high | `auszahlen()` (withdraw), lines 24–26 |
| 2 | Authorisation via `tx.origin` | high | `notfallAuszahlung()` (emergency withdrawal), line 31 |
| 3 | Anyone can set the owner | high | `setzeBesitzer()` (set owner), line 37 |
| 4 | Return value of `send` ignored | medium | `auszahlenAn()` (pay out to), line 43 |
| N1 | Floating pragma | note | line 4 |
| N2, N3 | `block.timestamp` as a 30-day lock | note | lines 13, 48 |

**1. Reentrancy.** The amount leaves the contract before `guthaben[msg.sender]` is set to 0. A recipient contract can call `auszahlen()` again from its receive function and is paid again until the contract is empty. Fix: set the balance to 0 first, then transfer (checks-effects-interactions); optionally add a reentrancy guard.

**2. `tx.origin`.** `tx.origin` is the account that started the transaction. If the owner calls any malicious contract, that contract can call `notfallAuszahlung()` and passes the check. Fix: compare `msg.sender`.

**3. Missing access control.** `setzeBesitzer()` has no check. Anyone can become owner and then use every owner-only function. Together with bugs 2 and 4 this drains the contract. Fix: `require(msg.sender == besitzer)` or a proven Ownable building block, plus an event.

**4. Unchecked `send`.** On failure `send` returns `false`; the function still succeeds and the caller believes the payment went through. Fix: check the result, use `call` with `require`, or let recipients withdraw (pull pattern).

**Notes.** `^0.8.20` allows any later 0.8 compiler; pin the version you tested with. Block producers can shift `block.timestamp` by seconds, which does not matter for a 30-day lock.

## Cross-check

`SpardoseKorrigiert.sol` (order in the withdraw function swapped, `tx.origin` function removed, owner change checked, pragma pinned) gives 0 hits of high or medium severity. That only means these patterns no longer occur, not that the contract is secure.
