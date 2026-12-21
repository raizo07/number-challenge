import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Gem,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  EXPLAINER_STEPS,
  PLACEMENT_EXAMPLE,
  type ExplainerStepId,
} from '../learn/explainer';
import { PowerIcon, TrapIcon } from './GameIcons';

function FlowArrow({ label, direction = 'right' }: { label?: string; direction?: 'right' | 'left' | 'down' }) {
  return (
    <span className={`explain-arrow explain-arrow--${direction}`} aria-hidden="true">
      <svg viewBox="0 0 84 22" preserveAspectRatio="none">
        <path className="explain-arrow__line" d="M3 11 H76" />
        <path className="explain-arrow__head" d="M67 4 L78 11 L67 18" />
      </svg>
      {label && <em>{label}</em>}
    </span>
  );
}

function MiniSlot({
  value,
  state,
  trap,
  label,
}: {
  value?: number | null;
  state?: 'legal' | 'blocked' | 'filled' | 'empty';
  trap?: 'bomb' | 'magnet';
  label?: string;
}) {
  return (
    <span className={`explain-slot explain-slot--${state ?? 'empty'} ${trap ? `explain-slot--${trap}` : ''}`}>
      {value !== null && value !== undefined ? <strong>{value}</strong> : <small>empty</small>}
      {trap && <span className="explain-slot__trap"><TrapIcon trap={trap} size={12} /></span>}
      {state === 'blocked' && <span className="explain-slot__x"><X size={13} /></span>}
      {label && <em>{label}</em>}
    </span>
  );
}

function ReadVisual() {
  return (
    <div className="explain-visual explain-visual--read">
      <div className="explain-card explain-card--current">
        <span>PLACE NOW</span>
        <strong>487</strong>
        <small>current draw</small>
      </div>
      <FlowArrow label="peek" />
      <div className="explain-card explain-card--next">
        <span>UP NEXT</span>
        <strong>92</strong>
        <small>one card ahead</small>
      </div>
    </div>
  );
}

function PlaceVisual() {
  const { current, slots, legal, invalid } = PLACEMENT_EXAMPLE;
  return (
    <div className="explain-visual explain-visual--place">
      <div className="explain-axis">
        <span><ArrowLeft size={15} /> LOW</span>
        <span className="explain-axis__rule">ASCENDING ORDER</span>
        <span>HIGH <ArrowRight size={15} /></span>
      </div>
      <div className="explain-current-pill">CURRENT <strong>{current}</strong></div>
      <div className="explain-slot-row explain-slot-row--six">
        {slots.map((value, index) => (
          <MiniSlot
            key={index}
            value={value}
            state={legal.includes(index) ? 'legal' : invalid.includes(index) ? 'blocked' : undefined}
            label={legal.includes(index) ? 'legal' : invalid.includes(index) ? 'too small' : undefined}
          />
        ))}
      </div>
      <div className="explain-arrow-row" aria-hidden="true">
        {slots.map((_, index) => (
          <span key={index} className={`explain-arrow-cell ${legal.includes(index) ? 'is-legal' : ''} ${invalid.includes(index) ? 'is-blocked' : ''}`}>
            {legal.includes(index) ? <ArrowDown size={19} /> : invalid.includes(index) ? <X size={15} /> : null}
          </span>
        ))}
      </div>
      <div className="explain-checks">
        <span className="explain-check explain-check--yes"><Check size={14} /> 88 fits between 67 and 246</span>
        <span className="explain-check explain-check--no"><X size={14} /> 88 can’t go after 246</span>
      </div>
      <div className="explain-equal">
        <span className="explain-equal__pair"><b>400</b><ArrowRight size={14} /><b>400</b></span>
        <span><Check size={13} /> Equal neighbours are allowed</span>
      </div>
    </div>
  );
}

function ResolveVisual() {
  return (
    <div className="explain-visual explain-visual--resolve">
      <div className="explain-resolve-label"><span className="explain-trap-chip"><TrapIcon trap="bomb" size={14} /> BOMB ARMED</span></div>
      <div className="explain-slot-row explain-slot-row--five">
        <MiniSlot value={67} state="filled" label="reroll" />
        <MiniSlot value={131} state="filled" trap="bomb" />
        <MiniSlot value={246} state="filled" label="reroll" />
        <MiniSlot state="empty" />
        <MiniSlot state="empty" />
      </div>
      <div className="explain-arrow-pair" aria-hidden="true">
        <FlowArrow direction="left" label="neighbour" />
        <FlowArrow direction="right" label="neighbour" />
      </div>
      <div className="explain-chain">
        <span>PLACE</span><ArrowRight size={14} /><span>TRIGGER</span><ArrowRight size={14} /><span>CHAIN?</span>
      </div>
      <p className="explain-caption"><ShieldCheck size={13} /> Trap effects always preserve ascending order. One activation per trap.</p>
    </div>
  );
}

function BankVisual() {
  return (
    <div className="explain-visual explain-visual--bank">
      <div className="explain-gem-track">
        {[6, 12, 16].map((value, index) => (
          <div className={`explain-gem ${index === 0 ? 'is-open' : ''}`} key={value}>
            <span><Gem size={15} /></span>
            <strong>{value}</strong>
            <small>filled</small>
          </div>
        ))}
        <span className="explain-gem-track__line" />
      </div>
      <div className="explain-draw-pair">
        <div className="explain-power-card power-tone--mint">
          <PowerIcon power="reroll" size={22} />
          <span>Reroll</span>
        </div>
        <span className="explain-or">OR</span>
        <div className="explain-power-card power-tone--violet">
          <PowerIcon power="mirror" size={22} />
          <span>Mirror</span>
        </div>
      </div>
      <div className="explain-bank-arrow"><ArrowDown size={20} /><span>bank one</span></div>
      <div className="explain-bank-card">
        <span className="explain-bank-card__icon"><Gem size={19} /></span>
        <span><strong>3 slots max</strong><small>one use each</small></span>
        <span className="explain-bank-card__ok"><Check size={14} /> BANKED</span>
      </div>
    </div>
  );
}

function LockVisual() {
  return (
    <div className="explain-visual explain-visual--lock">
      <div className="explain-lock-head">
        <span className="explain-lock-tag"><X size={14} /> NO LEGAL SLOT</span>
        <span className="explain-lock-number">CURRENT <strong>1</strong></span>
      </div>
      <div className="explain-slot-row explain-slot-row--four">
        <MiniSlot value={517} state="filled" />
        <MiniSlot value={545} state="filled" />
        <MiniSlot state="blocked" label="too low" />
        <MiniSlot value={617} state="filled" />
      </div>
      <div className="explain-choice-row">
        <div className="explain-choice explain-choice--power">
          <span className="explain-choice__icon"><PowerIcon power="swap" size={20} /></span>
          <span><b>Use a power-up</b><small>change the draw, then place it</small></span>
          <ArrowRight size={18} />
        </div>
        <div className="explain-choice explain-choice--settle">
          <span className="explain-choice__icon"><Sparkles size={19} /></span>
          <span><b>No usable power?</b><small>board closes · partial reward auto-pays</small></span>
        </div>
      </div>
      <div className="explain-win-line"><span>18 / 18</span><FlowArrow label="full reward" /><Gem size={17} /><strong>FULL BOARD. FULL CLAIM.</strong></div>
    </div>
  );
}

function VisualFor({ id }: { id: ExplainerStepId }): ReactNode {
  if (id === 'read') return <ReadVisual />;
  if (id === 'place') return <PlaceVisual />;
  if (id === 'resolve') return <ResolveVisual />;
  if (id === 'bank') return <BankVisual />;
  return <LockVisual />;
}

export function HowToPlayExplainer({ onOpenRules }: { onOpenRules: () => void }) {
  const [index, setIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const step = EXPLAINER_STEPS[index];

  useEffect(() => {
    containerRef.current?.closest('.how-body')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [index]);
  const last = index === EXPLAINER_STEPS.length - 1;

  const go = (next: number) => {
    setIndex((next + EXPLAINER_STEPS.length) % EXPLAINER_STEPS.length);
  };

  return (
    <div
      className="explainer"
      ref={containerRef}
      tabIndex={0}
      role="group"
      aria-label="Interactive How to Play walkthrough"
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') {
          event.preventDefault();
          go(index + 1);
        }
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          go(index - 1);
        }
      }}
    >
      <div className="explainer__topline">
        <span className="micro-label">LEARN BY DOING</span>
        <span className="explainer__progress">{String(index + 1).padStart(2, '0')} / {String(EXPLAINER_STEPS.length).padStart(2, '0')}</span>
      </div>
      <div className="explainer__layout">
        <div className="explainer__copy" key={`${step.id}-copy`} aria-live="polite">
          <span className="explainer__eyebrow">{step.eyebrow}</span>
          <h3>{step.title}</h3>
          <p>{step.body}</p>
          <div className="explainer__tip"><Sparkles size={15} /> {step.tip}</div>
        </div>
        <div className="explainer__visual" key={`${step.id}-visual`}>
          <VisualFor id={step.id} />
        </div>
      </div>
      <div className="explainer__controls">
        <button className="explainer__nav" onClick={() => go(index - 1)} aria-label="Previous step" disabled={index === 0}>
          <ChevronLeft size={17} /> BACK
        </button>
        <div className="explainer__dots" aria-label="Explainer steps">
          {EXPLAINER_STEPS.map((item, dotIndex) => (
            <button
              key={item.id}
              className={dotIndex === index ? 'is-active' : ''}
              onClick={() => go(dotIndex)}
              aria-label={`Go to step ${dotIndex + 1}: ${item.title}`}
              aria-current={dotIndex === index ? 'step' : undefined}
            />
          ))}
        </div>
        {last ? (
          <button className="explainer__nav explainer__nav--rules" onClick={onOpenRules}>
            READ FULL RULES <ChevronRight size={17} />
          </button>
        ) : (
          <button className="explainer__nav explainer__nav--next" onClick={() => go(index + 1)}>
            NEXT <ChevronRight size={17} />
          </button>
        )}
      </div>
    </div>
  );
}
