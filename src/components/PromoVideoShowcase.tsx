import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale } from '../contexts/LocaleContext';
import type { DesignBorderRadius } from '../types';
import {
  formatVideoTime,
  getPromoSceneIndex,
  PROMO_SCENE_COUNT,
  PROMO_SCENES,
  PROMO_VIDEO_DURATION_SEC,
  sanitizeAudioSourceUrl,
} from '../utils/platformEnhancements';
import { BrandLogo } from './BrandLogo';

export interface PromoVideoShowcaseProps {
  platformName?: string;
  logoUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  borderRadius?: DesignBorderRadius;
  voiceoverUrl?: string;
  embedded?: boolean;
  onRegisterClick?: () => void;
  onOpenBrochure?: () => void;
}

function getContainerRadius(borderRadius?: DesignBorderRadius): string {
  if (borderRadius === 'sharp') return 'rounded-md';
  if (borderRadius === 'rounded') return 'rounded-2xl';
  return 'rounded-xl';
}

function pickPreferredArabicVoice(lang: 'ar' | 'en'): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  if (lang === 'en') {
    return voices.find((v) => v.lang.toLowerCase().startsWith('en')) || null;
  }
  return (
    voices.find((v) => v.lang.toLowerCase() === 'ar-sa') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('ar')) ||
    null
  );
}

export const PromoVideoShowcase: React.FC<PromoVideoShowcaseProps> = ({
  platformName = 'منصة نجاح التعليمية',
  logoUrl,
  primaryColor = '#1E3A8A',
  accentColor = '#0D9488',
  borderRadius = 'rounded',
  voiceoverUrl,
  embedded = false,
  onRegisterClick,
  onOpenBrochure,
}) => {
  const { lang } = useLocale();
  const isAr = lang !== 'en';

  const frameRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const elapsedRef = useRef<number>(0);
  const activeSpeechSceneRef = useRef<number>(-1);
  const isPlayingRef = useRef<boolean>(false);
  const voiceoverEnabledRef = useRef<boolean>(true);
  const speechFinishedSceneRef = useRef<number>(-1);
  const hasCustomAudio = Boolean(sanitizeAudioSourceUrl(voiceoverUrl));
  const safeVoiceoverUrl = sanitizeAudioSourceUrl(voiceoverUrl);

  const [hasStarted, setHasStarted] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [voiceoverEnabled, setVoiceoverEnabled] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [customAudioFailed, setCustomAudioFailed] = useState<boolean>(false);

  const useCustomAudio = hasCustomAudio && !customAudioFailed;
  const activeScene = getPromoSceneIndex(elapsedSec);
  const currentSceneMeta = PROMO_SCENES[activeScene] || PROMO_SCENES[0];
  const sceneLocalSec = Math.max(0, elapsedSec - currentSceneMeta.startSec);
  const sceneProgress = Math.min(1, sceneLocalSec / currentSceneMeta.durationSec);
  const totalProgressPct = Math.min(100, (elapsedSec / PROMO_VIDEO_DURATION_SEC) * 100);
  const isFinished = hasStarted && !isPlaying && elapsedSec >= PROMO_VIDEO_DURATION_SEC - 0.1;

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    voiceoverEnabledRef.current = voiceoverEnabled;
  }, [voiceoverEnabled]);

  useEffect(() => {
    setCustomAudioFailed(false);
  }, [safeVoiceoverUrl]);

  const cancelSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore restricted browser errors
      }
    }
    activeSpeechSceneRef.current = -1;
  }, []);

  const pauseCustomAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.pause();
    } catch {
      // Ignore
    }
  }, []);

  const syncAndPlayCustomAudio = useCallback(
    (seekSec: number) => {
      const audio = audioRef.current;
      if (!audio || !useCustomAudio) return;
      try {
        if (Math.abs((audio.currentTime || 0) - seekSec) > 0.6) {
          audio.currentTime = Math.min(
            Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : seekSec,
            Math.max(0, seekSec)
          );
        }
        audio.muted = !voiceoverEnabledRef.current;
        void audio.play().catch(() => {
          // If browser blocks or audio errors, fallback gracefully to Web Speech / timer
        });
      } catch {
        setCustomAudioFailed(true);
      }
    },
    [useCustomAudio]
  );

  const speakSceneNarration = useCallback(
    (sceneIdx: number) => {
      if (useCustomAudio) return;
      if (!voiceoverEnabledRef.current) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const meta = PROMO_SCENES[sceneIdx];
      if (!meta) return;

      cancelSpeech();
      activeSpeechSceneRef.current = sceneIdx;
      speechFinishedSceneRef.current = -1;

      try {
        const text = isAr ? meta.voiceoverAr : meta.voiceoverEn;
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = isAr ? 'ar-SA' : 'en-US';
        utterance.rate = isAr ? 0.95 : 1.0;
        utterance.pitch = isAr ? 1.02 : 1.0;
        const preferred = pickPreferredArabicVoice(isAr ? 'ar' : 'en');
        if (preferred) utterance.voice = preferred;

        utterance.onend = () => {
          // Advance smoothly to the next scene once narration finishes (only if still on same scene & playing)
          if (
            isPlayingRef.current &&
            voiceoverEnabledRef.current &&
            activeSpeechSceneRef.current === sceneIdx &&
            getPromoSceneIndex(elapsedRef.current) === sceneIdx
          ) {
            speechFinishedSceneRef.current = sceneIdx;
            if (sceneIdx < PROMO_SCENE_COUNT - 1) {
              const nextScene = PROMO_SCENES[sceneIdx + 1];
              elapsedRef.current = nextScene.startSec;
              setElapsedSec(nextScene.startSec);
            }
          }
        };

        utterance.onerror = () => {
          activeSpeechSceneRef.current = -1;
        };

        window.speechSynthesis.speak(utterance);
      } catch {
        activeSpeechSceneRef.current = -1;
      }
    },
    [cancelSpeech, isAr, useCustomAudio]
  );

  // Stop speech/audio on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      cancelSpeech();
      pauseCustomAudio();
    };
  }, [cancelSpeech, pauseCustomAudio]);

  // Track native fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement && document.fullscreenElement === frameRef.current));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Preload speech voices quietly where supported
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.getVoices();
  }, []);

  // Trigger voiceover when activeScene changes while playing
  useEffect(() => {
    if (!hasStarted || !isPlaying) return;
    if (useCustomAudio) return;
    if (!voiceoverEnabled) {
      cancelSpeech();
      return;
    }
    if (activeSpeechSceneRef.current !== activeScene) {
      speakSceneNarration(activeScene);
    }
  }, [activeScene, cancelSpeech, hasStarted, isPlaying, speakSceneNarration, useCustomAudio, voiceoverEnabled]);

  // Keep <audio> mute state synced
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.muted = !voiceoverEnabled;
    }
    if (!voiceoverEnabled) {
      cancelSpeech();
    } else if (hasStarted && isPlaying && !useCustomAudio) {
      speakSceneNarration(getPromoSceneIndex(elapsedRef.current));
    }
  }, [cancelSpeech, hasStarted, isPlaying, speakSceneNarration, useCustomAudio, voiceoverEnabled]);

  // 60fps requestAnimationFrame timeline loop (timer fallback always keeps video advancing)
  useEffect(() => {
    if (!isPlaying) {
      lastFrameTimeRef.current = null;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const tick = (now: number) => {
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = now;
      }
      const deltaSec = Math.min(0.1, (now - lastFrameTimeRef.current) / 1000);
      lastFrameTimeRef.current = now;

      let next = elapsedRef.current + deltaSec;
      const audio = audioRef.current;
      if (useCustomAudio && audio && !audio.paused && Number.isFinite(audio.currentTime)) {
        // Keep visual timeline gently anchored to custom MP3 audio playback
        if (Math.abs(audio.currentTime - next) > 0.35 && audio.currentTime <= PROMO_VIDEO_DURATION_SEC) {
          next = audio.currentTime;
        }
      }

      if (next >= PROMO_VIDEO_DURATION_SEC) {
        elapsedRef.current = PROMO_VIDEO_DURATION_SEC;
        setElapsedSec(PROMO_VIDEO_DURATION_SEC);
        setIsPlaying(false);
        cancelSpeech();
        pauseCustomAudio();
        return;
      }

      elapsedRef.current = next;
      setElapsedSec(next);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [cancelSpeech, isPlaying, pauseCustomAudio, useCustomAudio]);

  const handleStart = () => {
    setHasStarted(true);
    if (elapsedRef.current >= PROMO_VIDEO_DURATION_SEC - 0.1) {
      elapsedRef.current = 0;
      setElapsedSec(0);
    }
    setIsPlaying(true);
    if (useCustomAudio) {
      syncAndPlayCustomAudio(elapsedRef.current);
    } else if (voiceoverEnabled) {
      activeSpeechSceneRef.current = -1;
      speakSceneNarration(getPromoSceneIndex(elapsedRef.current));
    }
  };

  const handleTogglePlay = () => {
    if (!hasStarted) {
      handleStart();
      return;
    }
    if (elapsedRef.current >= PROMO_VIDEO_DURATION_SEC - 0.1) {
      handleReplay();
      return;
    }
    if (isPlaying) {
      setIsPlaying(false);
      cancelSpeech();
      pauseCustomAudio();
    } else {
      setIsPlaying(true);
      if (useCustomAudio) {
        syncAndPlayCustomAudio(elapsedRef.current);
      } else if (voiceoverEnabled) {
        activeSpeechSceneRef.current = -1;
        speakSceneNarration(getPromoSceneIndex(elapsedRef.current));
      }
    }
  };

  const handleReplay = () => {
    cancelSpeech();
    elapsedRef.current = 0;
    setElapsedSec(0);
    setHasStarted(true);
    setIsPlaying(true);
    if (useCustomAudio) {
      syncAndPlayCustomAudio(0);
    } else if (voiceoverEnabled) {
      activeSpeechSceneRef.current = -1;
      speakSceneNarration(0);
    }
  };

  const handleScrub = (nextSec: number) => {
    const clamped = Math.max(0, Math.min(PROMO_VIDEO_DURATION_SEC, nextSec));
    const prevIdx = getPromoSceneIndex(elapsedRef.current);
    const nextIdx = getPromoSceneIndex(clamped);
    elapsedRef.current = clamped;
    setElapsedSec(clamped);
    if (!hasStarted) setHasStarted(true);
    if (useCustomAudio && audioRef.current) {
      try {
        audioRef.current.currentTime = Math.min(
          Number.isFinite(audioRef.current.duration) && audioRef.current.duration > 0
            ? audioRef.current.duration
            : clamped,
          clamped
        );
      } catch {
        // Ignore
      }
    } else if (isPlaying && voiceoverEnabled && nextIdx !== prevIdx) {
      speakSceneNarration(nextIdx);
    }
  };

  const handleJumpToScene = (idx: number) => {
    const meta = PROMO_SCENES[idx];
    if (!meta) return;
    elapsedRef.current = meta.startSec;
    setElapsedSec(meta.startSec);
    setHasStarted(true);
    setIsPlaying(true);
    if (useCustomAudio) {
      syncAndPlayCustomAudio(meta.startSec);
    } else if (voiceoverEnabled) {
      speakSceneNarration(idx);
    }
  };

  const handleToggleFullscreen = async () => {
    const el = frameRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        if (el.requestFullscreen) await el.requestFullscreen();
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside restricted iframe
    }
  };

  // Animated values for Scene 4 (3-month grading auto-calc)
  const s4Month1 = Math.round(Math.min(1, sceneProgress * 2.4) * 20);
  const s4Month2 = Math.round(Math.min(1, Math.max(0, (sceneProgress - 0.14) * 2.4)) * 19);
  const s4Month3 = Math.round(Math.min(1, Math.max(0, (sceneProgress - 0.28) * 2.4)) * 20);
  const s4Avg =
    sceneProgress > 0.36
      ? Math.round(Math.min(1, (sceneProgress - 0.36) * 3) * 20)
      : Math.round(((s4Month1 + s4Month2 + s4Month3) / 3) * (sceneProgress > 0.1 ? 1 : 0));
  const s4Exam = Math.round(Math.min(1, Math.max(0, (sceneProgress - 0.45) * 3)) * 30);
  const s4Total = s4Avg + s4Exam;

  // Animated seat number typing for Scene 5
  const fullSeat = '204815';
  const typedSeat = fullSeat.slice(0, Math.min(fullSeat.length, Math.max(0, Math.floor(sceneProgress * 12))));
  const showCertResult = sceneProgress >= 0.34;

  // Animated WhatsApp arrival for Scene 7
  const showWhatsappBubble = sceneProgress >= 0.32;

  const wrapperRadius = getContainerRadius(borderRadius);

  const renderSceneContent = () => {
    switch (activeScene) {
      /* Scene 1 (00:00–00:12): Platform Intro & Multi-Tenant Vision */
      case 0:
        return (
          <div className="relative z-10 w-full h-full flex flex-col items-center justify-center text-center px-3 sm:px-6 gap-2.5 sm:gap-3.5 pb-12 sm:pb-14">
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-white/10 border border-white/25 flex items-center justify-center shadow-lg"
                style={{ transform: `scale(${0.88 + Math.min(0.12, sceneProgress * 0.4)})` }}
              >
                <BrandLogo logoUrl={logoUrl} size="md" />
              </div>
            </div>
            <h3 className="font-display text-base sm:text-2xl font-extrabold text-white leading-snug max-w-xl text-balance">
              {isAr
                ? `${platformName}.. المنظومة السحابية المتكاملة في اليمن`
                : `${platformName}.. Unified Smart School Cloud`}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 w-full max-w-lg pt-1">
              {[
                { icon: 'admin_panel_settings', label: isAr ? 'الإدارة' : 'Admin' },
                { icon: 'school', label: isAr ? 'المعلم' : 'Teachers' },
                { icon: 'badge', label: isAr ? 'الطالب' : 'Students' },
                { icon: 'family_restroom', label: isAr ? 'ولي الأمر' : 'Parents' },
              ].map((badge, i) => (
                <div
                  key={badge.icon}
                  className="rounded-lg bg-white/10 border border-white/20 px-2 py-1.5 sm:py-2 flex items-center justify-center gap-1.5 text-[10px] sm:text-xs font-bold text-teal-100 transition-all duration-500"
                  style={{
                    opacity: sceneProgress >= i * 0.12 ? 1 : 0.25,
                    transform: sceneProgress >= i * 0.12 ? 'translateY(0)' : 'translateY(8px)',
                  }}
                >
                  <span className="material-symbols-outlined text-sm text-teal-300" aria-hidden="true">
                    {badge.icon}
                  </span>
                  <span>{badge.label}</span>
                </div>
              ))}
            </div>
          </div>
        );

      /* Scene 2 (00:12–00:24): Independent School Portals & Customizer */
      case 1:
        return (
          <div className="relative z-10 w-full h-full flex flex-col justify-center px-3 sm:px-6 gap-2.5 pb-12 sm:pb-14">
            <div className="flex items-center justify-between gap-2">
              <span className="font-headline text-xs sm:text-base font-bold text-white">
                {isAr ? 'بوابة إلكترونية مستقلة وهوية مخصصة لكل مدرسة' : 'Independent Branded Portal Per School'}
              </span>
              <span className="hidden sm:inline-block font-mono text-[10px] px-2 py-0.5 rounded bg-teal-400/20 text-teal-200 border border-teal-400/40">
                Multi-Tenant
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {[
                { name: isAr ? 'مدرسة النور' : 'Al-Noor', url: 'alnoor.najah-edu.ye', bg: '#1E3A8A', chip: '#93C5FD' },
                { name: isAr ? 'أكاديمية المنارة' : 'Al-Manara', url: 'manara.najah-edu.ye', bg: '#0F766E', chip: '#5EEAD4' },
                { name: isAr ? 'مدارس الرواد' : 'Al-Rowad', url: 'rowad.najah-edu.ye', bg: '#4338CA', chip: '#A5B4FC' },
              ].map((s, idx) => (
                <div
                  key={s.url}
                  className="rounded-xl bg-slate-900/95 border border-white/15 overflow-hidden flex flex-col transition-all duration-500"
                  style={{
                    opacity: sceneProgress >= idx * 0.16 ? 1 : 0.3,
                    transform: sceneProgress >= idx * 0.16 ? 'scale(1)' : 'scale(0.92)',
                  }}
                >
                  <div className="h-8 sm:h-10 px-2 flex items-center justify-between" style={{ backgroundColor: s.bg }}>
                    <span className="w-4 h-4 sm:w-5 sm:h-5 rounded-md bg-white/25" />
                    <span className="text-[9px] sm:text-[11px] font-bold text-white truncate">{s.name}</span>
                  </div>
                  <div className="p-2 flex flex-col gap-1.5">
                    <div className="h-7 sm:h-9 rounded-md opacity-70" style={{ backgroundColor: s.chip }} />
                    <div className="h-1.5 rounded bg-white/20 w-4/5" />
                    <div className="h-1.5 rounded bg-white/10 w-3/5" />
                    <span className="font-mono text-[8px] sm:text-[10px] text-teal-300 truncate pt-1" dir="ltr">
                      {s.url}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      /* Scene 3 (00:24–00:36): Low-Bandwidth Live Virtual Classrooms */
      case 2:
        return (
          <div className="relative z-10 w-full h-full flex flex-col justify-center px-3 sm:px-6 gap-2 pb-12 sm:pb-14">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" aria-hidden="true" />
                <span className="font-label text-[11px] sm:text-sm font-bold text-white truncate">
                  {isAr ? 'بث مباشر — الرياضيات (تفاعلي)' : 'Live Room — Interactive Math'}
                </span>
              </div>
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold text-slate-950 whitespace-nowrap"
                style={{ backgroundColor: '#5EEAD4' }}
              >
                <span className="material-symbols-outlined text-xs" aria-hidden="true">signal_cellular_alt</span>
                {isAr ? 'وضع توفير الإنترنت' : 'Low-Data Mode'}
              </span>
            </div>

            <div className="grid grid-cols-12 gap-2 sm:gap-3 items-stretch">
              <div className="col-span-4 rounded-xl bg-slate-800/95 border border-white/15 p-2 flex flex-col items-center justify-between gap-1.5">
                <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-full bg-gradient-to-br from-blue-500 to-teal-500 flex items-center justify-center text-white border border-white/40">
                  <span className="material-symbols-outlined text-lg sm:text-2xl" aria-hidden="true">school</span>
                </div>
                <span className="text-[10px] sm:text-xs font-bold text-white truncate max-w-full">
                  {isAr ? 'أ. أحمد الصبري' : 'Mr. Ahmed'}
                </span>
                <div className="flex items-center gap-1 text-[9px] text-amber-300">
                  <span className="material-symbols-outlined text-xs" aria-hidden="true">front_hand</span>
                  <span>{isAr ? '3 طلبات' : '3 hands'}</span>
                </div>
              </div>

              <div className="col-span-8 rounded-xl bg-slate-950 border border-teal-400/35 p-2 sm:p-3 flex flex-col justify-between">
                <svg viewBox="0 0 320 96" className="w-full h-16 sm:h-24">
                  <line x1="20" y1="82" x2="300" y2="82" stroke="#475569" strokeWidth="1.2" />
                  <line x1="36" y1="10" x2="36" y2="88" stroke="#475569" strokeWidth="1.2" />
                  <path
                    d="M 48 76 Q 130 4 212 76 T 292 22"
                    fill="none"
                    stroke="#5EEAD4"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray="320"
                    strokeDashoffset={Math.max(0, 320 * (1 - Math.min(1, sceneProgress * 1.4)))}
                  />
                  <text x="170" y="20" fill="#F8FAFC" fontSize="12" fontWeight="700" textAnchor="middle">
                    f(x) = ax² + bx + c
                  </text>
                </svg>
                <div className="flex items-center justify-between gap-2 text-[9px] sm:text-[11px] pt-1 border-t border-white/10">
                  <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                    <span className="material-symbols-outlined text-xs" aria-hidden="true">poll</span>
                    {isAr ? 'تصويت سريع: 94%' : 'Quick Poll: 94%'}
                  </span>
                  <span className="text-emerald-400 font-semibold">
                    {isAr ? 'تحضير تلقائي ✓' : 'Auto Attendance ✓'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        );

      /* Scene 4 (00:36–00:48): 3-Month Continuous Assessment & Teacher Permissions */
      case 3:
        return (
          <div className="relative z-10 w-full h-full flex flex-col justify-center px-3 sm:px-6 gap-2 pb-12 sm:pb-14">
            <div className="flex items-center justify-between gap-2">
              <span className="font-headline text-xs sm:text-base font-bold text-white truncate">
                {isAr ? 'الكنترول: 3 شهور (20) + الاختبار (30) = 50' : 'Control: 3 Months (20) + Exam (30) = 50'}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[9px] sm:text-[11px] font-bold whitespace-nowrap">
                <span className="material-symbols-outlined text-xs" aria-hidden="true">lock</span>
                {isAr ? 'قفل تلقائي' : 'Auto-Locked'}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2 sm:gap-3 items-center">
              <div className="col-span-7 bg-slate-900/95 border border-white/15 rounded-xl p-2.5 sm:p-3 flex flex-col gap-1.5">
                {[
                  { label: isAr ? 'الشهر الأول' : 'Month 1', val: s4Month1, max: 20, color: '#60A5FA' },
                  { label: isAr ? 'الشهر الثاني' : 'Month 2', val: s4Month2, max: 20, color: '#38BDF8' },
                  { label: isAr ? 'الشهر الثالث' : 'Month 3', val: s4Month3, max: 20, color: '#2DD4BF' },
                  { label: isAr ? 'اختبار الفصل' : 'Final Exam', val: s4Exam, max: 30, color: '#34D399' },
                ].map((row) => (
                  <div key={row.label} className="flex flex-col gap-0.5">
                    <div className="flex justify-between text-[10px] sm:text-xs text-slate-200">
                      <span>{row.label}</span>
                      <span className="font-mono font-bold tabular-nums">{row.val}/{row.max}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${(row.val / row.max) * 100}%`, backgroundColor: row.color }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="col-span-5 rounded-xl bg-gradient-to-br from-blue-900/90 to-teal-900/90 border border-teal-400/40 p-2.5 sm:p-4 text-center flex flex-col items-center justify-center gap-1">
                <span className="text-[9px] sm:text-xs text-teal-200 font-semibold">
                  {isAr ? 'مادة الرياضيات فقط' : 'Assigned Subject Only'}
                </span>
                <div className="font-mono text-2xl sm:text-4xl font-extrabold text-white tabular-nums">
                  {s4Total}<span className="text-sm sm:text-lg text-teal-300">/50</span>
                </div>
                <span className="text-[9px] sm:text-[11px] text-emerald-300 font-semibold">
                  {isAr ? 'عزل صلاحيات المعلم ✓' : 'Teacher RBAC ✓'}
                </span>
              </div>
            </div>
          </div>
        );

      /* Scene 5 (00:48–01:00): Instant Results, A4 Certificates & Top 5 Honor Roll */
      case 4:
        return (
          <div className="relative z-10 w-full h-full flex flex-col justify-center px-3 sm:px-6 gap-2 pb-12 sm:pb-14">
            <div className="flex items-center justify-between bg-slate-900/90 border border-white/20 rounded-lg px-3 py-1.5">
              <div className="flex items-center gap-2 text-xs">
                <span className="material-symbols-outlined text-teal-300 text-base" aria-hidden="true">search</span>
                <span className="text-slate-300">{isAr ? 'رقم الجلوس:' : 'Seat:'}</span>
                <span className="font-mono font-bold text-white tracking-widest tabular-nums">{typedSeat || '—'}</span>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-300 text-slate-950">
                {showCertResult ? (isAr ? 'تم الإصدار' : 'Issued') : isAr ? 'جارٍ البحث...' : 'Lookup...'}
              </span>
            </div>
            <div className="grid grid-cols-12 gap-2 sm:gap-3 items-stretch">
              <div className="col-span-6 rounded-xl bg-white text-slate-900 p-2 sm:p-3 flex flex-col justify-between shadow-lg">
                <div className="flex justify-between items-center border-b border-slate-200 pb-1">
                  <span className="font-bold text-[9px] sm:text-xs text-blue-900">{isAr ? 'شهادة A4 فصلية/سنوية' : 'A4 Official Cert'}</span>
                  <span className="font-mono text-[9px] sm:text-xs font-bold text-teal-700 tabular-nums">97.8%</span>
                </div>
                <div className="grid grid-cols-2 gap-1 text-[8px] sm:text-[10px] my-1 font-mono tabular-nums">
                  <div className="bg-slate-50 rounded px-1.5 py-0.5 flex justify-between"><span className="font-sans">رياضيات</span><b>50</b></div>
                  <div className="bg-slate-50 rounded px-1.5 py-0.5 flex justify-between"><span className="font-sans">علوم</span><b>49</b></div>
                  <div className="bg-slate-50 rounded px-1.5 py-0.5 flex justify-between"><span className="font-sans">عربي</span><b>48</b></div>
                  <div className="bg-slate-50 rounded px-1.5 py-0.5 flex justify-between"><span className="font-sans">إنجليزي</span><b>49</b></div>
                </div>
                <span className="text-[9px] sm:text-[10px] font-bold text-emerald-700 text-center">
                  {isAr ? 'صفحة واحدة جاهزة للطباعة PDF' : 'Single-Page Print PDF'}
                </span>
              </div>
              <div className="col-span-6 rounded-xl bg-slate-900/95 border border-amber-400/35 p-2 sm:p-3 flex flex-col justify-between">
                <span className="text-[9px] sm:text-xs font-bold text-amber-300 flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">workspace_premium</span>
                  {isAr ? 'لوحة شرف الخمسة الأوائل' : 'Top 5 Honor Roll'}
                </span>
                <div className="flex items-end gap-1 h-14 sm:h-20">
                  {[
                    { r: 4, h: '44%', c: 'bg-slate-600' },
                    { r: 2, h: '72%', c: 'bg-sky-500' },
                    { r: 1, h: '96%', c: 'bg-amber-400 text-slate-950' },
                    { r: 3, h: '60%', c: 'bg-teal-500' },
                    { r: 5, h: '34%', c: 'bg-slate-700' },
                  ].map((b) => (
                    <div key={b.r} className={`flex-1 rounded-t flex justify-center pt-0.5 font-mono text-[9px] font-bold transition-all duration-500 ${b.c}`} style={{ height: showCertResult ? b.h : '20%' }}>
                      #{b.r}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );

      /* Scene 6 (01:00–01:12): Financial Management & Local Yemeni Payments */
      case 5:
        return (
          <div className="relative z-10 w-full h-full flex flex-col justify-center px-3 sm:px-6 gap-2.5 pb-12 sm:pb-14">
            <div className="flex items-center justify-between gap-2">
              <span className="font-headline text-xs sm:text-base font-bold text-white">
                {isAr ? 'الرسوم الدراسية والأقساط بالريال اليمني' : 'Tuition & Installments in YER'}
              </span>
              <span className="font-mono text-xs sm:text-sm font-extrabold text-amber-300 tabular-nums">180,000 {isAr ? 'ر.ي' : 'YER'}</span>
            </div>
            <div className="rounded-xl bg-slate-900/95 border border-white/15 p-2.5 sm:p-3.5 flex flex-col gap-2">
              {[
                { label: isAr ? 'القسط الأول — مسدّد' : 'Installment 1 — Paid', pct: 100, color: '#34D399' },
                { label: isAr ? 'القسط الثاني — مسدّد' : 'Installment 2 — Paid', pct: 100, color: '#2DD4BF' },
                { label: isAr ? 'القسط الثالث — متبقٍ 40%' : 'Installment 3 — 40% Left', pct: 60, color: '#FBBF24' },
              ].map((inst) => (
                <div key={inst.label} className="flex flex-col gap-0.5">
                  <div className="flex justify-between text-[10px] sm:text-xs text-slate-200">
                    <span>{inst.label}</span>
                    <span className="font-mono tabular-nums font-bold">{inst.pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.round(inst.pct * Math.min(1, sceneProgress * 1.8))}%`, backgroundColor: inst.color }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
              {(isAr ? ['الكريمي', 'جوالي', 'ون كاش', 'فلوسك'] : ['Kuraimi', 'Jawali', 'OneCash', 'Floosak']).map((wallet) => (
                <div key={wallet} className="rounded-lg bg-white/10 border border-white/20 py-1.5 px-1 text-center text-[10px] sm:text-xs font-bold text-teal-200 truncate">
                  {wallet}
                </div>
              ))}
            </div>
          </div>
        );

      /* Scene 7 (01:12–01:21): Instant WhatsApp & SMS Parent Notifications */
      case 6:
        return (
          <div className="relative z-10 w-full h-full flex items-center justify-center px-3 sm:px-6 pb-12 sm:pb-14">
            <div className="grid grid-cols-12 gap-3 items-center w-full max-w-lg">
              <div className="col-span-6 rounded-xl bg-slate-900/95 border border-white/20 p-3 flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-teal-300 text-xs font-bold">
                  <span className="material-symbols-outlined text-base" aria-hidden="true">send</span>
                  <span>{isAr ? 'لوحة المدرسة' : 'School Hub'}</span>
                </div>
                <p className="text-[10px] sm:text-xs text-slate-200 leading-relaxed">
                  {isAr
                    ? 'إرسال فوري لإشعارات الغياب، الأقساط، وصدور النتائج لولي الأمر.'
                    : 'One-click alerts for attendance, tuition, and exam results.'}
                </p>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">done_all</span>
                  {isAr ? 'تم التسليم فوراً' : 'Delivered Instantly'}
                </span>
              </div>
              <div className="col-span-6 flex justify-center">
                <div className="w-full max-w-[195px] rounded-2xl bg-slate-950 border-2 border-slate-600 p-2 shadow-xl">
                  <div className="w-10 h-1 bg-slate-700 rounded-full mx-auto mb-1.5" />
                  <div className="rounded-xl bg-[#0B141A] p-2 min-h-[100px] sm:min-h-[120px] flex flex-col gap-1.5">
                    <span className="text-[10px] font-bold text-emerald-400">
                      {isAr ? 'واتساب ولي الأمر' : 'Parent WhatsApp'}
                    </span>
                    <div
                      className="rounded-lg bg-[#005C4B] text-white p-2 text-[10px] leading-snug transition-all duration-500"
                      style={{
                        opacity: showWhatsappBubble ? 1 : 0.25,
                        transform: showWhatsappBubble ? 'translateY(0)' : 'translateY(10px)',
                      }}
                    >
                      {isAr
                        ? 'بشرى: تم نشر شهادة الطالب للعام 2025-2026 بتقدير ممتاز (97.8%).'
                        : 'Notice: Student certificate published (97.8% Excellent).'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      /* Scene 8 (01:21–01:30): Isolated Google Drive Backup, E-Book & Call to Action */
      case 7:
      default:
        return (
          <div className="relative z-10 w-full h-full flex flex-col items-center justify-center text-center px-3 sm:px-6 gap-2.5 sm:gap-3.5 pb-12 sm:pb-14">
            <div className="flex items-center gap-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] sm:text-xs font-bold">
                <span className="material-symbols-outlined text-sm" aria-hidden="true">shield</span>
                {isAr ? 'Google Drive معزول لكل مدرسة' : 'Isolated Drive Backup'}
              </div>
              {onOpenBrochure && (
                <button
                  type="button"
                  onClick={onOpenBrochure}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 border border-white/30 text-white text-[10px] sm:text-xs font-bold hover:bg-white/25 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">menu_book</span>
                  {isAr ? 'الدليل PDF' : 'E-Book PDF'}
                </button>
              )}
            </div>
            <h3 className="font-display text-base sm:text-2xl font-extrabold text-white leading-snug max-w-xl text-balance">
              {isAr ? 'ابدأ رحلة التحول الرقمي مع منصة نجاح اليوم!' : 'Start Your Digital Transformation Today!'}
            </h3>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onRegisterClick?.()}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[42px] rounded-xl text-slate-950 font-label text-xs sm:text-sm font-extrabold shadow-lg hover:opacity-95 cursor-pointer"
                style={{ backgroundColor: '#5EEAD4' }}
              >
                <span className="material-symbols-outlined text-base sm:text-lg" aria-hidden="true">rocket_launch</span>
                <span>{isAr ? 'سجّل مدرستك الآن' : 'Register Your School Now'}</span>
              </button>
              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center justify-center gap-1 px-3.5 py-2.5 min-h-[42px] rounded-xl border border-white/35 text-white font-label text-xs hover:bg-white/10 cursor-pointer"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">replay</span>
                <span>{isAr ? 'إعادة' : 'Replay'}</span>
              </button>
            </div>
          </div>
        );
    }
  };

  const playerCard = (
    <div className="flex flex-col gap-3 w-full">
      {/* Hidden Custom Studio MP3 Audio Element when configured */}
      {useCustomAudio && (
        <audio
          ref={audioRef}
          src={safeVoiceoverUrl}
          preload="metadata"
          onError={() => setCustomAudioFailed(true)}
        />
      )}

      {/* Cinema Bezel Frame */}
      <div
        ref={frameRef}
        className={`w-full bg-slate-950 ${wrapperRadius} border border-slate-700/80 shadow-2xl overflow-hidden flex flex-col`}
      >
        {/* Screen Stage (16:9 on tablet/desktop, comfortable height on narrow mobile) */}
        <div
          className="relative w-full aspect-[4/3] sm:aspect-video overflow-hidden select-none"
          style={{
            background: `radial-gradient(circle at 20% 20%, ${primaryColor}DD 0%, #0B1220 58%, #020617 100%)`,
          }}
        >
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(rgba(148,163,184,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.16) 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
            aria-hidden="true"
          />

          {!hasStarted ? (
            /* Glowing Pulsing Play Overlay Cover */
            <div className="relative z-10 w-full h-full flex flex-col items-center justify-center text-center px-4 gap-3 sm:gap-4">
              <div className="flex items-center gap-2 text-teal-200 font-label text-[11px] sm:text-xs font-bold">
                <span className="material-symbols-outlined text-base" aria-hidden="true">graphic_eq</span>
                <span>{isAr ? 'شرح تفاعلي كامل بالصوت والصورة' : 'Full Narrated Interactive Tour'}</span>
              </div>

              <button
                type="button"
                onClick={handleStart}
                className="group relative inline-flex items-center justify-center gap-2 sm:gap-2.5 px-4 sm:px-6 py-3 sm:py-3.5 rounded-2xl text-slate-950 font-label text-xs sm:text-sm font-extrabold shadow-xl cursor-pointer transition-transform hover:scale-[1.03] max-w-full"
                style={{ backgroundColor: '#5EEAD4' }}
              >
                <span
                  className="absolute inset-0 rounded-2xl animate-ping opacity-25 pointer-events-none"
                  style={{ backgroundColor: '#5EEAD4' }}
                  aria-hidden="true"
                />
                <span className="relative material-symbols-outlined text-2xl sm:text-3xl shrink-0" aria-hidden="true">
                  play_circle
                </span>
                <span className="relative leading-snug">
                  {isAr
                    ? 'شاهد الشرح الكامل للمنصة بالصوت والصورة (01:30)'
                    : 'Watch Full Narrated Platform Tour (01:30)'}
                </span>
              </button>

              <span className="font-mono text-[10px] sm:text-xs text-slate-300 tabular-nums">
                {isAr
                  ? '8 مشاهد شاملة • تعليق صوتي عربي وترجمة متزامنة'
                  : '8 Complete Scenes • Arabic Voiceover & Subtitles'}
              </span>
            </div>
          ) : (
            <>
              {renderSceneContent()}

              {/* Top Scene Counter */}
              <div className="absolute top-2 inset-x-2.5 sm:inset-x-3 z-20 flex items-center justify-between pointer-events-none">
                <span className="px-2 py-0.5 rounded bg-black/60 text-[10px] sm:text-xs font-mono text-white/95 tabular-nums">
                  {activeScene + 1} / {PROMO_SCENE_COUNT} · {isAr ? currentSceneMeta.labelAr : currentSceneMeta.labelEn}
                </span>
                <span className="px-2 py-0.5 rounded bg-black/55 text-[10px] text-teal-200 font-semibold">
                  {useCustomAudio ? (isAr ? 'MP3 صوت استوديو' : 'Studio MP3') : isAr ? 'تعليق عربي ذكي' : 'Voiceover'}
                </span>
              </div>

              {/* Synchronized On-Screen Subtitles Bar */}
              <div
                aria-live="polite"
                className="absolute bottom-2 inset-x-2 sm:inset-x-3 z-20 rounded-lg bg-black/80 backdrop-blur-xs border border-white/10 px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-center"
              >
                <p className="font-body text-[10px] sm:text-xs text-white leading-snug line-clamp-2">
                  {isAr ? currentSceneMeta.voiceoverAr : currentSceneMeta.voiceoverEn}
                </p>
              </div>
            </>
          )}
        </div>

        {/* Interactive Controls Bar */}
        <div className="bg-slate-900 border-t border-slate-800 px-3 py-2 flex flex-col gap-1.5">
          {/* Scrubbable Timeline */}
          <div className="flex items-center gap-2" dir="ltr">
            <div className="relative flex-1 flex items-center h-5">
              <div className="w-full h-1.5 rounded-full bg-slate-700 overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${totalProgressPct}%`,
                    background: `linear-gradient(90deg, ${primaryColor}, #5EEAD4)`,
                  }}
                />
              </div>
              {PROMO_SCENES.slice(1).map((m) => (
                <span
                  key={m.index}
                  className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3 bg-slate-950/90 pointer-events-none"
                  style={{ left: `${(m.startSec / PROMO_VIDEO_DURATION_SEC) * 100}%` }}
                  aria-hidden="true"
                />
              ))}
              <input
                type="range"
                min={0}
                max={PROMO_VIDEO_DURATION_SEC}
                step={0.1}
                value={elapsedSec}
                onChange={(e) => handleScrub(Number(e.target.value))}
                aria-label={isAr ? 'شريط التقدم في الفيديو التعريفي' : 'Promo video timeline'}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
            <span className="font-mono text-[10px] sm:text-xs text-slate-200 tabular-nums shrink-0 min-w-[78px] text-right">
              {formatVideoTime(elapsedSec)} / {formatVideoTime(PROMO_VIDEO_DURATION_SEC)}
            </span>
          </div>

          {/* Buttons Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? (isAr ? 'إيقاف مؤقت' : 'Pause') : isAr ? 'تشغيل' : 'Play'}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[34px] rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  {isPlaying ? 'pause' : isFinished ? 'replay' : 'play_arrow'}
                </span>
                <span>{isPlaying ? (isAr ? 'إيقاف' : 'Pause') : isFinished ? (isAr ? 'إعادة' : 'Replay') : isAr ? 'تشغيل' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={handleReplay}
                aria-label={isAr ? 'إعادة من البداية' : 'Restart video'}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 cursor-pointer"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">restart_alt</span>
              </button>

              <button
                type="button"
                onClick={() => setVoiceoverEnabled((prev) => !prev)}
                aria-label={voiceoverEnabled ? (isAr ? 'كتم التعليق الصوتي' : 'Mute voiceover') : isAr ? 'تشغيل التعليق الصوتي' : 'Unmute voiceover'}
                className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                  voiceoverEnabled
                    ? 'bg-teal-400/20 text-teal-200 border border-teal-400/40'
                    : 'bg-white/5 text-slate-400 border border-white/10'
                }`}
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  {voiceoverEnabled ? 'record_voice_over' : 'voice_over_off'}
                </span>
                <span className="whitespace-nowrap">{isAr ? 'التعليق الصوتي' : 'Voiceover'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              aria-label={isFullscreen ? (isAr ? 'إنهاء ملء الشاشة' : 'Exit fullscreen') : isAr ? 'ملء الشاشة' : 'Fullscreen'}
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                {isFullscreen ? 'fullscreen_exit' : 'fullscreen'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Clickable Chapter Pills Below the Player */}
      <div
        role="tablist"
        aria-label={isAr ? 'فصول الفيديو التعريفي' : 'Video chapters'}
        className="flex flex-wrap items-center justify-center lg:justify-start gap-1.5"
      >
        {PROMO_SCENES.map((scene) => {
          const active = hasStarted && activeScene === scene.index;
          return (
            <button
              key={scene.index}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleJumpToScene(scene.index)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
                active
                  ? 'bg-slate-900 text-teal-300 border-teal-400/60 shadow-xs'
                  : embedded
                    ? 'bg-white/90 text-slate-800 border-white/40 hover:bg-white'
                    : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:bg-light-surface-container-low'
              }`}
            >
              {scene.index + 1}. {isAr ? scene.labelAr : scene.labelEn}
            </button>
          );
        })}
      </div>
    </div>
  );

  if (embedded) {
    return playerCard;
  }

  return (
    <section
      id="promo-video-section"
      className="py-12 sm:py-16 bg-light-surface border-b border-light-outline-variant no-print"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-gutter-md lg:px-gutter-lg flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <span className="font-label text-label-sm" style={{ color: accentColor }}>
              {isAr ? 'جولة مرئية وصوتية — 90 ثانية' : 'Audio-Visual Tour — 90 Seconds'}
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
              {isAr ? 'تعرّف على جميع مميزات منصة نجاح' : 'Explore Every Feature of Najah Platform'}
            </h2>
          </div>
          <span className="font-mono text-label-sm text-light-on-surface-variant tabular-nums">
            01:30 · 8 {isAr ? 'مشاهد' : 'scenes'}
          </span>
        </div>
        {playerCard}
      </div>
    </section>
  );
};
