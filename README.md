# Slotline

**Luck has no slots.**

**Live:** [number-challenge-seven.vercel.app](https://number-challenge-seven.vercel.app)
**Source:** [github.com/raizo07/slotline](https://github.com/raizo07/slotline)

![CI](https://github.com/raizo07/slotline/actions/workflows/ci.yml/badge.svg)

Slotline is a skill-based number-placement game built from the ground up for **Celo**. Eighteen unique numbers from 1–999 are drawn one at a time. Place every number into one of eighteen slots while keeping the board in ascending order. Read the traps, bank power-ups at gem milestones, and keep your corridors open.

Practice is completely off-chain and free. Paid runs settle on Celo, where the contract validates every move and auto-transfers $OG rewards when the board closes.

The default homepage is **V2**, a play-first page with one clear action and a three-step primer. The full original experience is kept as **V1**. Append `?v=1` to the URL, use the V1 switch, or set `VITE_HOME_VERSION=1` to make V1 the deployment default. Browsers remember the last version chosen.

![Slotline V2 homepage](docs/lobby.png)

## What is in this build

| Surface | Status |
| --- | --- |
| Playable practice mode | Fully implemented in the browser, resumable, local run history |
| Paid arena | Implemented against the Solidity contract on Celo / Celo Sepolia / local Anvil |
| 18-slot game engine | Placement validation, equal neighbours, 5 traps, chain reactions, 3 power-ups |
| Power-up system | 7 power-ups, two-card gem draws at 6 / 12 / 16, one use each |
| Reward settlement | On-chain, automatic, escrow-reserved $OG payouts |
| Wallet | EIP-1193 injected wallets (MetaMask, Rabby, Valora dapp browser, etc.) |
| Themes | Dark + light palettes, system preference default, persisted three-way switch |
| Sound | Synthesised cues for placement, traps, gems, power-ups, deadlocks and settlement, plus mute + volume controls |
| Learn mode | Five-step visual How to Play walkthrough with animated directional arrows and the full rulebook behind it |
| Player stats | Player report modal with win rate, averages, failure histogram, last blocking number, and local/on-chain split |
| Streaks | Daily play streak and consecutive full-clear streak, current + best, with local-calendar reset rules |
| Leaderboard | Contract-computed top 10 paid runs, connected-wallet rank, plus local practice bests |
| Contracts | Solidity 0.8.24, Foundry tests, one-transaction buy + start |
| UI | Responsive 1440px desktop game table through 390px mobile, accessible controls and focus states |
| V2 homepage | Play-first default: one primary CTA, 3-step primer, focused game view without reward/run-log clutter |
| V1 classic | Full homepage, paid arena, pricing, leaderboard, mechanics and fairness detail |

### Screens

| V2 focused game | Gem draw |
| --- | --- |
| ![V2 focused game](docs/game.png) | ![Power-up draw](docs/power-draw.png) |

| Mobile V2 lobby | Mobile V2 game |
| --- | --- |
| ![Mobile V2 lobby](docs/mobile-lobby.png) | ![Mobile V2 game](docs/mobile-game.png) |

| V1 classic homepage | V1 game table |
| --- | --- |
| ![V1 classic homepage](docs/v1-lobby.png) | ![V1 game table](docs/v1-game.png) |

## Repository layout

```text
slotline/
├── contracts/                  # Foundry project
│   ├── src/Slotline.sol # game engine + OG ERC-20
│   ├── test/                   # 19 Foundry tests
│   └── script/Deploy.s.sol     # Celo deployment + reward seed
├── web/                        # React 19 + Vite client
│   ├── src/game/               # deterministic practice engine + tests
│   ├── src/home/               # V1/V2 homepage version resolver + tests
│   ├── src/chain/              # viem wallet, reads, writes, polling
│   ├── src/components/         # V1/V2 lobbies, board, rails, modals
│   └── src/styles.css          # design system
├── docs/                       # screenshots
└── README.md
```

## Quick start

### Practice only (no wallet)

```bash
cd web
npm install
npm run dev
```

Open the url Vite prints. Practice runs are local, deterministic by seed, and saved to `localStorage`.

- V2 (default): `/`
- V1 classic: `/?v=1`

### Tests

```bash
# Contract tests (Foundry + solc 0.8.24)
cd contracts && forge test

# Browser engine tests (Vitest)
cd web && npm test

# Browser E2E (Playwright)
cd web && npx playwright install chromium && npm run test:e2e
```

Current suites: **19/19 Foundry**, **48/48 Vitest**, and **6/6 Playwright browser tests**. CI runs all three on every push and pull request.

## Game model

- **18 unique numbers**, 1–999, drawn one at a time.
- The player always sees **current** and **next**.
- A placement is legal only when the nearest filled slot on the left is ≤ the number and the nearest filled slot on the right is ≥ the number. Equal neighbours are allowed.
- **No rearrangement.** Once placed, a number can only be changed by an explicitly triggered trap.
- The run ends when the current number has **no legal slot**, **no usable power-up**, and **no pending gem draw**.
- The run wins when all 18 slots are filled. Partial rewards are paid for fewer filled slots.

### Gems and power-ups

Gems open at **6, 12 and 16** filled slots. Each one draws two distinct power-ups; the player banks one. Three banked slots is the cap, giving at most **3 power-ups per run**. A power-up can be used once and does not itself place a number.

| Power | Effect |
| --- | --- |
| Reroll | Discard the current number, draw a different one |
| Double Up | Double the current number, capped at 999 |
| Halve | Halve the current number, rounded down, minimum 1 |
| Boost High | Draw a number higher than the current one |
| Boost Low | Draw a number lower than the current one |
| Mirror | `1000 − current` |
| Swap | Swap current with the upcoming number |

### Traps

Five traps are selected at game start and **shown from turn one**. Each has exactly one activation. Effects preserve ascending order and can chain when a number is moved onto another armed trap.

| Trap | Effect |
| --- | --- |
| Bomb | Rerolls the closest filled numbers on both sides; the placed number stays |
| Lucky | Rerolls its own tile after a number lands |
| Magnet | Pulls the nearest filled numbers one step toward the tile |
| UFO | Moves the spent trap to a random empty slot |
| Windy | Pushes the nearest filled numbers one step away |

## Economy

Entries are paid in **CELO**; rewards are paid in **$OG** (a fixed-supply ERC-20 deployed with the game).

| Bundle | Runs | Price | Per run | Reward multiplier |
| --- | ---: | ---: | ---: | ---: |
| SOLO | 1 | 0.50 CELO | 0.50 | 1.00× |
| TRIO | 3 | 1.35 CELO | 0.45 | 1.10× |
| FIVE | 5 | 2.00 CELO | 0.40 | 1.25× |
| TEN | 10 | 3.50 CELO | 0.35 | 1.50× |

Rewards are paid automatically from a pre-funded pool in the settlement transaction. Before a game starts, the contract reserves the **maximum possible reward** for that run, so a finish cannot fail for lack of funds.

Base rewards (before multiplier):

| Filled | 1 | 6 | 9 | 12 | 15 | 16 | 17 | 18 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| $OG | 0.05 | 0.6 | 1.6 | 4 | 12 | 18 | 28 | 50 |

A full 18/18 board on the TEN bundle pays **75 OG**.

## Contract architecture

`Slotline.sol` is intentionally self-contained (apart from the OG token):

- One active game per address; one transaction to buy and start.
- Full board state on-chain: slots, trap types, trap-used mask, current/next, powers, milestone claims, multiplier.
- `place` is validated against nearest filled neighbours.
- Trap effects are resolved recursively with a depth cap.
- `_finish` pays the player, updates stats, releases the reserve, and emits `GameFinished` atomically.
- A permissionless `settleIfBlocked` escape hatch lets anyone close a genuinely dead board.
- The top-10 leaderboard lives on-chain and ranks by full clears, best board, total OG earned, then fewer games.
- Owner can pause new entries and withdraw CELO fees. Owner **cannot** alter a live board, reroll a draw, or change a payout.

### Randomness — important engineering note

The brief asks for a VRF that is both *verifiable* and *resolved in the same transaction*. A normal external VRF (Chainlink, Pyth Entropy, Supra) is a request/fulfilment flow and cannot be atomic. This build chooses atomicity and uses an **on-chain block-entropy vRNG**:

```solidity
keccak256(prevrandao, timestamp, block.number, msg.sender, address(this), gameSeed, nonce, placed)
```

All draws, gem offers, trap rerolls, and game seeds are generated and consumed atomically. The unseen deck is never exposed, and no admin can influence a live board.

**Threat model:** block-level entropy is predictable by simulation and can be biased by a validator. That is acceptable for a testnet/demo and casual practice, but it is **not** sufficient for high-stakes paid play. For production, replace the isolated `_rand` source with an audited VRF (Pyth Entropy/Supra) and accept the callback delay, or add a commit-reveal phase. Do not claim validator-proof fairness until that is done. This is documented deliberately rather than hidden behind a “VRF” label.

## Deploying to Celo

No production address is committed. A fresh clone intentionally starts in unconfigured mode, where the practice game works and the arena explains what to deploy.

### 1. Fund a deployer

You need CELO for gas on the target network. Celo Sepolia faucet: <https://faucet.celo.org/celo-sepolia>.

### 2. Deploy + seed rewards

```bash
cd contracts
export PRIVATE_KEY=0x...
export REWARD_SEED=500000000000000000000000   # 500,000 OG, optional

forge script script/Deploy.s.sol \
  --rpc-url celo_sepolia \
  --broadcast
```

`Deploy.s.sol` deploys:

1. `OGToken` — fixed 100,000,000 OG supply minted to the deployer.
2. `Slotline` — game engine.
3. Approves and transfers `REWARD_SEED` OG into the reward pool.

Use `--rpc-url celo` for mainnet. RPC endpoints are configured in `contracts/foundry.toml`:

- Celo mainnet: `https://forno.celo.org` (chain ID 42220)
- Celo Sepolia: `https://forno.celo-sepolia.celo-testnet.org` (chain ID 11142220)

### 3. Point the client at the deployment

```bash
cd web
cp .env.example .env.local
```

```env
VITE_CHAIN=celo-sepolia
VITE_GAME_ADDRESS=0x...
VITE_OG_ADDRESS=0x...
```

Restart `npm run dev`. The wallet menu, checkout, board, and result screens switch to on-chain mode.

### Local anvil (recommended for development)

```bash
anvil --chain-id 31337

cd contracts
PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 \
REWARD_SEED=500000000000000000000000 \
forge script script/Deploy.s.sol --rpc-url http://127.0.0.1:8545 --broadcast

cd ../web
VITE_CHAIN=localhost \
VITE_RPC_URL=http://127.0.0.1:8545 \
VITE_GAME_ADDRESS=0x... \
VITE_OG_ADDRESS=0x... \
npm run dev
```

Use an injected wallet still. Anvil accounts can be imported into MetaMask/Rabby; never use development keys on a public network.

## Security / production checklist

- [ ] Get the contract audited before real-value entry fees.
- [ ] Replace block entropy with an audited VRF or commit-reveal and update the UI copy.
- [ ] Add a keeper/monitor for the reward reserve and low-balance alerts.
- [ ] Add contract verification on Celoscan/Blockscout.
- [ ] Add formal invariants for ascending order and reserve accounting.
- [ ] Load-test the RPC polling path and add a subgraph/indexer for run history.
- [ ] Add WalletConnect/Reown if mobile wallets outside a dapp browser are required.
- [ ] Legal review for paid skill gaming in target jurisdictions.

The contracts are unaudited. Treat this repository as a production-grade reference implementation, not an audited gambling product.

## Design notes

- **One-screen game table**: current draw, board, gem milestones, trap field, and run log visible together on desktop.
- **Mobile reordered flow**: current draw → board → powers → intel, so the legal slots are visible without horizontal scrolling.
- **Shared visual language**: Celo yellow, warm cream, near-black olive, Instrument Serif, Inter Tight, Departure Mono.
- **Every interaction has a state**: legal slot, locked slot, armed trap, spent trap, used power, pending gem, blocked board, settlement.
- **Practice is the tutorial**: no wallet gate, no token risk, but the exact same rules and randomness engine.

## License

MIT for the code. Bundled fonts (Inter Tight, Instrument Serif, Departure Mono) are SIL Open Font License; the license files ship in `web/public/licenses/`.
