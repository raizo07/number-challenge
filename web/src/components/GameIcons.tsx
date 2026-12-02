import {
  Bomb,
  Magnet,
  Rocket,
  Sparkles,
  Wind,
  RotateCcw,
  FlipHorizontal2,
  Repeat2,
  ChevronsUp,
  Divide,
  ArrowUpToLine,
  ArrowDownToLine,
  type LucideIcon,
} from 'lucide-react';
import type { PowerId, TrapId } from '../game/constants';

const TRAP_ICONS: Record<TrapId, LucideIcon> = {
  bomb: Bomb,
  lucky: Sparkles,
  magnet: Magnet,
  ufo: Rocket,
  windy: Wind,
};

const POWER_ICONS: Record<PowerId, LucideIcon> = {
  reroll: RotateCcw,
  doubleUp: ChevronsUp,
  halve: Divide,
  boostHigh: ArrowUpToLine,
  boostLow: ArrowDownToLine,
  mirror: FlipHorizontal2,
  swap: Repeat2,
};

export function TrapIcon({
  trap,
  size = 16,
  className = '',
}: {
  trap: TrapId;
  size?: number;
  className?: string;
}) {
  const Icon = TRAP_ICONS[trap];
  return <Icon size={size} strokeWidth={2.1} className={className} aria-hidden="true" />;
}

export function PowerIcon({
  power,
  size = 20,
  className = '',
}: {
  power: PowerId;
  size?: number;
  className?: string;
}) {
  const Icon = POWER_ICONS[power];
  return <Icon size={size} strokeWidth={2.1} className={className} aria-hidden="true" />;
}
