import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { resolveBackButtonAction } from './mobileConfig';

export interface NativeBridgeOptions {
  onNavigatePortal?: () => void;
}

/**
 * Checks whether an accessible modal dialog is currently open in the DOM.
 */
function hasVisibleModalDialog(): boolean {
  const dialogs = document.querySelectorAll('[role="dialog"], dialog[open]');
  for (const el of dialogs) {
    if (el instanceof HTMLElement) {
      const style = window.getComputedStyle(el);
      if (style.display !== 'none' && style.visibility !== 'hidden' && el.getClientRects().length > 0) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Closes the topmost modal/dialog via Escape key or explicit close button.
 */
function tryCloseActiveModal(): boolean {
  const closeBtn = document.querySelector(
    '[role="dialog"] button[aria-label*="إغلاق"], [role="dialog"] button[aria-label*="Close"], [data-close-modal]'
  );
  if (closeBtn instanceof HTMLButtonElement) {
    closeBtn.click();
    return true;
  }
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  return true;
}

/**
 * Initializes native Capacitor plugins (StatusBar, SplashScreen, hardware Back Button)
 * only when running inside the compiled Android / iOS shell. Safe no-op on web.
 */
export function initNativeBridge(options: NativeBridgeOptions = {}): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  let disposed = false;
  let removeBackListener: (() => Promise<void>) | null = null;

  void StatusBar.setBackgroundColor({ color: '#0f766e' }).catch(() => {
    // Ignore on platforms that disallow programmatic status bar color
  });
  void StatusBar.setStyle({ style: Style.Light }).catch(() => {
    // Ignore unsupported platform calls
  });
  void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => {
    // Ignore if splash screen already hidden
  });

  void App.addListener('backButton', ({ canGoBack }) => {
    if (disposed) return;

    const action = resolveBackButtonAction({
      hash: window.location.hash,
      search: window.location.search,
      historyLength: canGoBack ? Math.max(window.history.length, 2) : window.history.length,
      hasOpenDialog: hasVisibleModalDialog(),
    });

    if (action === 'close-dialog') {
      tryCloseActiveModal();
      return;
    }
    if (action === 'history-back') {
      window.history.back();
      return;
    }
    if (action === 'go-portal') {
      if (options.onNavigatePortal) {
        options.onNavigatePortal();
      } else {
        window.location.hash = '#/portal';
      }
      return;
    }
    void App.exitApp();
  }).then((listener) => {
    if (disposed) {
      void listener.remove();
    } else {
      removeBackListener = () => listener.remove();
    }
  });

  return () => {
    disposed = true;
    if (removeBackListener) {
      void removeBackListener();
      removeBackListener = null;
    }
  };
}
