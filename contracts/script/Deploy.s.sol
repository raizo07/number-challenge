// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {NumberChallenge, OGToken} from "../src/NumberChallenge.sol";

/// @notice Deploys the fixed-supply OG token and the Number Challenge engine,
///         then seeds the reward pool. Run with:
///         forge script script/Deploy.s.sol --rpc-url celo_sepolia --broadcast
contract Deploy is Script {
    function run() external returns (OGToken og, NumberChallenge game) {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);
        uint256 seed = vm.envOr("REWARD_SEED", uint256(500_000 ether));

        vm.startBroadcast(deployerKey);

        og = new OGToken(deployer);
        game = new NumberChallenge(address(og));

        if (seed > 0) {
            og.approve(address(game), seed);
            game.fundRewards(seed);
        }

        vm.stopBroadcast();

        console.log("OG token:", address(og));
        console.log("NumberChallenge:", address(game));
        console.log("Reward pool seeded:", seed / 1 ether, "OG");
        console.log("Deployer:", deployer);
    }
}
