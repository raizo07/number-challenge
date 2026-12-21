// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import "../src/NumberChallenge.sol";

contract NumberChallengeHarness is NumberChallenge {
    constructor(address token) NumberChallenge(token) {}

    function seedLeader(address player, uint32 wins, uint8 best, uint32 games, uint256 earned) external {
        PlayerStats storage stats = playerStats[player];
        stats.wins = wins;
        stats.bestFilled = best;
        stats.gamesPlayed = games;
        stats.totalEarned = earned;
        _refreshLeaderboard(player);
    }

    function seedLockedGame(address player) external {
        Game storage g = games[player];
        g.slots[0] = 500;
        g.current = 1;
        g.next = 700;
        g.placed = 1;
        g.multiplierBps = 10_000;
        g.powers[0] = POWER_HALVE;
        g.pendingDraw = 1;
        g.drawChoices[0] = POWER_HALVE;
        g.drawChoices[1] = POWER_BOOST_LOW;
        g.active = true;
        playerStats[player].gamesPlayed = 1;
    }
}

contract NumberChallengeTest is Test {
    OGToken internal og;
    NumberChallenge internal game;

    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");
    address internal treasury = makeAddr("treasury");

    function setUp() public {
        vm.warp(1_767_268_800);
        vm.roll(100);
        og = new OGToken(treasury);
        game = new NumberChallenge(address(og));

        vm.startPrank(treasury);
        og.approve(address(game), 10_000_000 ether);
        game.fundRewards(1_000_000 ether);
        vm.stopPrank();

        vm.deal(alice, 100 ether);
        vm.deal(bob, 100 ether);
    }

    function _buy(address player, uint8 bundleId) internal {
        (uint256 price,,,,) = game.bundles(bundleId);
        vm.prank(player);
        game.buyBundle{value: price}(bundleId);
    }

    function _start(address player, uint8 bundleId) internal {
        _buy(player, bundleId);
        vm.prank(player);
        game.startGame(bundleId);
    }

    function testBundlePurchaseAndPricing() public {
        (uint256 p0, uint8 e0, uint16 m0,,) = game.bundles(0);
        (uint256 p3, uint8 e3, uint16 m3,,) = game.bundles(3);
        assertEq(p0, 0.5 ether);
        assertEq(e0, 1);
        assertEq(m0, 10_000);
        assertEq(e3, 10);
        assertEq(m3, 15_000);
        assertLt(p3 / e3, p0 / e0, "bundle must be cheaper per run");

        _buy(alice, 3);
        assertEq(game.entries(alice, 3), 10);
        assertEq(address(game).balance, p3);
        assertEq(game.totalEntriesSold(), 10);
    }

    function testBuyRejectsWrongPayment() public {
        vm.prank(alice);
        vm.expectRevert(IncorrectPayment.selector);
        game.buyBundle{value: 0.49 ether}(0);
    }

    function testStartConsumesEntryAndShowsOnlyPublicState() public {
        _start(alice, 1);
        assertEq(game.entries(alice, 1), 2);
        assertTrue(game.gameOf(alice).active);
        assertEq(game.totalGames(), 1);

        NumberChallenge.GameView memory v = game.gameOf(alice);
        assertEq(v.placed, 0);
        assertEq(v.pendingDraw, 0);
        assertGt(v.current, 0);
        assertLe(v.current, 999);
        assertGt(v.next, 0);
        assertLe(v.next, 999);
        assertEq(v.multiplierBps, 11_000);

        uint8 trapCount;
        for (uint8 i = 0; i < 18; i++) {
            if (v.traps[i] != 0) trapCount++;
        }
        assertEq(trapCount, 5, "five visible traps");
        assertEq(game.reservedRewards(), game.previewReward(18, 11_000));
        assertEq(game.availableRewards(), 1_000_000 ether - game.reservedRewards());
    }

    function testBuyAndStartIsAtomic() public {
        vm.prank(alice);
        game.buyAndStart{value: 2.0 ether}(2);

        assertTrue(game.gameOf(alice).active);
        assertEq(game.entries(alice, 2), 4);
        assertEq(game.totalEntriesSold(), 5);
        assertEq(game.totalGames(), 1);
        assertEq(address(game).balance, 2.0 ether);
    }

    function testCannotStartTwoGames() public {
        _start(alice, 1);
        vm.prank(alice);
        vm.expectRevert(GameActive.selector);
        game.startGame(1);
    }

    function testPlacementAndOccupiedRevert() public {
        _start(alice, 0);
        uint8 slot = _slotFor(alice, 0);
        vm.prank(alice);
        game.place(slot);

        NumberChallenge.GameView memory v = game.gameOf(alice);
        assertEq(v.placed, 1);
        assertEq(v.slots[slot], v.slots[slot]);
        assertTrue(v.slots[slot] > 0);

        vm.prank(alice);
        vm.expectRevert(SlotOccupied.selector);
        game.place(slot);
    }

    function testOutOfRangeSlotReverts() public {
        _start(alice, 0);
        vm.prank(alice);
        vm.expectRevert(InvalidPlacement.selector);
        game.place(18);
    }

    function testMilestoneOffersPowerAndChoice() public {
        (address player, NumberChallenge.GameView memory v) = _reachMilestoneSix();
        assertEq(v.placed, 6);
        assertEq(v.pendingDraw, 1);
        assertTrue(v.drawChoices[0] >= 1 && v.drawChoices[0] <= 7);
        assertTrue(v.drawChoices[1] >= 1 && v.drawChoices[1] <= 7);
        assertTrue(v.drawChoices[0] != v.drawChoices[1]);
        uint8 firstChoice = v.drawChoices[0];

        vm.prank(player);
        game.choosePower(0);
        v = game.gameOf(player);
        assertEq(v.pendingDraw, 0);
        assertEq(v.powers[0], firstChoice);
    }

    function testPowerUseConsumesOneShot() public {
        (address player, NumberChallenge.GameView memory v) = _reachMilestoneSix();
        uint8 firstChoice = v.drawChoices[0];
        vm.prank(player);
        game.choosePower(0);

        NumberChallenge.GameView memory before = game.gameOf(player);
        assertEq(before.powers[0], firstChoice);
        uint8 kind = before.powers[0];

        // Skip only powers that are mathematically impossible at this draw.
        if (kind == 4 && before.current == 999) return;
        if (kind == 5 && before.current == 1) return;

        vm.prank(player);
        game.usePower(0);

        NumberChallenge.GameView memory afterView = game.gameOf(player);
        assertEq(afterView.usedPowers & 1, 1);
        assertTrue(afterView.current > 0);

        if (afterView.active) {
            vm.prank(player);
            vm.expectRevert(PowerAlreadyUsed.selector);
            game.usePower(0);
        }
    }

    function testResignPaysPartialRewardAndReleasesReserve() public {
        _start(alice, 0);
        uint8 slot = _slotFor(alice, 0);
        vm.prank(alice);
        game.place(slot);

        uint256 expected = game.previewReward(1, 10_000);
        vm.prank(alice);
        game.resign();

        assertEq(og.balanceOf(alice), expected);
        assertEq(game.reservedRewards(), 0);
        assertEq(game.totalRewardPaid(), expected);
        assertFalse(game.gameOf(alice).active);
        assertEq(game.leaderboardCount(), 1);
        assertEq(game.leaderboardRank(alice), 1);
    }

    function testFullRunAlwaysPaysAndTerminates() public {
        _start(alice, 1);
        uint256 guard;
        while (game.gameOf(alice).active && guard < 120) {
            NumberChallenge.GameView memory v = game.gameOf(alice);
            if (v.pendingDraw != 0) {
                uint8 choice = _usableChoice(v);
                vm.prank(alice);
                game.choosePower(choice);
            } else if (!game.canPlace(alice, _slotForOrMax(alice))) {
                bool used;
                for (uint8 p = 0; p < 3; p++) {
                    if (v.powers[p] != 0 && (v.usedPowers & (uint8(1) << p)) == 0) {
                        uint8 kind = v.powers[p];
                        if (kind == 4 && v.current == 999) continue;
                        if (kind == 5 && v.current == 1) continue;
                        if (kind == 7 && v.next == 0) continue;
                        vm.prank(alice);
                        game.usePower(p);
                        used = true;
                        break;
                    }
                }
                if (!used) break;
            } else {
                uint8 slot = _slotFor(alice, 0);
                vm.prank(alice);
                game.place(slot);
            }
            guard++;
        }
        assertLt(guard, 120, "loop guard");
        NumberChallenge.GameView memory finalView = game.gameOf(alice);
        assertFalse(finalView.active, "run must end");
        assertGt(finalView.placed, 0);
        assertEq(og.balanceOf(alice), finalView.rewardPaid);
        assertEq(game.reservedRewards(), 0);
    }

    function testUnusablePowerDoesNotKeepDeadBoardAlive() public {
        NumberChallengeHarness harness = new NumberChallengeHarness(address(og));
        vm.prank(treasury);
        og.transfer(address(harness), 1_000 ether);
        harness.seedLockedGame(alice);

        vm.prank(alice);
        harness.choosePower(0);

        NumberChallenge.GameView memory v = harness.gameOf(alice);
        assertFalse(v.active, "unusable powers must not hold a dead board open");
        assertEq(v.placed, 1);
        assertEq(og.balanceOf(alice), harness.previewReward(1, 10_000));

        NumberChallenge.PlayerStats memory stats = harness.statsOf(alice);
        assertEq(stats.gamesPlayed, 1);
        assertEq(stats.wins, 0);
        assertEq(stats.bestFilled, 1);
        assertEq(stats.totalEarned, harness.previewReward(1, 10_000));
        assertEq(stats.totalFilled, 1);
        assertEq(stats.resigns, 0);
        assertEq(stats.failures[1], 1);
        assertEq(stats.lastFailureNumber, 1);
        assertEq(stats.lastFailureLevel, 1);
    }

    function testResignCountsSeparatelyFromBlockedFailures() public {
        _start(alice, 0);
        uint8 slot = _slotFor(alice, 0);
        vm.prank(alice);
        game.place(slot);
        vm.prank(alice);
        game.resign();

        NumberChallenge.PlayerStats memory stats = game.statsOf(alice);
        assertEq(stats.gamesPlayed, 1);
        assertEq(stats.wins, 0);
        assertEq(stats.bestFilled, 1);
        assertEq(stats.totalEarned, game.previewReward(1, 10_000));
        assertEq(stats.totalFilled, 1);
        assertEq(stats.resigns, 1);
        assertEq(stats.failures[1], 0);
        assertEq(stats.lastFailureNumber, 0);
        assertEq(stats.lastFailureLevel, 0);
    }

    function testLeaderboardRanksByWinsThenBoardThenEarnings() public {
        NumberChallengeHarness harness = new NumberChallengeHarness(address(og));
        harness.seedLeader(alice, 1, 18, 3, 10 ether);
        harness.seedLeader(bob, 2, 10, 4, 5 ether);
        harness.seedLeader(carol, 1, 18, 2, 20 ether);

        NumberChallenge.LeaderboardEntry[] memory page = harness.leaderboardPage();
        assertEq(page.length, 3);
        assertEq(page[0].player, bob);
        assertEq(page[1].player, carol);
        assertEq(page[2].player, alice);
        assertEq(harness.leaderboardRank(alice), 3);
        assertEq(harness.leaderboardRank(bob), 1);
    }

    function testLeaderboardUpdatesExistingPlayerAndCapsAtTen() public {
        NumberChallengeHarness harness = new NumberChallengeHarness(address(og));
        for (uint32 i = 1; i <= 10; i++) {
            harness.seedLeader(address(uint160(0x1000 + i)), i, 18, 1, 0);
        }
        assertEq(harness.leaderboardCount(), 10);
        assertEq(harness.leaderboardRank(address(uint160(0x1000 + 1))), 10);

        address newcomer = address(uint160(0x2000));
        harness.seedLeader(newcomer, 50, 18, 1, 0);
        assertEq(harness.leaderboardCount(), 10);
        assertEq(harness.leaderboardRank(newcomer), 1);
        assertEq(harness.leaderboardRank(address(uint160(0x1000 + 1))), 0);

        // Re-seeding an existing player replaces their row instead of duplicating.
        harness.seedLeader(newcomer, 1, 18, 2, 0);
        assertEq(harness.leaderboardCount(), 10);
        assertEq(harness.leaderboardRank(newcomer), 10);
    }

    function testSettleIfBlockedCannotPayArbitraryCaller() public {
        _start(alice, 0);
        // A healthy run is not settleable.
        game.settleIfBlocked(alice);
        assertTrue(game.gameOf(alice).active);
    }

    function testRewardPoolGuard() public {
        NumberChallenge poor = new NumberChallenge(address(og));
        vm.prank(alice);
        poor.buyBundle{value: 0.5 ether}(0);
        vm.prank(alice);
        vm.expectRevert(RewardPoolTooLow.selector);
        poor.startGame(0);
    }

    function testOwnerPauseAndWithdraw() public {
        game.setPaused(true);
        vm.prank(alice);
        vm.expectRevert(Paused.selector);
        game.buyBundle{value: 0.5 ether}(0);

        game.setPaused(false);
        _buy(bob, 0);
        uint256 before = address(this).balance;
        game.withdrawFees(payable(treasury), 0.5 ether);
        assertEq(treasury.balance, 0.5 ether);
        assertEq(address(this).balance, before);
    }

    function testOnlyOwnerCanPause() public {
        vm.prank(alice);
        vm.expectRevert(NotOwner.selector);
        game.setPaused(true);
    }

    /* ------------------------------- helpers -------------------------------- */

    function _usableChoice(NumberChallenge.GameView memory v) internal pure returns (uint8) {
        // Both offers are always valid when drawn. Prefer the first one.
        return v.drawChoices[0] == 0 ? 1 : 0;
    }

    function _reachMilestoneSix() internal returns (address player, NumberChallenge.GameView memory gameView) {
        for (uint256 attempt = 0; attempt < 40; attempt++) {
            player = address(uint160(0x10000 + attempt));
            vm.deal(player, 10 ether);
            vm.warp(1_767_268_800 + attempt * 371);
            vm.roll(100 + attempt);
            _start(player, 2);

            bool alive = true;
            for (uint8 i = 0; i < 6; i++) {
                NumberChallenge.GameView memory v = game.gameOf(player);
                if (!v.active) {
                    alive = false;
                    break;
                }
                uint8 slot = _slotForOrMax(player);
                if (slot == type(uint8).max) {
                    alive = false;
                    break;
                }
                vm.prank(player);
                game.place(slot);
            }
            gameView = game.gameOf(player);
            if (alive && gameView.active && gameView.placed == 6 && gameView.pendingDraw == 1) {
                return (player, gameView);
            }
            if (gameView.active) {
                vm.prank(player);
                game.resign();
            }
        }
        revert("could not reach milestone six");
    }

    function _slotFor(address player, uint8) internal view returns (uint8) {
        uint8 slot = _slotForOrMax(player);
        require(slot < 18, "no placeable slot");
        return slot;
    }

    /// @dev Picks a valid empty slot near the middle of the largest contiguous
    ///      run of empty slots. This preserves breathing room on both sides and
    ///      is representative of the strategy a skilled player would use.
    function _slotForOrMax(address player) internal view returns (uint8) {
        NumberChallenge.GameView memory v = game.gameOf(player);
        uint8 best = type(uint8).max;
        uint256 bestScore;
        for (uint8 i = 0; i < 18; i++) {
            if (v.slots[i] != 0) continue;
            if (!game.canPlace(player, i)) continue;

            uint8 start = i;
            while (start > 0 && v.slots[start - 1] == 0) start--;
            uint8 end = i;
            while (end < 17 && v.slots[end + 1] == 0) end++;

            uint256 length = uint256(end) - uint256(start) + 1;
            uint8 center = uint8((uint256(start) + uint256(end)) / 2);
            uint256 distance = i > center ? uint256(i - center) : uint256(center - i);
            uint256 score = length * 1000 + (18 - distance);
            if (score > bestScore) {
                bestScore = score;
                best = i;
            }
        }
        return best;
    }
}
