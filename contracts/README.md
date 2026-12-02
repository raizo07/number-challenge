# Contracts

Solidity 0.8.24 Foundry project for Number Challenge.

```bash
forge test
forge script script/Deploy.s.sol --rpc-url celo_sepolia --broadcast
```

`NumberChallenge.sol` contains both the fixed-supply `OGToken` and the game engine. The deployment script seeds the reward pool and logs both addresses. See the root README for the full economy, deployment, and randomness notes.
