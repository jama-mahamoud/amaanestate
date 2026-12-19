import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, X } from 'lucide-react';
import {
  CookieConsentChoice,
  GOOGLE_CMP_STATE_EVENT,
  OPEN_COOKIE_PREFERENCES_EVENT,
  getStoredCookieConsent,
  installClarityConsentGuard,
  isGoogleCmpManagingRegion,
  registerGoogleCmpConsentListener,
  saveCookieConsentChoice,
} from '../../lib/consentMode';

export default function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [currentChoice, setCurrentChoice] = useState<CookieConsentChoice | null>(null);
  const [googleCmpManaged, setGoogleCmpManaged] = useState(false);

  useEffect(() => {
    installClarityConsentGuard();
    registerGoogleCmpConsentListener();

    const cmpActive = isGoogleCmpManagingRegion();
    setGoogleCmpManaged(cmpActive);

    const existing = getStoredCookieConsent();
    setCurrentChoice(existing);
    if (!existing && !cmpActive) {
      setVisible(true);
    }

    const handleOpenPreferences = () => {
      if (isGoogleCmpManagingRegion()) {
        setGoogleCmpManaged(true);
        setVisible(false);
        return;
      }
      setCurrentChoice(getStoredCookieConsent());
      setVisible(true);
    };

    const handleGoogleCmpStateChange = () => {
      const managing = isGoogleCmpManagingRegion();
      setGoogleCmpManaged(managing);
      if (managing) {
        setVisible(false);
      }
    };

    window.addEventListener(OPEN_COOKIE_PREFERENCES_EVENT, handleOpenPreferences);
    window.addEventListener(GOOGLE_CMP_STATE_EVENT, handleGoogleCmpStateChange);
    return () => {
      window.removeEventListener(OPEN_COOKIE_PREFERENCES_EVENT, handleOpenPreferences);
      window.removeEventListener(GOOGLE_CMP_STATE_EVENT, handleGoogleCmpStateChange);
    };
  }, []);

  if (googleCmpManaged || !visible) return null;

  const handleSelect = (choice: CookieConsentChoice) => {
    saveCookieConsentChoice(choice);
    setCurrentChoice(choice);
    setVisible(false);
  };

  return (
    <aside
      aria-label="Cookie and privacy preferences"
      className="fixed bottom-3 left-3 right-3 sm:bottom-5 sm:left-5 sm:right-auto sm:max-w-lg z-50 bg-white border border-[#D6CEBE] rounded-md shadow-[0_16px_40px_-12px_rgba(20,20,19,0.22)] p-4 sm:p-5 text-[#141413]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1E3A5F]">
          <ShieldCheck size={16} className="text-[#8C4A27] shrink-0" aria-hidden="true" />
          <span>Cookie &amp; Privacy Preferences</span>
        </div>
        {currentChoice && (
          <button
            type="button"
            onClick={() => setVisible(false)}
            aria-label="Dismiss cookie preferences"
            className="p-1 text-[#5C5A55] hover:text-[#141413] rounded cursor-pointer"
          >
            <X size={16} />
          </button>
        )}
      </div>

      <p className="mt-2.5 text-xs sm:text-[13px] text-[#4A4843] leading-relaxed">
        AmaanEstate uses essential browser storage for navigation and session security, alongside optional analytics (Google Analytics 4 and Microsoft Clarity) and Google advertising measurement where permitted.{' '}
        <Link to="/cookie-policy" className="font-semibold text-[#1E3A5F] underline hover:text-[#8C4A27]">
          Read Cookie Policy
        </Link>
        .
      </p>

      {currentChoice && (
        <p className="mt-2 text-[11px] font-medium text-[#5C5A55]">
          Current preference:{' '}
          <strong className="text-[#141413]">
            {currentChoice === 'all' ? 'Accept All Cookies' : 'Essential Only'}
          </strong>
        </p>
      )}

      <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <button
          type="button"
          aria-pressed={currentChoice === 'all'}
          onClick={() => handleSelect('all')}
          className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded transition-colors cursor-pointer ${
            currentChoice === 'all'
              ? 'bg-[#141413] text-white ring-2 ring-[#1E3A5F]'
              : 'bg-[#1E3A5F] hover:bg-[#141413] text-white'
          }`}
        >
          Accept All Cookies
        </button>
        <button
          type="button"
          aria-pressed={currentChoice === 'essential'}
          onClick={() => handleSelect('essential')}
          className={`min-h-[40px] px-4 py-2 text-xs font-semibold rounded transition-colors cursor-pointer border ${
            currentChoice === 'essential'
              ? 'bg-[#EBE6DF] text-[#141413] border-[#1E3A5F] ring-1 ring-[#1E3A5F]'
              : 'bg-[#FAF8F5] hover:bg-[#EBE6DF] text-[#141413] border-[#D6CEBE]'
          }`}
        >
          Essential Only
        </button>
      </div>
    </aside>
  );
}
