// SPDX-License-Identifier: MIT
// Example for inheritance: both bugs sit in the child, the state they touch sits in the parent.
// Deliberately vulnerable. Do not deploy.
pragma solidity 0.8.28;

contract Owned {
    address public owner;
    mapping(address => uint256) public balances;

    constructor() {
        owner = msg.sender;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }
}

contract Vault is Owned {
    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    // Bug 1: external call before the parent's balance is reset (reentrancy)
    function withdraw() external {
        uint256 amount = balances[msg.sender];
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok, "transfer failed");
        balances[msg.sender] = 0;
    }

    // Bug 2: changes the parent's owner without the caller check (missing onlyOwner)
    function setOwner(address newOwner) external {
        owner = newOwner;
    }
}
