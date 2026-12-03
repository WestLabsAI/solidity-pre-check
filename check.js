#!/usr/bin/env node
// solidity-pre-check: compiles Solidity files with solc-js and looks for known patterns in the AST.
// Usage: node check.js <file.sol> [...] [--json]
// Output: raw hits. Every hit still needs a review (real bug, note or false positive). Not an audit.
'use strict';
const fs = require('fs');
const path = require('path');
const solc = require('solc');

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const files = args.filter(a => !a.startsWith('--'));
if (!files.length) { console.error('Usage: node check.js <file.sol> [...] [--json]'); process.exit(2); }

const sources = {};
for (const d of files) sources[path.basename(d)] = { content: fs.readFileSync(d, 'utf8') };

const input = {
  language: 'Solidity',
  sources: sources,
  settings: { outputSelection: { '*': { '': ['ast'] } } },
};
const output = JSON.parse(solc.compile(JSON.stringify(input)));

const hits = [];
const errors = (output.errors || []);
for (const e of errors) {
  hits.push({
    rule: e.severity === 'error' ? 'compiler-error' : 'compiler-warning',
    severity: e.severity === 'error' ? 'high' : 'info',
    file: e.sourceLocation ? e.sourceLocation.file : '-',
    line: e.sourceLocation ? lineOf(sources[e.sourceLocation.file].content, e.sourceLocation.start) : 0,
    text: e.message,
  });
}
if (errors.some(e => e.severity === 'error')) return report();

function lineOf(text, offset) { return text.slice(0, offset).split('\n').length; }
function startOf(node) { return Number(node.src.split(':')[0]); }

function walk(node, f, parent) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(n => walk(n, f, parent)); return; }
  if (node.nodeType) f(node, parent);
  for (const k of Object.keys(node)) {
    const v = node[k];
    if (v && typeof v === 'object') walk(v, f, node.nodeType ? node : parent);
  }
}
function find(node, test) { const r = []; walk(node, n => { if (test(n)) r.push(n); }); return r; }

const isMember = (n, obj, name) => n.nodeType === 'MemberAccess' && n.memberName === name &&
  n.expression && n.expression.nodeType === 'Identifier' && n.expression.name === obj;
const externalCall = n => n.nodeType === 'FunctionCall' && (() => {
  let e = n.expression;
  if (e && e.nodeType === 'FunctionCallOptions') e = e.expression;
  return e && e.nodeType === 'MemberAccess' && ['call', 'send', 'transfer', 'delegatecall'].includes(e.memberName) ? e.memberName : null;
})();
const callKind = n => { let e = n.expression; if (e.nodeType === 'FunctionCallOptions') e = e.expression; return e.memberName; };

for (const [file, q] of Object.entries(output.sources)) {
  const ast = q.ast;
  const text = sources[file].content;
  const add = (rule, severity, node, txt) => hits.push({ rule, severity, file, line: lineOf(text, startOf(node)), text: txt });

  for (const p of find(ast, n => n.nodeType === 'PragmaDirective' && n.literals[0] === 'solidity')) {
    if (p.literals.some(l => l.includes('^') || l.includes('>'))) add('floating-pragma', 'info', p, 'Compiler version not pinned (' + p.literals.slice(1).join('') + ').');
  }

  const contracts = new Map(find(ast, n => n.nodeType === 'ContractDefinition').map(c => [c.id, c]));
  for (const contract of contracts.values()) {
    // Own contract plus base contracts from the same file (inheritance); bases from imports are not resolved
    const family = (contract.linearizedBaseContracts || [contract.id]).map(id => contracts.get(id)).filter(Boolean);
    const state = new Map(family.flatMap(c => find(c, n => n.nodeType === 'VariableDeclaration' && n.stateVariable)).map(v => [v.id, v.name]));
    const refState = n => {
      const ids = find(n, x => x.nodeType === 'Identifier' && state.has(x.referencedDeclaration));
      return ids.length ? ids[0] : null;
    };
        // State variables compared against msg.sender or tx.origin anywhere = permission variables
    const permissioned = new Set();
    for (const b of family.flatMap(c => find(c, n => n.nodeType === 'BinaryOperation' && (n.operator === '==' || n.operator === '!=')))) {
      const sides = [b.leftExpression, b.rightExpression];
      if (sides.some(s => isMember(s, 'msg', 'sender') || isMember(s, 'tx', 'origin'))) {
        for (const s of sides) if (s.nodeType === 'Identifier' && state.has(s.referencedDeclaration)) permissioned.add(s.referencedDeclaration);
      }
    }

    for (const fn of find(contract, n => n.nodeType === 'FunctionDefinition' && n.body)) {
      const name = fn.name || fn.kind;
      for (const t of find(fn.body, n => isMember(n, 'tx', 'origin'))) add('tx-origin', 'high', t, `${name}: authorisation via tx.origin. A third-party contract called by the owner passes the check.`);
      for (const t of find(fn.body, n => isMember(n, 'block', 'timestamp'))) add('timestamp', 'info', t, `${name}: uses block.timestamp. Block producers can shift it by seconds.`);
      for (const t of find(fn.body, n => n.nodeType === 'FunctionCall' && n.expression.nodeType === 'Identifier' && n.expression.name === 'selfdestruct')) add('selfdestruct', 'medium', t, `${name}: selfdestruct.`);

      const calls = find(fn.body, externalCall);
      for (const a of calls) {
        const kind = callKind(a);
        if (kind === 'delegatecall') add('delegatecall', 'high', a, `${name}: delegatecall runs foreign code in this contract's storage.`);
        if (kind === 'call' || kind === 'send' || kind === 'delegatecall') {
          const st = find(fn.body, n => n.nodeType === 'ExpressionStatement' && n.expression === a);
          if (st.length) add('unchecked-return', 'medium', a, `${name}: return value of ${kind} is not checked; a failure goes unnoticed.`);
        }
        if (kind === 'call') {
          const later = find(fn.body, n => n.nodeType === 'Assignment' && startOf(n) > startOf(a) && refState(n.leftHandSide));
          for (const z of later) add('reentrancy', 'high', a, `${name}: external call (line ${lineOf(text, startOf(a))}) before writing "${state.get(refState(z.leftHandSide).referencedDeclaration)}" (line ${lineOf(text, startOf(z))}). The recipient can call the function again.`);
        }
      }

      const isPublic = (fn.visibility === 'public' || fn.visibility === 'external') && fn.kind === 'function' &&
        fn.stateMutability !== 'view' && fn.stateMutability !== 'pure';
      if (isPublic && !(fn.modifiers || []).length) {
        const checksCaller = find(fn.body, n => isMember(n, 'msg', 'sender') || isMember(n, 'tx', 'origin'))
          .some(m => find(fn.body, b => b.nodeType === 'BinaryOperation' && (b.leftExpression === m || b.rightExpression === m)).length);
        if (!checksCaller) {
          for (const z of find(fn.body, n => n.nodeType === 'Assignment')) {
            const r = refState(z.leftHandSide);
            if (r && permissioned.has(r.referencedDeclaration) && z.leftHandSide.nodeType === 'Identifier') add('missing-access-control', 'high', z, `${name}: sets the permission variable "${state.get(r.referencedDeclaration)}" without checking the caller. Anyone can change it.`);
          }
        }
      }
    }
  }
}
report();

function report() {
  const rank = { high: 0, medium: 1, info: 2 };
  hits.sort((a, b) => rank[a.severity] - rank[b.severity] || a.line - b.line);
  if (asJson) { console.log(JSON.stringify({ solc: solc.version(), hits }, null, 2)); return; }
  console.log(`solc ${solc.version()} · ${hits.length} raw hits`);
  for (const b of hits) console.log(`[${b.severity}] ${b.rule} ${b.file}:${b.line} – ${b.text}`);
}
