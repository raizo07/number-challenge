// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/* -------------------------------------------------------------------------- */
/*                                   ERRORS                                   */
/* -------------------------------------------------------------------------- */

error NotOwner();
error Paused();
error Reentrancy();
error InvalidBundle();
error IncorrectPayment();
error NoEntries();
error GameActive();
error NoActiveGame();
error DrawPending();
error NoDrawPending();
error InvalidChoice();
error SlotOccupied();
error InvalidPlacement();
error NoPower();
error PowerAlreadyUsed();
error InvalidPowerIndex();
error PowerUnavailable();
error BoardLocked();
error RewardPoolTooLow();
error TransferFailed();
error ZeroAddress();

/* -------------------------------------------------------------------------- */
/*                                    OG                                      */
/* -------------------------------------------------------------------------- */

/// @title OG — fixed-supply reward token for Number Challenge.
/// @notice Deployed without an owner or mint function. 100M OG is minted once
///         to the treasury supplied at construction, making supply verifiable.
contract OGToken {
    string public constant name = "OG";
    string public constant symbol = "OG";
    uint8 public constant decimals = 18;

    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 amount);
    event Approval(address indexed owner, address indexed spender, uint256 amount);

    constructor(address treasury) {
        if (treasury == address(0)) revert ZeroAddress();
        totalSupply = 100_000_000 ether;
        balanceOf[treasury] = totalSupply;
        emit Transfer(address(0), treasury, totalSupply);
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        _transfer(msg.sender, to, amount);
        return true;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        if (allowed != type(uint256).max) {
            require(allowed >= amount, "OG: allowance");
            allowance[from][msg.sender] = allowed - amount;
        }
        _transfer(from, to, amount);
        return true;
    }

    function _transfer(address from, address to, uint256 amount) internal {
        require(to != address(0), "OG: zero address");
        uint256 bal = balanceOf[from];
        require(bal >= amount, "OG: balance");
        unchecked {
            balanceOf[from] = bal - amount;
            balanceOf[to] += amount;
        }
        emit Transfer(from, to, amount);
    }
}

/* -------------------------------------------------------------------------- */
/*                              NUMBER CHALLENGE                              */
/* -------------------------------------------------------------------------- */

/// @title Number Challenge
/// @notice Skill-based on-chain number placement game on Celo.
/// @dev Every game, trap, and power-up draw is resolved atomically in the
///      transaction that needs it. Randomness is mixed from block entropy,
///      the player, and a per-game nonce. The contract never exposes the
///      unseen deck, and no admin action can alter a live board.
contract NumberChallenge {
    /* ------------------------------- constants ------------------------------ */

    uint8 public constant SLOT_COUNT = 18;
    uint8 public constant MAX_POWERS = 3;
    uint8 public constant TRAP_COUNT = 5;
    uint16 public constant MIN_NUMBER = 1;
    uint16 public constant MAX_NUMBER = 999;
    uint16 public constant MULTIPLIER_DENOMINATOR = 10_000;

    uint8 public constant MILESTONE_ONE = 6;
    uint8 public constant MILESTONE_TWO = 12;
    uint8 public constant MILESTONE_THREE = 16;

    uint8 public constant POWER_REROLL = 1;
    uint8 public constant POWER_DOUBLE_UP = 2;
    uint8 public constant POWER_HALVE = 3;
    uint8 public constant POWER_BOOST_HIGH = 4;
    uint8 public constant POWER_BOOST_LOW = 5;
    uint8 public constant POWER_MIRROR = 6;
    uint8 public constant POWER_SWAP = 7;

    uint8 public constant TRAP_NONE = 0;
    uint8 public constant TRAP_BOMB = 1;
    uint8 public constant TRAP_LUCKY = 2;
    uint8 public constant TRAP_MAGNET = 3;
    uint8 public constant TRAP_UFO = 4;
    uint8 public constant TRAP_WINDY = 5;

    /* -------------------------------- structs ------------------------------- */

    struct Bundle {
        uint256 price;
        uint8 entries;
        uint16 multiplierBps;
        string name;
        string tagline;
    }

    struct Game {
        uint16[18] slots;
        uint8[18] traps;
        uint16[18] deck;
        uint16 current;
        uint16 next;
        uint8 cursor;
        uint8 placed;
        uint8[3] powers;
        uint8 usedPowers;
        uint8 pendingDraw;
        uint8[2] drawChoices;
        uint8 milestonesClaimed;
        uint32 usedTrapMask;
        uint32 multiplierBps;
        uint64 seed;
        uint32 nonce;
        bool active;
        bool won;
        bool blocked;
        uint256 rewardPaid;
    }

    struct GameView {
        bool active;
        bool won;
        bool blocked;
        uint16 current;
        uint16 next;
        uint8 placed;
        uint8 cursor;
        uint8 pendingDraw;
        uint8[2] drawChoices;
        uint8[3] powers;
        uint8 usedPowers;
        uint8 milestonesClaimed;
        uint32 multiplierBps;
        uint32 usedTrapMask;
        uint16[18] slots;
        uint8[18] traps;
        uint256 rewardPaid;
    }

    struct PlayerStats {
        uint32 gamesPlayed;
        uint32 wins;
        uint8 bestFilled;
        uint256 totalEarned;
        uint32 totalFilled;
        uint32 resigns;
        uint16[19] failures;
        uint16 lastFailureNumber;
        uint8 lastFailureLevel;
    }

    struct LeaderboardEntry {
        address player;
        uint32 wins;
        uint8 bestFilled;
        uint256 totalEarned;
        uint32 gamesPlayed;
    }

    /* ------------------------------- immutables ----------------------------- */

    OGToken public immutable og;
    bytes32 public immutable deploymentEntropy;

    /* -------------------------------- storage ------------------------------- */

    address public owner;
    bool public paused;
    bool private entered;

    mapping(address => Game) internal games;
    mapping(address => mapping(uint8 => uint16)) public entries;
    mapping(address => PlayerStats) public playerStats;
    mapping(uint8 => Bundle) public bundles;

    LeaderboardEntry[10] private _leaderboard;
    uint8 public leaderboardCount;

    uint256 public reservedRewards;
    uint256 public totalGames;
    uint256 public totalWins;
    uint256 public totalRewardPaid;
    uint256 public totalEntriesSold;

    /* -------------------------------- events -------------------------------- */

    event BundlePurchased(address indexed player, uint8 indexed bundleId, uint8 entries, uint256 paid);
    event GameStarted(address indexed player, uint8 indexed bundleId, uint32 multiplierBps);
    event NumberPlaced(address indexed player, uint8 indexed slot, uint16 number, uint8 filled);
    event PowerOffered(address indexed player, uint8 indexed milestone, uint8 first, uint8 second);
    event PowerChosen(address indexed player, uint8 indexed slot, uint8 power);
    event PowerUsed(address indexed player, uint8 indexed slot, uint8 power, uint16 previousNumber, uint16 newNumber);
    event TrapTriggered(address indexed player, uint8 indexed slot, uint8 trap);
    event NumberRerolled(
        address indexed player, uint8 indexed slot, uint16 previousNumber, uint16 newNumber, uint8 source
    );
    event NumberMoved(address indexed player, uint8 indexed from, uint8 indexed to, uint8 trap);
    event TrapMoved(address indexed player, uint8 indexed from, uint8 indexed to);
    event GameFinished(address indexed player, uint8 filled, bool won, uint256 reward, uint32 multiplierBps);
    event RewardsFunded(address indexed from, uint256 amount);
    event FeesWithdrawn(address indexed to, uint256 amount);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    /* -------------------------------- modifiers ----------------------------- */

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert Paused();
        _;
    }

    modifier nonReentrant() {
        if (entered) revert Reentrancy();
        entered = true;
        _;
        entered = false;
    }

    /* ------------------------------- constructor ---------------------------- */

    constructor(address ogToken) {
        if (ogToken == address(0)) revert ZeroAddress();
        og = OGToken(ogToken);
        owner = msg.sender;
        deploymentEntropy = keccak256(abi.encodePacked(block.prevrandao, block.timestamp, ogToken));

        bundles[0] =
            Bundle({price: 0.5 ether, entries: 1, multiplierBps: 10_000, name: "SOLO", tagline: "One clean run"});
        bundles[1] = Bundle({
            price: 1.35 ether,
            entries: 3,
            multiplierBps: 11_000,
            name: "TRIO",
            tagline: "Three shots, +10% rewards"
        });
        bundles[2] = Bundle({
            price: 2.0 ether,
            entries: 5,
            multiplierBps: 12_500,
            name: "FIVE",
            tagline: "Five runs, +25% rewards"
        });
        bundles[3] = Bundle({
            price: 3.5 ether,
            entries: 10,
            multiplierBps: 15_000,
            name: "TEN",
            tagline: "Ten runs, +50% rewards"
        });

        emit OwnershipTransferred(address(0), msg.sender);
    }

    /* ------------------------------ player entry ---------------------------- */

    function buyBundle(uint8 bundleId) external payable whenNotPaused nonReentrant {
        Bundle memory b = bundles[bundleId];
        if (b.entries == 0) revert InvalidBundle();
        if (msg.value != b.price) revert IncorrectPayment();

        entries[msg.sender][bundleId] += b.entries;
        totalEntriesSold += b.entries;

        emit BundlePurchased(msg.sender, bundleId, b.entries, msg.value);
    }

    function startGame(uint8 bundleId) external whenNotPaused nonReentrant {
        if (entries[msg.sender][bundleId] == 0) revert NoEntries();
        Bundle memory b = bundles[bundleId];
        if (b.entries == 0) revert InvalidBundle();

        Game storage g = games[msg.sender];
        if (g.active) revert GameActive();

        _reserveAndReset(g, b.multiplierBps);
        entries[msg.sender][bundleId]--;

        emit GameStarted(msg.sender, bundleId, b.multiplierBps);
    }

    /// @notice Buy a bundle and immediately open its first run in one tx.
    function buyAndStart(uint8 bundleId) external payable whenNotPaused nonReentrant {
        Bundle memory b = bundles[bundleId];
        if (b.entries == 0) revert InvalidBundle();
        if (msg.value != b.price) revert IncorrectPayment();

        Game storage g = games[msg.sender];
        if (g.active) revert GameActive();

        _reserveAndReset(g, b.multiplierBps);
        if (b.entries > 1) entries[msg.sender][bundleId] += b.entries - 1;
        totalEntriesSold += b.entries;

        emit BundlePurchased(msg.sender, bundleId, b.entries, msg.value);
        emit GameStarted(msg.sender, bundleId, b.multiplierBps);
    }

    /* ------------------------------- core loop ------------------------------ */

    /// @notice Place the current number into an empty slot.
    function place(uint8 slot) external nonReentrant {
        if (slot >= SLOT_COUNT) revert InvalidPlacement();
        Game storage g = games[msg.sender];
        if (!g.active) revert NoActiveGame();
        if (g.pendingDraw != 0) revert DrawPending();
        if (g.slots[slot] != 0) revert SlotOccupied();
        if (!_isPlaceable(g, slot, g.current)) revert InvalidPlacement();

        g.slots[slot] = g.current;
        g.placed++;
        emit NumberPlaced(msg.sender, slot, g.current, g.placed);

        // Traps resolve after the placement. A trap can chain into another trap.
        if (g.traps[slot] != TRAP_NONE && (g.usedTrapMask & (uint32(1) << slot)) == 0) {
            _activateTrap(g, slot, 0);
        }

        // Advance the visible queue only after all trap effects settle.
        if (g.placed < SLOT_COUNT) {
            g.current = g.next;
            if (g.cursor < SLOT_COUNT) {
                g.next = g.deck[g.cursor];
                g.cursor++;
            } else {
                g.next = 0;
            }
        }

        if (g.placed >= SLOT_COUNT) {
            _finish(g, msg.sender, true, false);
            return;
        }

        _offerMilestone(g);
        if (g.pendingDraw != 0) return;
        _evaluate(g);
    }

    /// @notice Consume one banked power-up. Using a power does not place a number.
    function usePower(uint8 powerSlot) external nonReentrant {
        if (powerSlot >= MAX_POWERS) revert InvalidPowerIndex();
        Game storage g = games[msg.sender];
        if (!g.active) revert NoActiveGame();
        if (g.pendingDraw != 0) revert DrawPending();

        uint8 kind = g.powers[powerSlot];
        if (kind == 0) revert NoPower();
        uint8 mask = uint8(1) << powerSlot;
        if ((g.usedPowers & mask) != 0) revert PowerAlreadyUsed();

        uint16 previous = g.current;
        uint16 updated = previous;

        if (kind == POWER_REROLL) {
            updated = _freshNumber(g, previous);
        } else if (kind == POWER_DOUBLE_UP) {
            if (previous == MAX_NUMBER) revert PowerUnavailable();
            uint256 doubled = uint256(previous) * 2;
            updated = doubled > MAX_NUMBER ? MAX_NUMBER : uint16(doubled);
        } else if (kind == POWER_HALVE) {
            if (previous == MIN_NUMBER) revert PowerUnavailable();
            updated = previous / 2;
            if (updated == 0) updated = 1;
        } else if (kind == POWER_BOOST_HIGH) {
            if (previous >= MAX_NUMBER) revert PowerUnavailable();
            uint16 span = uint16(MAX_NUMBER - previous);
            updated = previous + 1 + uint16(_rand(g) % span);
        } else if (kind == POWER_BOOST_LOW) {
            if (previous <= MIN_NUMBER) revert PowerUnavailable();
            updated = 1 + uint16(_rand(g) % (previous - 1));
        } else if (kind == POWER_MIRROR) {
            if (previous == 500) revert PowerUnavailable();
            updated = uint16(1000 - previous);
        } else if (kind == POWER_SWAP) {
            if (g.next == 0) revert PowerUnavailable();
            (g.current, g.next) = (g.next, g.current);
            updated = g.current;
        } else {
            revert PowerUnavailable();
        }

        if (kind != POWER_SWAP) g.current = updated;
        g.usedPowers |= mask;

        emit PowerUsed(msg.sender, powerSlot, kind, previous, updated);
        _evaluate(g);
    }

    /// @notice Choose one of the two power-ups offered at a gem milestone.
    function choosePower(uint8 choice) external nonReentrant {
        if (choice > 1) revert InvalidChoice();
        Game storage g = games[msg.sender];
        if (!g.active) revert NoActiveGame();
        if (g.pendingDraw == 0) revert NoDrawPending();

        uint8 free = _freePowerSlot(g);
        if (free >= MAX_POWERS) revert NoPower();

        uint8 chosen = g.drawChoices[choice];
        g.powers[free] = chosen;
        g.pendingDraw = 0;
        g.drawChoices[0] = 0;
        g.drawChoices[1] = 0;

        emit PowerChosen(msg.sender, free, chosen);
        _evaluate(g);
    }

    /// @notice End a run early and claim the partial reward for filled slots.
    function resign() external nonReentrant {
        Game storage g = games[msg.sender];
        if (!g.active) revert NoActiveGame();
        _finish(g, msg.sender, false, true);
    }

    /// @notice Permissionless deadlock check. The contract already checks every
    ///         transition; this is an escape hatch so a run can never be stuck.
    function settleIfBlocked(address player) external nonReentrant {
        Game storage g = games[player];
        if (!g.active || g.pendingDraw != 0) return;
        if (_canPlaceAnywhere(g, g.current)) return;
        if (_hasUsablePower(g)) return;
        _finish(g, player, false, false);
    }

    /* -------------------------------- views --------------------------------- */

    function gameOf(address player) external view returns (GameView memory v) {
        Game storage g = games[player];
        v.active = g.active;
        v.won = g.won;
        v.blocked = g.blocked;
        v.current = g.current;
        v.next = g.next;
        v.placed = g.placed;
        v.cursor = g.cursor;
        v.pendingDraw = g.pendingDraw;
        v.drawChoices = g.drawChoices;
        v.powers = g.powers;
        v.usedPowers = g.usedPowers;
        v.milestonesClaimed = g.milestonesClaimed;
        v.multiplierBps = g.multiplierBps;
        v.usedTrapMask = g.usedTrapMask;
        v.rewardPaid = g.rewardPaid;
        for (uint8 i = 0; i < SLOT_COUNT; i++) {
            v.slots[i] = g.slots[i];
            v.traps[i] = g.traps[i];
        }
    }

    function statsOf(address player) external view returns (PlayerStats memory) {
        return playerStats[player];
    }

    function leaderboardPage() external view returns (LeaderboardEntry[] memory page) {
        page = new LeaderboardEntry[](leaderboardCount);
        for (uint8 i = 0; i < leaderboardCount; i++) {
            page[i] = _leaderboard[i];
        }
    }

    function leaderboardRank(address player) external view returns (uint8) {
        for (uint8 i = 0; i < leaderboardCount; i++) {
            if (_leaderboard[i].player == player) return i + 1;
        }
        return 0;
    }

    function entriesOf(address player) external view returns (uint16[4] memory out) {
        out[0] = entries[player][0];
        out[1] = entries[player][1];
        out[2] = entries[player][2];
        out[3] = entries[player][3];
    }

    function allBundles() external view returns (Bundle[4] memory out) {
        out[0] = bundles[0];
        out[1] = bundles[1];
        out[2] = bundles[2];
        out[3] = bundles[3];
    }

    function canPlace(address player, uint8 slot) external view returns (bool) {
        Game storage g = games[player];
        if (!g.active || slot >= SLOT_COUNT || g.slots[slot] != 0) return false;
        return _isPlaceable(g, slot, g.current);
    }

    function previewReward(uint8 filled, uint32 multiplierBps) public pure returns (uint256) {
        return (baseReward(filled) * multiplierBps) / MULTIPLIER_DENOMINATOR;
    }

    function baseReward(uint8 filled) public pure returns (uint256) {
        if (filled >= 18) return 50 ether;
        if (filled == 17) return 28 ether;
        if (filled == 16) return 18 ether;
        if (filled == 15) return 12 ether;
        if (filled == 14) return 8 ether;
        if (filled == 13) return 5.5 ether;
        if (filled == 12) return 4 ether;
        if (filled == 11) return 3 ether;
        if (filled == 10) return 2.2 ether;
        if (filled == 9) return 1.6 ether;
        if (filled == 8) return 1.2 ether;
        if (filled == 7) return 0.9 ether;
        if (filled == 6) return 0.6 ether;
        if (filled == 5) return 0.4 ether;
        if (filled == 4) return 0.3 ether;
        if (filled == 3) return 0.2 ether;
        if (filled == 2) return 0.1 ether;
        if (filled == 1) return 0.05 ether;
        return 0;
    }

    function rewardBalance() external view returns (uint256) {
        return og.balanceOf(address(this));
    }

    function availableRewards() external view returns (uint256) {
        uint256 balance = og.balanceOf(address(this));
        return balance > reservedRewards ? balance - reservedRewards : 0;
    }

    /* ------------------------------- internal ------------------------------- */

    function _reserveAndReset(Game storage g, uint32 multiplierBps) internal {
        uint256 maxReward = previewReward(SLOT_COUNT, multiplierBps);
        if (og.balanceOf(address(this)) < reservedRewards + maxReward) revert RewardPoolTooLow();

        totalGames++;
        playerStats[msg.sender].gamesPlayed++;
        reservedRewards += maxReward;
        _resetGame(g, multiplierBps);
    }

    function _resetGame(Game storage g, uint32 multiplierBps) internal {
        for (uint8 i = 0; i < SLOT_COUNT; i++) {
            g.slots[i] = 0;
            g.traps[i] = 0;
            g.deck[i] = 0;
        }

        g.current = 0;
        g.next = 0;
        g.cursor = 2;
        g.placed = 0;
        g.powers[0] = 0;
        g.powers[1] = 0;
        g.powers[2] = 0;
        g.usedPowers = 0;
        g.pendingDraw = 0;
        g.drawChoices[0] = 0;
        g.drawChoices[1] = 0;
        g.milestonesClaimed = 0;
        g.usedTrapMask = 0;
        g.multiplierBps = multiplierBps;
        g.seed = uint64(
            uint256(
                keccak256(
                    abi.encodePacked(
                        block.prevrandao, block.timestamp, block.number, msg.sender, deploymentEntropy, totalGames
                    )
                )
            )
        );
        g.nonce = 0;
        g.active = true;
        g.won = false;
        g.blocked = false;
        g.rewardPaid = 0;

        _drawDeck(g);
        _drawTraps(g);

        g.current = g.deck[0];
        g.next = g.deck[1];
    }

    function _drawDeck(Game storage g) internal {
        for (uint8 i = 0; i < SLOT_COUNT; i++) {
            uint16 drawn;
            bool duplicate;
            do {
                drawn = uint16((_rand(g) % MAX_NUMBER) + 1);
                duplicate = false;
                for (uint8 j = 0; j < i; j++) {
                    if (g.deck[j] == drawn) {
                        duplicate = true;
                        break;
                    }
                }
            } while (duplicate);
            g.deck[i] = drawn;
        }
    }

    function _drawTraps(Game storage g) internal {
        uint32 occupied;
        for (uint8 i = 0; i < TRAP_COUNT; i++) {
            uint8 slot;
            do {
                slot = uint8(_rand(g) % SLOT_COUNT);
            } while ((occupied & (uint32(1) << slot)) != 0);
            occupied |= uint32(1) << slot;
            g.traps[slot] = uint8((_rand(g) % 5) + 1);
        }
    }

    function _offerMilestone(Game storage g) internal {
        uint8 bit;
        uint8 milestone;
        if (g.placed >= MILESTONE_ONE && (g.milestonesClaimed & 1) == 0) {
            bit = 1;
            milestone = MILESTONE_ONE;
        } else if (g.placed >= MILESTONE_TWO && (g.milestonesClaimed & 2) == 0) {
            bit = 2;
            milestone = MILESTONE_TWO;
        } else if (g.placed >= MILESTONE_THREE && (g.milestonesClaimed & 4) == 0) {
            bit = 4;
            milestone = MILESTONE_THREE;
        } else {
            return;
        }

        g.milestonesClaimed |= bit;
        uint8 first = uint8((_rand(g) % 7) + 1);
        uint8 second;
        do {
            second = uint8((_rand(g) % 7) + 1);
        } while (second == first);

        g.drawChoices[0] = first;
        g.drawChoices[1] = second;
        g.pendingDraw = 1;
        emit PowerOffered(msg.sender, milestone, first, second);
    }

    function _evaluate(Game storage g) internal {
        if (!g.active) return;
        if (g.placed >= SLOT_COUNT) {
            _finish(g, msg.sender, true, false);
            return;
        }
        if (g.pendingDraw != 0) return;

        if (_canPlaceAnywhere(g, g.current)) {
            g.blocked = false;
            return;
        }

        g.blocked = true;
        if (!_hasUsablePower(g)) _finish(g, msg.sender, false, false);
    }

    function _finish(Game storage g, address player, bool won, bool voluntary) internal {
        if (!g.active) return;
        g.active = false;
        g.won = won;
        g.blocked = false;

        uint256 maxReward = previewReward(SLOT_COUNT, g.multiplierBps);
        reservedRewards = reservedRewards > maxReward ? reservedRewards - maxReward : 0;

        uint256 reward = previewReward(g.placed, g.multiplierBps);
        g.rewardPaid = reward;

        PlayerStats storage stats = playerStats[player];
        stats.totalFilled += uint32(g.placed);
        if (won) {
            stats.wins++;
        } else if (voluntary) {
            stats.resigns++;
        } else {
            stats.failures[g.placed]++;
            stats.lastFailureNumber = g.current;
            stats.lastFailureLevel = g.placed;
        }
        if (g.placed > stats.bestFilled) stats.bestFilled = g.placed;
        if (reward > 0) {
            stats.totalEarned += reward;
            totalRewardPaid += reward;
            if (!og.transfer(player, reward)) revert TransferFailed();
        }
        if (won) totalWins++;

        _refreshLeaderboard(player);
        emit GameFinished(player, g.placed, won, reward, g.multiplierBps);
    }

    /// @dev Maintains a compact top-10 board. Updates are O(10), sorted by
    ///      full clears, best board, total OG earned, then fewer games played.
    function _refreshLeaderboard(address player) internal {
        PlayerStats storage stats = playerStats[player];
        LeaderboardEntry memory candidate = LeaderboardEntry({
            player: player,
            wins: stats.wins,
            bestFilled: stats.bestFilled,
            totalEarned: stats.totalEarned,
            gamesPlayed: stats.gamesPlayed
        });

        uint8 oldCount = leaderboardCount;
        uint8 kept = 0;
        for (uint8 i = 0; i < oldCount; i++) {
            if (_leaderboard[i].player == player) continue;
            if (kept != i) _leaderboard[kept] = _leaderboard[i];
            kept++;
        }

        uint8 insertAt = kept;
        for (uint8 i = 0; i < kept; i++) {
            if (_isBetterLeader(candidate, _leaderboard[i])) {
                insertAt = i;
                break;
            }
        }

        uint8 newCount = kept;
        if (insertAt < _leaderboard.length) {
            if (newCount < _leaderboard.length) newCount++;
            for (uint8 i = newCount - 1; i > insertAt; i--) {
                _leaderboard[i] = _leaderboard[i - 1];
            }
            _leaderboard[insertAt] = candidate;
        } else if (newCount < _leaderboard.length) {
            _leaderboard[newCount] = candidate;
            newCount++;
        }

        for (uint8 i = newCount; i < oldCount; i++) {
            delete _leaderboard[i];
        }
        leaderboardCount = newCount;
    }

    function _isBetterLeader(LeaderboardEntry memory a, LeaderboardEntry memory b) internal pure returns (bool) {
        if (a.wins != b.wins) return a.wins > b.wins;
        if (a.bestFilled != b.bestFilled) return a.bestFilled > b.bestFilled;
        if (a.totalEarned != b.totalEarned) return a.totalEarned > b.totalEarned;
        return a.gamesPlayed < b.gamesPlayed;
    }

    function _isPlaceable(Game storage g, uint8 slot, uint16 value) internal view returns (bool) {
        for (int16 i = int16(uint16(slot)) - 1; i >= 0; i--) {
            uint16 v = g.slots[uint16(i)];
            if (v != 0) {
                if (v > value) return false;
                break;
            }
        }
        for (uint8 i = slot + 1; i < SLOT_COUNT; i++) {
            uint16 v = g.slots[i];
            if (v != 0) {
                if (v < value) return false;
                break;
            }
        }
        return true;
    }

    function _canPlaceAnywhere(Game storage g, uint16 value) internal view returns (bool) {
        for (uint8 i = 0; i < SLOT_COUNT; i++) {
            if (g.slots[i] == 0 && _isPlaceable(g, i, value)) return true;
        }
        return false;
    }

    function _freePowerSlot(Game storage g) internal view returns (uint8) {
        for (uint8 i = 0; i < MAX_POWERS; i++) {
            if (g.powers[i] == 0) return i;
        }
        return MAX_POWERS;
    }

    function _hasUsablePower(Game storage g) internal view returns (bool) {
        for (uint8 i = 0; i < MAX_POWERS; i++) {
            if (g.powers[i] == 0 || (g.usedPowers & (uint8(1) << i)) != 0) continue;
            if (_powerCanChangeDraw(g, g.powers[i])) return true;
        }
        return false;
    }

    function _powerCanChangeDraw(Game storage g, uint8 kind) internal view returns (bool) {
        if (kind == POWER_REROLL) return true;
        if (kind == POWER_DOUBLE_UP) return g.current < MAX_NUMBER;
        if (kind == POWER_HALVE) return g.current > MIN_NUMBER;
        if (kind == POWER_BOOST_HIGH) return g.current < MAX_NUMBER;
        if (kind == POWER_BOOST_LOW) return g.current > MIN_NUMBER;
        if (kind == POWER_MIRROR) return g.current != 500;
        if (kind == POWER_SWAP) return g.next != 0;
        return false;
    }

    function _freshNumber(Game storage g, uint16 previous) internal returns (uint16) {
        uint16 candidate;
        do {
            candidate = uint16((_rand(g) % MAX_NUMBER) + 1);
        } while (candidate == previous);
        return candidate;
    }

    function _activateTrap(Game storage g, uint8 slot, uint8 depth) internal {
        if (depth > 8) return;
        uint8 trap = g.traps[slot];
        if (trap == TRAP_NONE) return;
        uint32 bit = uint32(1) << slot;
        if ((g.usedTrapMask & bit) != 0) return;
        g.usedTrapMask |= bit;
        emit TrapTriggered(msg.sender, slot, trap);

        if (trap == TRAP_BOMB) {
            (int16 left, int16 right) = _neighbours(g, slot);
            if (left >= 0) _rerollSlot(g, uint8(uint16(left)), TRAP_BOMB);
            if (right >= 0) _rerollSlot(g, uint8(uint16(right)), TRAP_BOMB);
        } else if (trap == TRAP_LUCKY) {
            _rerollSlot(g, slot, TRAP_LUCKY);
        } else if (trap == TRAP_MAGNET) {
            (int16 left, int16 right) = _neighbours(g, slot);
            if (left >= 0) {
                uint8 target = slot - 1;
                if (target > uint8(uint16(left)) && g.slots[target] == 0) {
                    _moveNumber(g, uint8(uint16(left)), target, depth);
                }
            }
            // Recompute the right side: the left pull can never cross the magnet.
            (, right) = _neighbours(g, slot);
            if (right >= 0) {
                uint8 target = slot + 1;
                if (target < uint8(uint16(right)) && g.slots[target] == 0) {
                    _moveNumber(g, uint8(uint16(right)), target, depth);
                }
            }
        } else if (trap == TRAP_UFO) {
            uint8 destination = _randomEmptySlot(g, slot);
            if (destination != type(uint8).max) {
                g.traps[slot] = TRAP_NONE;
                g.traps[destination] = TRAP_UFO;
                g.usedTrapMask |= uint32(1) << destination;
                emit TrapMoved(msg.sender, slot, destination);
            }
        } else if (trap == TRAP_WINDY) {
            (int16 left, int16 right) = _neighbours(g, slot);
            if (left > 0 && g.slots[uint8(uint16(left) - 1)] == 0) {
                _moveNumber(g, uint8(uint16(left)), uint8(uint16(left) - 1), depth);
            }
            if (right >= 1 && right < int16(uint16(SLOT_COUNT)) - 1 && g.slots[uint8(uint16(right) + 1)] == 0) {
                _moveNumber(g, uint8(uint16(right)), uint8(uint16(right) + 1), depth);
            }
        }
    }

    function _rerollSlot(Game storage g, uint8 slot, uint8 source) internal {
        uint16 previous = g.slots[slot];
        if (previous == 0) return;

        uint16 low = MIN_NUMBER;
        uint16 high = MAX_NUMBER;

        for (int16 i = int16(uint16(slot)) - 1; i >= 0; i--) {
            uint16 v = g.slots[uint16(i)];
            if (v != 0) {
                low = v;
                break;
            }
        }
        for (uint8 i = slot + 1; i < SLOT_COUNT; i++) {
            uint16 v = g.slots[i];
            if (v != 0) {
                high = v;
                break;
            }
        }
        if (high < low) return;

        uint16 updated = low;
        if (high > low) {
            updated = uint16(uint256(low) + (_rand(g) % (uint256(high) - uint256(low) + 1)));
        }
        g.slots[slot] = updated;
        emit NumberRerolled(msg.sender, slot, previous, updated, source);
    }

    function _moveNumber(Game storage g, uint8 from, uint8 to, uint8 depth) internal {
        if (g.slots[from] == 0 || g.slots[to] != 0) return;
        uint16 number = g.slots[from];
        g.slots[from] = 0;
        g.slots[to] = number;
        emit NumberMoved(msg.sender, from, to, g.traps[to]);

        if (g.traps[to] != TRAP_NONE && (g.usedTrapMask & (uint32(1) << to)) == 0) {
            _activateTrap(g, to, depth + 1);
        }
    }

    function _neighbours(Game storage g, uint8 slot) internal view returns (int16 left, int16 right) {
        left = -1;
        right = -1;
        for (int16 i = int16(uint16(slot)) - 1; i >= 0; i--) {
            if (g.slots[uint16(i)] != 0) {
                left = i;
                break;
            }
        }
        for (uint8 i = slot + 1; i < SLOT_COUNT; i++) {
            if (g.slots[i] != 0) {
                right = int16(uint16(i));
                break;
            }
        }
    }

    function _randomEmptySlot(Game storage g, uint8 exclude) internal returns (uint8) {
        uint8 start = uint8(_rand(g) % SLOT_COUNT);
        for (uint8 n = 0; n < SLOT_COUNT; n++) {
            uint8 i = (start + n) % SLOT_COUNT;
            if (i != exclude && g.slots[i] == 0 && g.traps[i] == TRAP_NONE) return i;
        }
        return type(uint8).max;
    }

    /// @dev Atomic block-entropy vRNG. It is deliberately isolated so a
    ///      production deployment can swap it for an audited VRF callback.
    ///      See README for the threat model and the atomicity trade-off.
    function _rand(Game storage g) internal returns (uint256) {
        g.nonce++;
        return uint256(
            keccak256(
                abi.encodePacked(
                    block.prevrandao,
                    block.timestamp,
                    block.number,
                    msg.sender,
                    address(this),
                    g.seed,
                    g.nonce,
                    g.placed
                )
            )
        );
    }

    /* -------------------------------- admin --------------------------------- */

    function fundRewards(uint256 amount) external nonReentrant {
        if (amount == 0) return;
        if (!og.transferFrom(msg.sender, address(this), amount)) revert TransferFailed();
        emit RewardsFunded(msg.sender, amount);
    }

    function setPaused(bool value) external onlyOwner {
        paused = value;
    }

    function withdrawFees(address payable to, uint256 amount) external onlyOwner nonReentrant {
        if (to == address(0)) revert ZeroAddress();
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit FeesWithdrawn(to, amount);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }
}
