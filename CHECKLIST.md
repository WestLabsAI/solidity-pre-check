# Checklist before deploying a Solidity contract

A short list of things to check by hand. The script covers only some of them (marked *script*).

## Compiler and build
- [ ] Exact compiler version pinned (`pragma solidity 0.8.x;`), the same one you tested with (*script*)
- [ ] No compiler warnings left, or each one understood (*script*)
- [ ] Optimizer settings identical in tests and deployment

## Access control
- [ ] Every state-changing `public`/`external` function: who may call it? Is that checked? (*script, partly*)
- [ ] `msg.sender`, never `tx.origin`, for authorisation (*script*)
- [ ] Owner/admin changes emit an event; ownership transfer in two steps
- [ ] No unprotected initializer in upgradeable contracts

## Value transfers
- [ ] Checks-effects-interactions: state is updated before any external call (*script, partly*)
- [ ] Reentrancy guard where several functions share state
- [ ] Return values of `call`/`send` checked (*script*)
- [ ] Pull instead of push for payouts to many recipients
- [ ] No loop over an unbounded list that sends funds

## External code
- [ ] No `delegatecall` to addresses a user can influence (*script flags every delegatecall*)
- [ ] Tokens: return values of `transfer`/`transferFrom` handled (use a safe wrapper)
- [ ] Oracles: stale or manipulated prices considered; no spot price from a single pool
- [ ] No `selfdestruct` in new code (deprecated, behaviour changed with Cancun) (*script*)

## Time and randomness
- [ ] `block.timestamp` only where seconds of drift do not matter (*script flags every use*)
- [ ] No randomness from block data

## Tests and process
- [ ] Tests for every revert path, not only the happy path
- [ ] Fuzz or invariant tests for arithmetic and balances
- [ ] Run a mature analyzer (Slither, Aderyn) and review every hit
- [ ] Deployment script reviewed: constructor arguments, owner address, network
- [ ] For contracts that hold real money: an audit

The same list with a one-line reason per point: https://kryptovorsorgemappe.de/vorabcheck/en/checklist.html
