import React, { useState } from 'react';
import { Sparkles, Gift, Phone, X, Copy, Check, ArrowRight } from 'lucide-react';

// Pure frontend toggle for the New Year Greetings & Offer Banner
export const SHOW_NEW_YEAR_OFFER = true;
const OFFER_PHONE = '7022477479';
const BONUS_AMOUNT = '₹15,000';

function NewYearOfferBanner({ variant = 'banner', isOpen = true, onClose }) {
  const [copied, setCopied] = useState(false);

  if (!SHOW_NEW_YEAR_OFFER || !isOpen) return null;

  const handleCopy = () => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(OFFER_PHONE).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (variant === 'modal') {
    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-sm animate-in fade-in duration-200 no-print">
        <div className="relative w-full max-w-xl rounded-3xl overflow-hidden shadow-2xl bg-white border-2 border-amber-200 animate-in zoom-in-95 duration-200">
          {/* Light Celebratory Header */}
          <div className="relative bg-gradient-to-br from-amber-50 via-orange-50/70 to-emerald-50 border-b border-amber-200/70 px-8 pt-9 pb-7 text-center overflow-hidden">
            <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full bg-amber-200/40 blur-2xl pointer-events-none" />
            <div className="absolute -bottom-12 -left-12 w-40 h-40 rounded-full bg-emerald-200/40 blur-2xl pointer-events-none" />

            <button
              type="button"
              onClick={onClose}
              aria-label="Close New Year Greeting"
              className="absolute top-4 right-4 p-2 rounded-full bg-white/80 hover:bg-white text-slate-500 hover:text-slate-800 border border-slate-200/70 transition-colors"
            >
              <X size={18} />
            </button>

            <div className="relative space-y-2.5">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-100 border border-amber-300 text-amber-800 text-xs font-extrabold uppercase tracking-widest shadow-sm">
                <Sparkles size={14} className="text-amber-600" />
                Season&apos;s Greetings
                <Sparkles size={14} className="text-amber-600" />
              </div>

              <h2 className="text-3xl sm:text-4xl font-black tracking-tight bg-gradient-to-r from-amber-600 via-orange-500 to-emerald-600 bg-clip-text text-transparent pt-1">
                HAPPY NEW YEAR 2027!
              </h2>

              <p className="text-sm text-slate-600 font-semibold max-w-md mx-auto">
                Wishing you a joyful, prosperous &amp; successful year ahead with Garuda Transport ERP.
              </p>
            </div>
          </div>

          {/* Clean Light Body */}
          <div className="p-7 sm:p-8 space-y-5 bg-white">
            {/* Offer Highlight */}
            <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-yellow-50 border-2 border-amber-200 p-5 text-center space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-amber-800 text-xs font-black uppercase tracking-widest">
                <Gift size={16} className="text-amber-600" />
                New Year Reference Bonus Offer
              </div>
              <div className="text-4xl font-black text-emerald-700 tracking-tight">
                {BONUS_AMOUNT}
              </div>
              <p className="text-xs sm:text-sm text-slate-600 font-semibold">
                Refer a new transport partner and earn a <span className="font-black text-amber-700">{BONUS_AMOUNT}</span> reference bonus.
              </p>
            </div>

            {/* Contact Row */}
            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-center sm:text-left">
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-700">
                  To Avail Offer, Contact
                </p>
                <p className="text-xl font-black tracking-wide text-slate-800 flex items-center justify-center sm:justify-start gap-2 mt-0.5">
                  <Phone size={18} className="text-emerald-600" />
                  {OFFER_PHONE}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-3.5 py-2 rounded-xl bg-white border border-emerald-200 hover:bg-emerald-100/60 text-slate-700 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors"
                >
                  {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <a
                  href={`tel:${OFFER_PHONE}`}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-colors"
                >
                  <Phone size={14} /> Call Now
                </a>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-sm transition-all"
            >
              Continue to Dashboard <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative rounded-2xl overflow-hidden bg-gradient-to-r from-amber-50 via-white to-emerald-50 text-slate-800 shadow-sm border border-amber-200 px-5 py-3.5 no-print">
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss banner"
          className="absolute top-2.5 right-2.5 z-10 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-amber-100/70 transition-colors"
        >
          <X size={16} />
        </button>
      )}

      <div className="relative flex flex-wrap items-center justify-between gap-4 pr-7">
        {/* Left: Compact Highlighted Greeting */}
        <div className="flex items-center gap-3.5">
          <div className="p-2.5 rounded-xl bg-amber-100 border border-amber-300 text-amber-600 flex-shrink-0">
            <Sparkles size={22} />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black tracking-tight bg-gradient-to-r from-amber-600 via-orange-500 to-emerald-600 bg-clip-text text-transparent leading-snug">
              HAPPY NEW YEAR 2027!
            </h2>
            <p className="text-xs text-slate-600 font-semibold">
              Wishing you a joyful &amp; prosperous year ahead!
            </p>
          </div>
        </div>

        {/* Right Group: Offer + Contact */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5 bg-amber-100/75 border border-amber-300 rounded-xl px-3.5 py-2">
            <Gift size={18} className="text-amber-600 flex-shrink-0" />
            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
                Reference Bonus:
              </span>
              <span className="text-base sm:text-lg font-black text-emerald-700">
                {BONUS_AMOUNT}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                Contact:
              </span>
              <span className="text-sm sm:text-base font-black tracking-wide text-slate-800">
                {OFFER_PHONE}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              title="Copy Phone Number"
              className="p-1.5 rounded-lg bg-white border border-emerald-200 hover:bg-emerald-100 text-slate-700 transition-colors"
            >
              {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
            </button>
            <a
              href={`tel:${OFFER_PHONE}`}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm transition-colors"
            >
              <Phone size={13} /> Call
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export default NewYearOfferBanner;
