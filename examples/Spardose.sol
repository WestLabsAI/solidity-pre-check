// SPDX-License-Identifier: MIT
// Example contract with deliberately planted bugs (German identifiers: Spardose = piggy bank).
// For the sample report only. Do not use, do not deploy.
pragma solidity ^0.8.20;

contract Spardose {
    address public besitzer;
    mapping(address => uint256) public guthaben;
    uint256 public sperreBis;

    constructor() {
        besitzer = msg.sender;
        sperreBis = block.timestamp + 30 days;
    }

    function einzahlen() external payable {
        guthaben[msg.sender] += msg.value;
    }

    // Bug 1: payout before the balance (guthaben) is reset (reentrancy)
    function auszahlen() external {
        uint256 betrag = guthaben[msg.sender];
        require(betrag > 0, "kein Guthaben");
        (bool ok, ) = msg.sender.call{value: betrag}("");
        require(ok, "Ueberweisung fehlgeschlagen");
        guthaben[msg.sender] = 0;
    }

    // Bug 2: authorisation via tx.origin instead of msg.sender
    function notfallAuszahlung(address payable ziel) external {
        require(tx.origin == besitzer, "nur Besitzer");
        ziel.transfer(address(this).balance);
    }

    // Bug 3: anyone can set the owner (besitzer) – missing access control
    function setzeBesitzer(address neu) external {
        besitzer = neu;
    }

    // Bug 4: return value of send is not checked
    function auszahlenAn(address payable ziel, uint256 betrag) external {
        require(msg.sender == besitzer, "nur Besitzer");
        ziel.send(betrag);
    }

    // Note: timestamp used as a lock (usually harmless for 30 days)
    function freigeben() external view returns (bool) {
        return block.timestamp >= sperreBis;
    }
}
