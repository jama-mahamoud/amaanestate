import React from 'react';
import BrandLogo from '../layout/BrandLogo';

interface AdminLoadingShellProps {
  statusMessage?: string;
}

const SIDEBAR_SKELETON_ROWS = [
  'w-24',
  'w-28',
  'w-20',
  'w-32',
  'w-24',
  'w-16',
  'w-20',
  'w-28',
  'w-32',
  'w-28',
  'w-28',
  'w-32',
];

export default function AdminLoadingShell({
  statusMessage = 'Initializing Editorial CMS…',
}: AdminLoadingShellProps) {
  return (
    <div
      aria-busy="true"
      aria-label={statusMessage}
      className="min-h-screen bg-[#FAF8F5] text-[#141413] flex"
    >
      {/* Desktop Sidebar Skeleton (matches AdminDashboardPage w-64 aside) */}
      <aside className="hidden lg:flex flex-col bg-white border-r border-[#E5E0D8] shrink-0 w-64">
        <div className="px-4 py-5 border-b border-[#E5E0D8] flex items-center justify-between">
          <div className="min-w-0">
            <div className="inline-block">
              <BrandLogo variant="admin" />
            </div>
            <p className="text-[11px] uppercase tracking-widest text-[#8C4A27] font-semibold mt-1">
              Editorial CMS
            </p>
          </div>
          <div className="w-7 h-7 rounded bg-[#F5F2EC]" aria-hidden="true" />
        </div>

        <nav
          aria-label="Editorial CMS loading navigation"
          className="p-2.5 space-y-1 flex-1 overflow-hidden"
        >
          {SIDEBAR_SKELETON_ROWS.map((widthClass, index) => (
            <div
              key={index}
              className={`w-full flex items-center gap-2.5 px-3 min-h-[42px] py-2.5 rounded ${
                index === 0 ? 'bg-[#1E3A5F]' : ''
              }`}
            >
              <span
                className={`w-4 h-4 rounded-sm shrink-0 ${
                  index === 0 ? 'bg-white/30' : 'bg-[#EAE5DC] animate-pulse'
                }`}
              />
              <span
                className={`h-3 rounded ${widthClass} ${
                  index === 0 ? 'bg-white/80' : 'bg-[#EFECE6] animate-pulse'
                }`}
              />
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[#E5E0D8]">
          <div className="w-full h-9 rounded bg-[#EFECE6] animate-pulse" />
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (matches AdminDashboardPage sticky header) */}
        <header className="bg-white border-b border-[#E5E0D8] px-3 sm:px-6 py-2.5 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div
              className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded bg-[#FAF8F5] border border-[#E5E0D8]"
              aria-hidden="true"
            >
              <span className="w-4 h-3 border-y-2 border-[#5C5A55]/40 block" />
            </div>
            <div className="text-xs sm:text-sm text-[#5C5A55] truncate">
              <span className="hidden sm:inline">AMAAN ESTATE CMS / </span>
              <strong className="text-[#141413] font-semibold">Overview</strong>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <span className="text-xs font-medium text-[#5C5A55] whitespace-nowrap">
              {statusMessage}
            </span>
            <div className="w-7 h-7 rounded-full bg-[#EBE6DF] animate-pulse shrink-0" />
          </div>
        </header>

        {/* Body */}
        <main className="p-3.5 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto space-y-6">
          <div className="bg-white border border-[#E5E0D8] rounded p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <p className="text-xs uppercase tracking-widest font-semibold text-[#8C4A27]">
                Editorial Operations
              </p>
              <h1 className="text-xl sm:text-2xl font-serif font-semibold text-[#141413]">
                AMAAN ESTATE Publishing Overview
              </h1>
              <p className="text-sm text-[#5C5A55]">{statusMessage}</p>
            </div>
            <div className="h-[44px] w-full sm:w-44 rounded bg-[#1E3A5F]/15 animate-pulse shrink-0" />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white border border-[#E5E0D8] rounded p-3.5 sm:p-5 h-[92px] sm:h-[104px] space-y-3"
              >
                <div className="h-3 w-24 rounded bg-[#EFECE6] animate-pulse" />
                <div className="h-7 w-14 rounded bg-[#E7E2D8] animate-pulse" />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            <div className="bg-white border border-[#E5E0D8] rounded p-5 h-64 animate-pulse" />
            <div className="bg-white border border-[#E5E0D8] rounded p-5 h-64 animate-pulse" />
          </div>
        </main>
      </div>
    </div>
  );
}
