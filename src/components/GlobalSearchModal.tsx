import React, { useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { searchAcrossSpace } from '../utils/spaceLogic';

export function GlobalSearchModal() {
  const { searchOpen, setSearchOpen, state, setView, openRooms } = useSpace();
  const [query, setQuery] = useState('');

  if (!searchOpen) return null;

  const hits = searchAcrossSpace(
    {
      tasks: state.tasks,
      events: state.events,
      goals: state.goals,
      expenses: state.expenses,
      memories: state.memories,
    },
    query
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start justify-center pt-16 p-4"
      onClick={() => setSearchOpen(false)}
    >
      <div
        className="surface-card max-w-xl w-full overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-5 py-4 border-b" style={{ borderColor: 'var(--line)' }}>
          <Search className="w-5 h-5 shrink-0" style={{ color: 'var(--mut)' }} />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks, calendar, money, memories, or jump to Music Room…"
            className="flex-1 bg-transparent text-base outline-none"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label="Close search"
            className="w-8 h-8 rounded-full grid place-items-center"
            style={{ background: 'var(--hero)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 max-h-[60vh] overflow-y-auto space-y-1">
          {!query.trim() ? (
            <div className="p-2 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider px-2" style={{ color: 'var(--mut)' }}>
                Quick jump
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    openRooms('music');
                    setSearchOpen(false);
                  }}
                  className="px-4 py-3 rounded-2xl text-left text-sm font-bold"
                  style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                >
                  ♫ Music Room
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openRooms('study');
                    setSearchOpen(false);
                  }}
                  className="px-4 py-3 rounded-2xl text-left text-sm font-bold"
                  style={{ background: 'var(--hero)', color: 'var(--acc)' }}
                >
                  ⏱ Study Room
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView('money');
                    setSearchOpen(false);
                  }}
                  className="px-4 py-3 rounded-2xl text-left text-sm font-bold"
                  style={{ background: 'var(--side)' }}
                >
                  💎 Shared Money
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView('memories');
                    setSearchOpen(false);
                  }}
                  className="px-4 py-3 rounded-2xl text-left text-sm font-bold"
                  style={{ background: 'var(--side)' }}
                >
                  ♥ Memories
                </button>
              </div>
            </div>
          ) : hits.length === 0 ? (
            <p className="p-6 text-center text-sm" style={{ color: 'var(--mut)' }}>
              No matches found for “{query}”.
            </p>
          ) : (
            hits.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={() => {
                  setView(hit.section);
                  setSearchOpen(false);
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl text-left hover:bg-[var(--hero)] transition-colors"
              >
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">{hit.title}</p>
                  <p className="text-xs truncate" style={{ color: 'var(--mut)' }}>
                    {hit.section} · {hit.subtitle}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 shrink-0" style={{ color: 'var(--acc)' }} />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
