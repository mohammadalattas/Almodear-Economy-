import { useEffect, useState } from 'react';
import { Languages, X } from 'lucide-react';
import { GOOGLE_TRANSLATE_LANGUAGES } from '../data/catalog';

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: {
      translate?: {
        TranslateElement: new (
          options: { pageLanguage: string; autoDisplay: boolean },
          elementId: string
        ) => unknown;
      };
    };
  }
}

function setGoogTransCookie(langCode: string) {
  const value = langCode === 'en' ? '' : `/en/${langCode}`;
  document.cookie = `googtrans=${value}; path=/`;
  const hostname = window.location.hostname;
  if (hostname && hostname !== 'localhost') {
    document.cookie = `googtrans=${value}; path=/; domain=${hostname}`;
  }
}

export function LanguageSelector() {
  const [selectedLang, setSelectedLang] = useState<string>(() => {
    const match = document.cookie.match(/googtrans=\/en\/([^;]+)/);
    return match?.[1] || 'en';
  });
  const [translateReady, setTranslateReady] = useState(false);

  useEffect(() => {
    window.googleTranslateElementInit = () => {
      if (window.google?.translate?.TranslateElement) {
        new window.google.translate.TranslateElement(
          { pageLanguage: 'en', autoDisplay: false },
          'google_translate_element'
        );
        setTranslateReady(true);
      }
    };

    const existingScript = document.querySelector('script[src*="translate.google.com/translate_a/element.js"]');
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      script.async = true;
      document.body.appendChild(script);
    } else if (window.google?.translate?.TranslateElement) {
      setTranslateReady(true);
    }
  }, []);

  const applyLanguage = (code: string) => {
    setSelectedLang(code);
    setGoogTransCookie(code);

    const combo = document.querySelector<HTMLSelectElement>('select.goog-te-combo');
    if (combo) {
      combo.value = code;
      combo.dispatchEvent(new Event('change'));
    } else if (code !== 'en' || translateReady) {
      // Fallback: reload only if widget hasn't mounted combo yet
      const bannerFrame = document.querySelector<HTMLIFrameElement>('iframe.goog-te-banner-frame');
      if (bannerFrame?.contentDocument) {
        const restoreBtn = bannerFrame.contentDocument.querySelector<HTMLElement>('.goog-close-link');
        restoreBtn?.click();
      }
    }
  };

  const resetToDefaultEnglish = () => {
    setSelectedLang('en');
    setGoogTransCookie('en');

    // Attempt Google Translate restore first
    const combo = document.querySelector<HTMLSelectElement>('select.goog-te-combo');
    if (combo) {
      combo.value = 'en';
      combo.dispatchEvent(new Event('change'));
    }
    const bannerFrame = document.querySelector<HTMLIFrameElement>('iframe.goog-te-banner-frame');
    const restoreBtn = bannerFrame?.contentDocument?.querySelector<HTMLButtonElement>('#\\:1\\.restore');
    if (restoreBtn) {
      restoreBtn.click();
    }
    document.documentElement.lang = 'en';
    document.documentElement.classList.remove('translated-ltr', 'translated-rtl');
  };

  return (
    <div className="flex items-center gap-1.5 shrink-0 notranslate" translate="no">
      <div className="relative flex items-center gold-container rounded-lg px-2.5 py-1.5 text-xs font-medium">
        <Languages className="w-3.5 h-3.5 mr-1.5 shrink-0 text-[#8a681c]" aria-hidden="true" />
        <label htmlFor="almodear-lang-select" className="sr-only">
          Translate page language
        </label>
        <select
          id="almodear-lang-select"
          value={selectedLang}
          onChange={(e) => applyLanguage(e.target.value)}
          className="bg-transparent text-[#1a1610] dark:text-[#f6f6f7] text-xs font-medium focus:outline-none cursor-pointer pr-1 max-w-[130px] truncate"
          title="Google Page Translator Language"
        >
          {GOOGLE_TRANSLATE_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code} className="bg-white dark:bg-[#1e1f22] text-[#111111] dark:text-[#f6f6f7]">
              {lang.name} — {lang.native}
            </option>
          ))}
        </select>
      </div>

      {selectedLang !== 'en' && (
        <button
          type="button"
          onClick={resetToDefaultEnglish}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold gold-accent-btn transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Cancel translation and return to English"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          <span>English</span>
        </button>
      )}
    </div>
  );
}
