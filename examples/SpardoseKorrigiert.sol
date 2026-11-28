// SPDX-License-Identifier: MIT
// Corrected version of Spardose.sol (cross-check for the process).
pragma solidity 0.8.28;

contract SpardoseKorrigiert {
    address public besitzer;
    mapping(address => uint256) public guthaben;

    constructor() {
        besitzer = msg.sender;
    }

    function einzahlen() external payable {
        guthaben[msg.sender] += msg.value;
    }

    function auszahlen() external {
        uint256 betrag = guthaben[msg.sender];
        require(betrag > 0, "kein Guthaben");
        guthaben[msg.sender] = 0;
        (bool ok, ) = msg.sender.call{value: betrag}("");
        require(ok, "Ueberweisung fehlgeschlagen");
    }

    function setzeBesitzer(address neu) external {
        require(msg.sender == besitzer, "nur Besitzer");
        besitzer = neu;
    }
}
