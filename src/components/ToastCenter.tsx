import React, { useEffect, useState } from 'react';
import {
  subscribeSaveFeedback,
  type SaveFeedbackEvent,
} from '../utils/feedbackBus';

export const ToastCenter: React.FC = () => {
  const [toasts, setToasts] = useState<SaveFeedbackEvent[]>([]);

  useEffect(() => {
    const timers = new Map<string, number>();

    const unsubscribe = subscribeSaveFeedback((event) => {
      setToasts((prev) => {
        // Collapse identical back-to-back messages (e.g. rapid numeric grade edits)
        const filtered = prev.filter(
          (t) => !(t.type === event.type && t.message === event.message)
        );
        return [event, ...filtered].slice(0, 3);
      });

      const timerId = window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== event.id));
        timers.delete(event.id);
      }, 4500);
      timers.set(event.id, timerId);
    });

    return () => {
      unsubscribe();
      for (const timerId of timers.values()) {
        window.clearTimeout(timerId);
      }
      timers.clear();
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex flex-col gap-2 w-[calc(100vw-2rem)] max-w-sm pointer-events-none no-print"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success';
        return (
          <div
            key={toast.id}
            role={isSuccess ? 'status' : 'alert'}
            className={`pointer-events-auto rounded-lg border shadow-lg px-4 py-3 flex items-start justify-between gap-3 transition-opacity ${
              isSuccess
                ? 'bg-light-surface-container-lowest border-light-secondary text-light-on-surface'
                : 'bg-error-container border-error text-on-error-container'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                className={`material-symbols-outlined text-title-lg shrink-0 ${
                  isSuccess ? 'text-light-secondary' : 'text-error'
                }`}
                aria-hidden="true"
              >
                {isSuccess ? 'check_circle' : 'error'}
              </span>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-title text-title-sm">{toast.title}</span>
                <p className="font-body text-body-sm break-words">{toast.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              aria-label="إغلاق الإشعار"
              className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
};
