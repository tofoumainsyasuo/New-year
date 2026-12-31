import React, { useEffect, useRef, useState } from 'react';
import { useCapsuleConfig } from '../context/CapsuleConfigContext';
import type { BucketItem, Identity } from '../types';
import { getPlantStageFromProgress } from '../utils/skyMath';
import { GrowingPlantSvg } from './OurSkyMotifs';
import { soundEngine } from '../utils/soundEngine';

interface BucketListChapterProps {
  items: BucketItem[];
  identity: Identity | null;
  onToggleItem: (item: BucketItem) => void;
  onAddItem: (text: string, addedBy: Identity) => void;
  onDeleteItem: (id: string) => void;
  onRequireIdentity: () => void;
  onBurst: (x: number, y: number, color: string, count?: number) => void;
}

type FilterMode = 'all' | 'todo' | 'done' | 'A' | 'B';

const STAGE_CAPTIONS = [
  'seed',
  'sprout',
  'leaves',
  'bud',
  'bloom',
] as const;

export const BucketListChapter: React.FC<BucketListChapterProps> = ({
  items,
  identity,
  onToggleItem,
  onAddItem,
  onDeleteItem,
  onRequireIdentity,
  onBurst,
}) => {
  const { config, nameFor } = useCapsuleConfig();
  const [filter, setFilter] = useState<FilterMode>('all');
  const [draft, setDraft] = useState('');
  const [formError, setFormError] = useState('');
  const [stageUpPulse, setStageUpPulse] = useState(false);

  const doneCount = items.filter((i) => i.done).length;
  const totalCount = items.length;
  const countA = items.filter((i) => i.addedBy === 'A').length;
  const countB = items.filter((i) => i.addedBy === 'B').length;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const plantStage = getPlantStageFromProgress(doneCount, totalCount);
  const prevStageRef = useRef(plantStage);
  const plantBoxRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const submitBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (plantStage > prevStageRef.current) {
      setStageUpPulse(true);

      if (plantBoxRef.current) {
        const rect = plantBoxRef.current.getBoundingClientRect();
        onBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, '#f0c169', 16);
      }

      const pulseTimer = window.setTimeout(() => setStageUpPulse(false), 760);
      prevStageRef.current = plantStage;
      return () => {
        window.clearTimeout(pulseTimer);
      };
    }
    prevStageRef.current = plantStage;
  }, [plantStage, onBurst]);

  const filteredItems = items.filter((item) => {
    if (filter === 'todo') return !item.done;
    if (filter === 'done') return item.done;
    if (filter === 'A') return item.addedBy === 'A';
    if (filter === 'B') return item.addedBy === 'B';
    return true;
  });

  const handleToggle = (item: BucketItem, e: React.MouseEvent<HTMLButtonElement>) => {
    const nextDone = !item.done;
    soundEngine.playBucketTick(nextDone);
    if (nextDone) {
      const rect = e.currentTarget.getBoundingClientRect();
      const color = item.addedBy === 'B' ? '#dd8291' : '#f0c169';
      onBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, color, 20);
    }
    onToggleItem(item);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!identity) {
      onRequireIdentity();
      return;
    }
    const trimmed = draft.trim();
    if (!trimmed) {
      setFormError('Write a 2027 wish or goal first.');
      return;
    }
    setFormError('');
    if (submitBtnRef.current) {
      const rect = submitBtnRef.current.getBoundingClientRect();
      onBurst(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
        identity === 'B' ? '#dd8291' : '#f0c169',
        18
      );
    }
    onAddItem(trimmed, identity);
    setDraft('');
    soundEngine.playChime();
  };

  const focusComposer = () => {
    composerInputRef.current?.focus();
    composerInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const activeColor = identity === 'B' ? '#dd8291' : '#f0c169';

  return (
    <main
      data-testid="chapter-bucketlist"
      className="relative z-10 mx-auto w-full max-w-2xl px-4 pt-24 pb-36 sm:px-8 sm:pt-24"
    >
      {/* Header */}
      <header className="text-center animate-stage-enter">
        <div className="font-mono-meta text-[11px] uppercase tracking-[0.24em] text-[#f0c169]/85">
          chapter 2 · shared garden &amp; wishes
        </div>
        <h1 className="mt-3 font-serif-display text-3xl sm:text-5xl font-medium leading-tight text-[#f5f2fb]">
          2027 <span className="italic font-semibold text-[#f0c169]">wishes &amp; plans</span>.
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm sm:text-[15px] leading-relaxed text-[#f5f2fb]/60">
          Add your own wishes for 2027 anytime — everything syncs live between both of your skies and grows our plant toward bloom.
        </p>
      </header>

      {/* Architectural Progress Header with Sculptural OurSky SVG Plant */}
      <section className="mt-7 glass-card rounded-2xl p-5 sm:p-6 animate-stage-enter">
        <div className="flex items-center gap-5">
          <div
            ref={plantBoxRef}
            className="relative flex h-24 w-20 shrink-0 items-center justify-center rounded-xl border border-[#f5f2fb]/10 bg-[#080614]/60"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 bottom-3.5 h-[1px] bg-[#f5f2fb]/10"
            />
            <GrowingPlantSvg
              stage={plantStage}
              color={activeColor}
              stageUp={stageUpPulse}
              className="relative z-10 h-20 w-16"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono-meta text-[10px] uppercase tracking-[0.2em] text-[#f5f2fb]/48">
                stage 0{plantStage + 1} · {STAGE_CAPTIONS[plantStage]}
              </div>
              <div className="font-mono-meta text-[10px] tracking-[0.06em] text-[#f5f2fb]/45">
                <span className="text-[#f0c169]">{config.couple.nameA} {countA}</span>
                <span className="mx-1.5">&middot;</span>
                <span className="text-[#dd8291]">{config.couple.nameB} {countB}</span>
              </div>
            </div>

            <div
              data-testid="bucket-progress-count"
              className="mt-1.5 font-serif-display text-2xl sm:text-3xl font-medium text-[#f5f2fb] tabular-nums"
            >
              {doneCount} / {totalCount}{' '}
              <span className="italic text-lg text-[#f5f2fb]/55 font-normal">completed</span>
            </div>

            {/* Razor-sharp progress hairline */}
            <div className="mt-4 h-[3px] w-full overflow-hidden rounded-full bg-[#f5f2fb]/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#f0c169] to-[#dd8291] transition-all duration-500 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Inviting Shared Wish Prompt Card so Yuki immediately knows she can add her own */}
      <div className="mt-4 glass-card rounded-2xl px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 border-[#dd8291]/25">
        <div className="min-w-0 flex-1">
          <div className="font-mono-meta text-[10px] uppercase tracking-[0.18em] text-[#dd8291]/90">
            &#10022; room for your own 2027 wishes
          </div>
          <p className="mt-0.5 text-xs sm:text-sm text-[#f5f2fb]/65">
            Anything you add glows in {identity === 'A' ? 'gold' : 'rose'} and appears live for both of you.
          </p>
        </div>
        <button
          type="button"
          onClick={focusComposer}
          className="min-h-[38px] shrink-0 rounded-full border border-[#dd8291]/40 bg-[#dd8291]/12 px-4 py-1.5 font-mono-meta text-[10px] uppercase tracking-[0.14em] text-[#dd8291] hover:border-[#dd8291]/70 hover:bg-[#dd8291]/20 transition-colors cursor-pointer"
        >
          + Add a wish
        </button>
      </div>

      {/* Segmented Filter Controls */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="inline-flex flex-wrap rounded-xl border border-[#f5f2fb]/12 bg-[#100c26]/65 p-1 backdrop-blur-md"
          role="group"
          aria-label="Filter bucket list items"
        >
          {(
            [
              { id: 'all', label: 'all' },
              { id: 'todo', label: 'to do' },
              { id: 'done', label: 'done' },
              { id: 'A', label: config.couple.nameA },
              { id: 'B', label: config.couple.nameB },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            const accentClass =
              tab.id === 'B'
                ? 'bg-[#dd8291]/20 text-[#dd8291]'
                : 'bg-[#f0c169]/20 text-[#f0c169]';
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[34px] rounded-lg px-3 py-1 font-mono-meta text-[10px] sm:text-[11px] uppercase tracking-[0.1em] transition-colors cursor-pointer ${
                  active
                    ? accentClass
                    : 'text-[#f5f2fb]/55 hover:text-[#f5f2fb]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <span className="font-mono-meta text-[11px] text-[#f5f2fb]/45">
          {filteredItems.length} shown
        </span>
      </div>

      {/* Checklist Rows */}
      <div className="mt-4 space-y-2.5" data-testid="bucket-list-items">
        {filteredItems.length === 0 ? (
          <div className="glass-card rounded-2xl p-6 text-center font-serif-display italic text-sm text-[#f5f2fb]/55">
            {filter === 'done'
              ? 'Nothing checked off yet — tap any item when it happens.'
              : filter === 'todo'
              ? 'Everything on the list is blooming.'
              : filter === 'A' || filter === 'B'
              ? `No wishes from ${nameFor(filter)} yet — add one below.`
              : 'Plant your first 2027 wish below.'}
          </div>
        ) : (
          filteredItems.map((item) => {
            const isGold = item.addedBy === 'A';
            const dotColor = isGold ? '#f0c169' : '#dd8291';
            return (
              <div
                key={item.id}
                className={`interactive-surface glass-card flex items-center gap-3 rounded-xl px-4 py-3.5 transition-opacity duration-200 ${
                  item.done ? 'opacity-65' : ''
                }`}
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={item.done}
                  aria-label={`${item.done ? 'Uncheck' : 'Complete'} "${item.text}"`}
                  onClick={(e) => handleToggle(item, e)}
                  className="flex h-11 w-11 -ml-1.5 shrink-0 items-center justify-center rounded-xl cursor-pointer focus-visible:outline-2 focus-visible:outline-[#f0c169]"
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border transition-all duration-200 ${
                      item.done
                        ? 'border-transparent bg-[#f0c169]/18'
                        : 'border-[#f5f2fb]/24 bg-[#f5f2fb]/[0.02]'
                    }`}
                    style={
                      item.done
                        ? {
                            borderColor: dotColor,
                            backgroundColor: isGold
                              ? 'rgba(240,193,105,0.16)'
                              : 'rgba(221,130,145,0.16)',
                          }
                        : undefined
                    }
                  >
                    {item.done && (
                      <svg
                        width="11"
                        height="11"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M3.5 8.5L6.5 11.5L12.5 4.8"
                          stroke={dotColor}
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="check-stroke-animate"
                        />
                      </svg>
                    )}
                  </span>
                </button>

                <div className="min-w-0 flex-1">
                  <div
                    className={`text-sm sm:text-[15px] leading-snug transition-colors ${
                      item.done ? 'line-through text-[#f5f2fb]/42' : 'text-[#f5f2fb]'
                    }`}
                  >
                    {item.text}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono-meta text-[10px] text-[#f5f2fb]/45">
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: dotColor }}
                      aria-hidden="true"
                    />
                    <span>{nameFor(item.addedBy)}</span>
                    {item.done && item.doneAt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          done{' '}
                          {new Date(item.doneAt).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {!item.isDefault && (
                  <button
                    type="button"
                    aria-label={`Delete "${item.text}"`}
                    onClick={() => onDeleteItem(item.id)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#f5f2fb]/40 hover:bg-white/5 hover:text-[#dd8291] transition-colors cursor-pointer"
                  >
                    &times;
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Floating Glowing OurSky Composer Pill */}
      <form
        onSubmit={handleSubmit}
        className="fixed bottom-5 left-1/2 z-25 w-[min(92vw,540px)] -translate-x-1/2"
      >
        {formError && (
          <div className="mb-2 text-center font-mono-meta text-[11px] text-[#dd8291]">
            {formError}
          </div>
        )}
        <div
          className={`interactive-surface flex items-center gap-2.5 rounded-full border bg-[#100c26]/88 py-2 pr-2 pl-4 backdrop-blur-xl transition-all ${
            identity === 'B' ? 'composer-rose' : 'composer-gold'
          }`}
        >
          <span
            className={`font-mono-meta text-[10px] uppercase tracking-[0.12em] shrink-0 ${
              identity === 'B' ? 'text-[#dd8291]' : 'text-[#f0c169]'
            }`}
          >
            {identity ? nameFor(identity) : '2027'}
          </span>

          <input
            ref={composerInputRef}
            type="text"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (formError) setFormError('');
            }}
            maxLength={120}
            aria-label="Add a new 2027 bucket list wish"
            placeholder={
              identity
                ? `add a 2027 wish as ${nameFor(identity)}...`
                : 'add your own wish for 2027...'
            }
            className="min-w-0 flex-1 bg-transparent text-sm text-[#f5f2fb] placeholder:text-[#f5f2fb]/35 focus:outline-none"
          />

          <button
            ref={submitBtnRef}
            type="submit"
            aria-label="Add bucket list wish"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f5f2fb]/12 text-[#f5f2fb] hover:bg-[#f0c169] hover:text-[#05040d] transition-colors cursor-pointer"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M3 8H13M13 8L9 4M13 8L9 12"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </form>
    </main>
  );
};
