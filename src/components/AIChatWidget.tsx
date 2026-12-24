import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bot,
  ChevronDown,
  LogOut,
  MessageSquareText,
  Send,
  Sparkles,
  X,
  ArrowUpLeft,
  AlertCircle,
} from 'lucide-react';
import { apiFetch, ApiError } from '../api/client';
import type {
  AIChatAction,
  AIChatActionType,
  AIChatMessage,
  AIChatScope,
  AIChatVisitorProfile,
} from '../types';
import {
  getQuickPrompts,
  GOOGLE_GIS_CLIENT_ID,
} from '../utils/aiChatUtils';

interface AIChatWidgetProps {
  scope: AIChatScope;
  enabled: boolean;
  welcomeMessage?: string;
  schoolName?: string;
  schoolSlug?: string;
  primaryColor?: string;
  accentColor?: string;
  onAction?: (action: AIChatActionType) => void;
}

const VISITOR_STORAGE_KEY = 'najah_ai_visitor_v1';

function readStoredVisitor(): AIChatVisitorProfile | null {
  try {
    const raw = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AIChatVisitorProfile>;
    if (
      typeof parsed.idToken === 'string' &&
      parsed.idToken.length > 20 &&
      typeof parsed.name === 'string' &&
      typeof parsed.email === 'string' &&
      typeof parsed.googleSub === 'string'
    ) {
      return {
        googleSub: parsed.googleSub,
        name: parsed.name,
        email: parsed.email,
        picture: typeof parsed.picture === 'string' ? parsed.picture : undefined,
        idToken: parsed.idToken,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredVisitor(visitor: AIChatVisitorProfile | null) {
  try {
    if (!visitor) {
      window.localStorage.removeItem(VISITOR_STORAGE_KEY);
    } else {
      window.localStorage.setItem(VISITOR_STORAGE_KEY, JSON.stringify(visitor));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function formatMessageTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('ar-YE', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function decodeJwtPayloadPreview(token: string): {
  name: string;
  email: string;
  picture?: string;
  sub: string;
} | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json = atob(padded);
    const bytes = Uint8Array.from(json, (c) => c.charCodeAt(0));
    const decoded = new TextDecoder().decode(bytes);
    const payload = JSON.parse(decoded) as Record<string, unknown>;
    const sub = typeof payload.sub === 'string' ? payload.sub : '';
    const email = typeof payload.email === 'string' ? payload.email : '';
    const name =
      typeof payload.name === 'string' && payload.name.trim()
        ? payload.name.trim()
        : email.split('@')[0];
    const picture =
      typeof payload.picture === 'string' && /^https:\/\//i.test(payload.picture)
        ? payload.picture
        : undefined;
    if (!sub || !email) return null;
    return { sub, name, email, picture };
  } catch {
    return null;
  }
}

export const AIChatWidget: React.FC<AIChatWidgetProps> = ({
  scope,
  enabled,
  welcomeMessage,
  schoolName,
  schoolSlug,
  primaryColor = '#0F4C81',
  onAction,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [visitor, setVisitor] = useState<AIChatVisitorProfile | null>(() => readStoredVisitor());
  const [gisReady, setGisReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [messages, setMessages] = useState<AIChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');

  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const assistantTitle = useMemo(() => {
    if (scope === 'school' && schoolName) {
      return `${schoolName} — المرشد الذكي`;
    }
    return 'مستشار منصة نجاح التعليمية';
  }, [scope, schoolName]);

  const quickPrompts = useMemo(() => getQuickPrompts(scope), [scope]);

  // Seed personalized greeting when visitor signs in or scope changes
  useEffect(() => {
    if (!visitor) {
      setMessages([]);
      return;
    }
    const greetingBody =
      welcomeMessage?.trim() ||
      (scope === 'school'
        ? `يسعدني مساعدتك في كل ما يخص ${schoolName || 'المدرسة'} من رسوم دراسية، مواعيد القبول والتسجيل، والاستعلام عن النتائج.`
        : 'يسعدني مساعدتك في التعرف على مميزات منصة نجاح التعليمية، الباقات، طرق الدفع اليمنية، أو تسجيل مدرستك.');

    setMessages((prev) => {
      if (prev.length > 0 && prev[0].id.startsWith(`greet-${scope}-${visitor.googleSub}`)) {
        return prev;
      }
      return [
        {
          id: `greet-${scope}-${visitor.googleSub}`,
          role: 'assistant',
          text: `أهلاً بك يا ${visitor.name}! ${greetingBody}`,
          timestamp: new Date().toISOString(),
        },
      ];
    });
  }, [visitor, scope, schoolName, welcomeMessage]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending, isOpen]);

  const handleGoogleCredential = useCallback(
    async (credential: string) => {
      setAuthError('');
      setAuthLoading(true);
      try {
        const preview = decodeJwtPayloadPreview(credential);
        const res = await apiFetch<{
          ok: boolean;
          visitor: { googleSub: string; name: string; email: string; picture?: string };
        }>(
          '/api/public/ai/lead',
          {
            method: 'POST',
            body: JSON.stringify({
              idToken: credential,
              scope,
              schoolSlug: scope === 'school' ? schoolSlug : undefined,
            }),
          },
          null,
          { silent: true }
        );

        const nextVisitor: AIChatVisitorProfile = {
          googleSub: res.visitor.googleSub || preview?.sub || '',
          name: res.visitor.name || preview?.name || 'زائر كريم',
          email: res.visitor.email || preview?.email || '',
          picture: res.visitor.picture || preview?.picture,
          idToken: credential,
        };
        setVisitor(nextVisitor);
        saveStoredVisitor(nextVisitor);
      } catch (err) {
        const msg =
          err instanceof ApiError
            ? err.message
            : 'تعذر التحقق من تسجيل الدخول بحساب Google. يرجى المحاولة مجدداً.';
        setAuthError(msg);
      } finally {
        setAuthLoading(false);
      }
    },
    [scope, schoolSlug]
  );

  // Wait for Google Identity Services script and render sign-in button inside gate
  useEffect(() => {
    if (!enabled || !isOpen || visitor) return;

    let cancelled = false;
    let pollTimer: number | undefined;

    const initAndRender = () => {
      const gis = window.google?.accounts?.id;
      if (!gis || !googleBtnRef.current) return false;

      gis.initialize({
        client_id: GOOGLE_GIS_CLIENT_ID,
        callback: (response) => {
          if (response.credential) {
            void handleGoogleCredential(response.credential);
          } else {
            setAuthError('لم يتم استلام رمز تسجيل الدخول من Google.');
          }
        },
        auto_select: false,
        cancel_on_tap_outside: true,
      });

      googleBtnRef.current.innerHTML = '';
      gis.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'rectangular',
        text: 'continue_with',
        locale: 'ar',
        width: 280,
      });
      setGisReady(true);
      return true;
    };

    if (!initAndRender()) {
      let attempts = 0;
      pollTimer = window.setInterval(() => {
        if (cancelled) return;
        attempts += 1;
        if (initAndRender() || attempts >= 25) {
          if (pollTimer) window.clearInterval(pollTimer);
        }
      }, 250);
    }

    return () => {
      cancelled = true;
      if (pollTimer) window.clearInterval(pollTimer);
    };
  }, [enabled, isOpen, visitor, handleGoogleCredential]);

  const handleSignOut = () => {
    try {
      window.google?.accounts?.id?.disableAutoSelect?.();
    } catch {
      // Ignore GIS sign-out edge cases
    }
    setVisitor(null);
    saveStoredVisitor(null);
    setMessages([]);
    setChatError('');
    setAuthError('');
  };

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || !visitor || sending) return;

      setChatError('');
      const userMsg: AIChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text,
        timestamp: new Date().toISOString(),
      };
      const historyPayload = [...messages, userMsg]
        .filter((m) => !m.id.startsWith('greet-'))
        .slice(-8)
        .map((m) => ({ role: m.role, text: m.text }));

      setMessages((prev) => [...prev, userMsg]);
      setInputText('');
      setSending(true);

      try {
        const res = await apiFetch<{
          ok: boolean;
          reply: string;
          actions?: AIChatAction[];
          timestamp?: string;
        }>(
          '/api/ai/chat',
          {
            method: 'POST',
            body: JSON.stringify({
              idToken: visitor.idToken,
              scope,
              schoolSlug: scope === 'school' ? schoolSlug : undefined,
              message: text,
              history: historyPayload,
            }),
          },
          null,
          { silent: true }
        );

        const assistantMsg: AIChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          timestamp: res.timestamp || new Date().toISOString(),
          actions: Array.isArray(res.actions) ? res.actions : undefined,
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setVisitor(null);
          saveStoredVisitor(null);
          setAuthError('انتهت جلسة Google. يرجى تسجيل الدخول مجدداً لمتابعة المحادثة.');
          return;
        }
        const msg =
          err instanceof ApiError
            ? err.message
            : 'تعذر الاتصال بالمساعد الذكي حالياً. يرجى المحاولة بعد قليل.';
        setChatError(msg);
      } finally {
        setSending(false);
      }
    },
    [visitor, sending, messages, scope, schoolSlug]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(inputText);
  };

  if (!enabled) {
    return null;
  }

  return (
    <div dir="rtl" className="no-print">
      {/* Floating Chat Trigger Button — fixed bottom-left, opposite bottom-right WhatsApp button */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.9, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={() => setIsOpen(true)}
            aria-label="المساعد الذكي"
            data-testid="ai-chat-fab"
            className="fixed bottom-5 left-5 z-50 inline-flex items-center gap-2.5 px-4 py-3 min-h-[48px] rounded-full text-white shadow-xl hover:opacity-95 active:scale-95 transition-all cursor-pointer border border-white/20"
            style={{ backgroundColor: primaryColor }}
          >
            <Bot className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline font-label text-label-sm whitespace-nowrap">
              المساعد الذكي
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Responsive Floating Chat Window */}
      <AnimatePresence>
        {isOpen && (
          <motion.section
            role="dialog"
            aria-label={assistantTitle}
            data-testid="ai-chat-window"
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="fixed bottom-5 left-5 z-50 w-[92vw] sm:w-[400px] h-[520px] max-h-[82vh] flex flex-col rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <header
              className="px-4 py-3 text-white flex items-center justify-between gap-2 shrink-0"
              style={{ backgroundColor: primaryColor }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-white" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-title text-title-sm text-white truncate">
                    {assistantTitle}
                  </h2>
                  <p className="font-body text-label-sm text-white/80 truncate">
                    {scope === 'school'
                      ? 'إرشاد فوري لخدمات هذه المدرسة'
                      : 'إرشاد فوري لخدمات منصة نجاح'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {visitor && (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    title="تسجيل الخروج من Google"
                    aria-label="تسجيل الخروج من Google"
                    className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="تصغير المحادثة"
                  aria-label="تصغير المحادثة"
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="إغلاق"
                  aria-label="إغلاق نافذة المساعد الذكي"
                  data-testid="ai-chat-close"
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </header>

            {/* Body: Either Google Sign-In Gate OR Chat Stream */}
            {!visitor ? (
              <div
                data-testid="ai-chat-google-gate"
                className="flex-1 flex flex-col items-center justify-center text-center px-6 py-8 gap-4 bg-light-surface-container-low/40"
              >
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center border border-light-outline-variant bg-light-surface-container-lowest shadow-sm"
                  style={{ color: primaryColor }}
                >
                  <MessageSquareText className="w-8 h-8" aria-hidden="true" />
                </div>

                <div className="flex flex-col gap-2 max-w-[300px]">
                  <h3 className="font-headline text-title-lg text-light-on-surface">
                    مرحباً بك في المساعد الذكي
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant leading-relaxed">
                    سجّل الدخول بحساب Google لبدء المحادثة الفورية مع المساعد الذكي
                  </p>
                </div>

                {authError && (
                  <div
                    role="alert"
                    className="w-full max-w-[300px] rounded-xl border border-red-200 bg-red-50 text-red-800 px-3 py-2 text-body-sm font-body flex items-start gap-2 text-right"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{authError}</span>
                  </div>
                )}

                <div className="min-h-[44px] flex items-center justify-center w-full">
                  {authLoading ? (
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      جارٍ التحقق من حساب Google...
                    </span>
                  ) : (
                    <div ref={googleBtnRef} className="flex justify-center" />
                  )}
                </div>

                {!gisReady && !authLoading && (
                  <p className="font-body text-label-sm text-light-on-surface-variant">
                    يتم تجهيز زر الدخول الآمن عبر Google...
                  </p>
                )}

                <p className="font-body text-label-sm text-light-on-surface-variant max-w-[290px] leading-relaxed">
                  نستخدم اسمك وبريدك الإلكتروني فقط لتخصيص المحادثة ومتابعة استفسارك.
                </p>
              </div>
            ) : (
              <>
                {/* Signed-in visitor identity strip */}
                <div className="px-4 py-2 border-b border-light-outline-variant bg-light-surface-container-low/60 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    {visitor.picture ? (
                      <img
                        src={visitor.picture}
                        alt={visitor.name}
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-full object-cover border border-light-outline-variant shrink-0"
                      />
                    ) : (
                      <div
                        className="w-6 h-6 rounded-full text-white flex items-center justify-center text-label-sm font-label shrink-0"
                        style={{ backgroundColor: primaryColor }}
                      >
                        {visitor.name.slice(0, 1)}
                      </div>
                    )}
                    <span className="font-label text-label-sm text-light-on-surface truncate">
                      {visitor.name}
                    </span>
                  </div>
                  <span className="font-body text-label-sm text-light-on-surface-variant truncate max-w-[160px]" dir="ltr">
                    {visitor.email}
                  </span>
                </div>

                {/* Messages Stream */}
                <div className="flex-1 overflow-y-auto px-3.5 py-3 flex flex-col gap-3 bg-light-surface-container-low/30">
                  {messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col gap-1.5 ${
                          isUser ? 'items-start' : 'items-end'
                        }`}
                      >
                        <div
                          className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-body-sm font-body leading-relaxed whitespace-pre-wrap break-words ${
                            isUser
                              ? 'text-white rounded-br-sm'
                              : 'bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant rounded-bl-sm shadow-sm'
                          }`}
                          style={isUser ? { backgroundColor: primaryColor } : undefined}
                        >
                          {msg.text}
                        </div>

                        {/* Inline smart action buttons */}
                        {!isUser && msg.actions && msg.actions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 max-w-[88%] justify-end">
                            {msg.actions.map((action) => (
                              <button
                                key={`${msg.id}-${action.type}`}
                                type="button"
                                onClick={() => {
                                  if (onAction) {
                                    onAction(action.type);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low text-light-on-surface font-label text-label-sm transition-colors cursor-pointer"
                              >
                                <span>{action.label}</span>
                                <ArrowUpLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              </button>
                            ))}
                          </div>
                        )}

                        <span className="font-body text-label-sm text-light-on-surface-variant px-1 tabular-nums">
                          {formatMessageTime(msg.timestamp)}
                        </span>
                      </div>
                    );
                  })}

                  {/* Typing indicator */}
                  {sending && (
                    <div className="flex items-end flex-col gap-1">
                      <div className="rounded-2xl rounded-bl-sm px-3.5 py-2.5 bg-light-surface-container-lowest border border-light-outline-variant shadow-sm flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-light-on-surface-variant animate-bounce [animation-delay:0ms]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-light-on-surface-variant animate-bounce [animation-delay:150ms]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-light-on-surface-variant animate-bounce [animation-delay:300ms]" />
                        <span className="font-body text-label-sm text-light-on-surface-variant mr-1">
                          جارٍ صياغة الرد...
                        </span>
                      </div>
                    </div>
                  )}

                  {chatError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 text-red-800 px-3 py-2 text-body-sm font-body flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{chatError}</span>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>

                {/* Quick Prompts */}
                <div className="px-3 pt-2 pb-1 border-t border-light-outline-variant bg-light-surface-container-lowest flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={sending}
                      onClick={() => void sendMessage(prompt)}
                      className="px-2.5 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container text-light-on-surface font-label text-label-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                {/* Message Composer */}
                <form
                  onSubmit={handleSubmit}
                  className="p-2.5 bg-light-surface-container-lowest flex items-center gap-2 shrink-0"
                >
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="اكتب سؤالك هنا..."
                    maxLength={1500}
                    disabled={sending}
                    className="flex-1 h-10 px-3 rounded-xl border border-light-outline-variant bg-light-surface-container-low/50 text-body-sm font-body text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                  <button
                    type="submit"
                    disabled={sending || !inputText.trim()}
                    aria-label="إرسال الرسالة"
                    className="w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0 transition-opacity hover:opacity-90 disabled:opacity-45 cursor-pointer"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <Send className="w-4 h-4 rotate-180" aria-hidden="true" />
                  </button>
                </form>
              </>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
};
