import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LiveKitRoom,
  VideoConference,
  useDataChannel,
  useLocalParticipant,
  useParticipants,
  useRoomContext,
} from '@livekit/components-react';
import '@livekit/components-styles';
import {
  RemoteTrackPublication,
  RoomEvent,
  Track,
  type MediaDeviceFailure,
  type Participant,
  type RoomOptions,
} from 'livekit-client';
import { apiFetch, ApiError } from '../api/client';
import { InteractiveWhiteboard } from './classroom/InteractiveWhiteboard';
import { LivePollModal } from './classroom/LivePollModal';
import { ParticipantsPanel } from './classroom/ParticipantsPanel';
import type {
  AttendanceSessionRecord,
  ClassroomSignal,
  ClassroomViewMode,
  LivePoll,
  WhiteboardStroke,
} from './classroom/types';

export interface VirtualClassroomProps {
  roomName: string;
  userId: string;
  userName: string;
  role: 'teacher' | 'student';
  authToken?: string;
  sessionTitle?: string;
  subjectName?: string;
  onLeave?: () => void;
}

interface TokenConnectionState {
  token: string;
  serverUrl: string;
}

const CLASSROOM_TOPIC = 'najah-classroom';
const BG_CHUNK_SIZE = 10000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function formatClockTime(date: Date): string {
  return date.toLocaleTimeString('ar-SA', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function isParticipantHost(
  participant: Pick<Participant, 'identity' | 'metadata' | 'permissions'> | undefined
): boolean {
  if (!participant) return false;
  if (participant.metadata) {
    try {
      const parsed = JSON.parse(participant.metadata) as { role?: string };
      if (parsed.role === 'teacher') return true;
    } catch {
      // ignore invalid metadata JSON
    }
  }
  return Boolean(participant.permissions?.canUpdateMetadata);
}

function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const trimmedStart = raw.replace(/^[\u0000-\u001F]+/, '');
  const safe = /^[=+\-@\t\r]/.test(trimmedStart) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadAttendanceCsv(roomName: string, records: AttendanceSessionRecord[]) {
  const headers = [
    'الاسم',
    'المعرف',
    'الصفة',
    'وقت الدخول',
    'وقت الخروج',
    'إجمالي دقائق الحضور',
    'الحالة الحالية',
  ];

  const rows = records.map((rec) => {
    const minutes = Math.max(1, Math.round(rec.accumulatedSeconds / 60));
    return [
      sanitizeCsvCell(rec.userName),
      sanitizeCsvCell(rec.userId),
      sanitizeCsvCell(rec.roleLabel),
      sanitizeCsvCell(rec.firstJoinedAt),
      sanitizeCsvCell(rec.currentlyOnline ? 'متصل حالياً' : rec.lastLeftAt || '—'),
      sanitizeCsvCell(rec.accumulatedSeconds < 60 ? `${rec.accumulatedSeconds} ثانية` : `${minutes} دقيقة`),
      sanitizeCsvCell(rec.currentlyOnline ? 'حاضر' : 'غادر'),
    ].join(',');
  });

  const csvContent = `\uFEFF${[headers.map(sanitizeCsvCell).join(','), ...rows].join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `attendance-${roomName.replace(/[^a-zA-Z0-9_-]/g, '_')}-${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface ClassroomWorkspaceProps {
  roomName: string;
  userId: string;
  userName: string;
  isTeacher: boolean;
  sessionTitle?: string;
  subjectName?: string;
  mediaNotice: string;
  onDismissMediaNotice: () => void;
  onReconnect: () => void;
  onLeave?: () => void;
}

const ClassroomWorkspace: React.FC<ClassroomWorkspaceProps> = ({
  roomName,
  userId,
  userName,
  isTeacher,
  sessionTitle,
  subjectName,
  mediaNotice,
  onDismissMediaNotice,
  onReconnect,
  onLeave,
}) => {
  const room = useRoomContext();
  const participants = useParticipants();
  const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();

  const [viewMode, setViewMode] = useState<ClassroomViewMode>('video');
  const [showParticipants, setShowParticipants] = useState<boolean>(false);
  const [audioOnlyMode, setAudioOnlyMode] = useState<boolean>(false);
  const [allowStudentsDraw, setAllowStudentsDraw] = useState<boolean>(false);
  const [strokes, setStrokes] = useState<WhiteboardStroke[]>([]);
  const [backgroundImage, setBackgroundImage] = useState<string | null>(null);
  const [raisedHands, setRaisedHands] = useState<Record<string, boolean>>({});
  const [activePoll, setActivePoll] = useState<LivePoll | null>(null);
  const [isPollModalOpen, setIsPollModalOpen] = useState<boolean>(false);
  const [classroomNotice, setClassroomNotice] = useState<string>('');
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceSessionRecord[]>([]);

  // Refs to ensure callbacks read latest state cleanly
  const allowStudentsDrawRef = useRef(allowStudentsDraw);
  const strokesRef = useRef(strokes);
  const backgroundImageRef = useRef(backgroundImage);
  const raisedHandsRef = useRef(raisedHands);
  const activePollRef = useRef(activePoll);
  const incomingBgChunksRef = useRef<
    Record<string, { total: number; parts: Record<number, string> }>
  >({});
  const attendanceMapRef = useRef<Map<string, AttendanceSessionRecord>>(new Map());
  const requestedInitialSyncRef = useRef(false);

  allowStudentsDrawRef.current = allowStudentsDraw;
  strokesRef.current = strokes;
  backgroundImageRef.current = backgroundImage;
  raisedHandsRef.current = raisedHands;
  activePollRef.current = activePoll;

  const sendSignalRef = useRef<
    ((signal: ClassroomSignal) => Promise<void>) | null
  >(null);

  const handleIncomingSignal = useCallback(
    (msg: { payload: Uint8Array; from?: Participant }) => {
      let parsed: ClassroomSignal | null = null;
      try {
        const text = decoder.decode(msg.payload);
        const candidate = JSON.parse(text);
        if (candidate && typeof candidate === 'object' && typeof candidate.type === 'string') {
          parsed = candidate as ClassroomSignal;
        }
      } catch {
        return;
      }
      if (!parsed) return;

      const senderIsAdmin = msg.from ? isParticipantHost(msg.from) : isTeacher;

      switch (parsed.type) {
        case 'hand-raise': {
          setRaisedHands((prev) => ({
            ...prev,
            [parsed.userId]: Boolean(parsed.raised),
          }));
          if (parsed.raised && isTeacher && parsed.userId !== userId) {
            setClassroomNotice(`رفع الطالب ${parsed.userName} يده لطلب الإذن.`);
          }
          break;
        }
        case 'lower-all-hands': {
          if (!senderIsAdmin) return;
          setRaisedHands({});
          setClassroomNotice('قام المعلم بإنزال جميع الأيدي المرفوعة.');
          break;
        }
        case 'mute-all-students': {
          if (!senderIsAdmin) return;
          if (!isTeacher) {
            void localParticipant.setMicrophoneEnabled(false);
            setClassroomNotice(`تم كتم ميكروفونك بواسطة المعلم (${parsed.byName}).`);
          }
          break;
        }
        case 'wb-stroke': {
          const stroke = parsed.stroke;
          if (!stroke || !Array.isArray(stroke.points) || typeof stroke.id !== 'string') return;
          if (!senderIsAdmin && !allowStudentsDrawRef.current) return;
          setStrokes((prev) => {
            if (prev.some((s) => s.id === stroke.id)) return prev;
            return [...prev.slice(-399), stroke];
          });
          break;
        }
        case 'wb-clear': {
          if (!senderIsAdmin) return;
          setStrokes([]);
          break;
        }
        case 'wb-bg': {
          if (!senderIsAdmin) return;
          if (
            parsed.imageDataUrl === null ||
            (typeof parsed.imageDataUrl === 'string' &&
              parsed.imageDataUrl.startsWith('data:image/'))
          ) {
            setBackgroundImage(parsed.imageDataUrl);
          }
          break;
        }
        case 'wb-bg-chunk': {
          if (!senderIsAdmin) return;
          const { transferId, index, total, chunk } = parsed;
          if (
            typeof transferId !== 'string' ||
            typeof chunk !== 'string' ||
            total <= 0 ||
            total > 120 ||
            index < 0 ||
            index >= total
          ) {
            return;
          }
          const store = incomingBgChunksRef.current;
          if (!store[transferId]) {
            store[transferId] = { total, parts: {} };
          }
          store[transferId].parts[index] = chunk;
          if (Object.keys(store[transferId].parts).length === total) {
            const joined = Array.from({ length: total }, (_, i) => store[transferId].parts[i] || '').join('');
            delete store[transferId];
            if (joined.startsWith('data:image/')) {
              setBackgroundImage(joined);
            }
          }
          break;
        }
        case 'wb-permission': {
          if (!senderIsAdmin) return;
          setAllowStudentsDraw(Boolean(parsed.allowStudentsDraw));
          setClassroomNotice(
            parsed.allowStudentsDraw
              ? 'سمح المعلم للطلاب بالرسم على السبورة التفاعلية.'
              : 'أعاد المعلم قفل الرسم على السبورة للمعلم فقط.'
          );
          break;
        }
        case 'poll-create': {
          if (!senderIsAdmin) return;
          setActivePoll(parsed.poll);
          setIsPollModalOpen(true);
          break;
        }
        case 'poll-vote': {
          const { pollId, optionId, voterId } = parsed;
          setActivePoll((prev) => {
            if (!prev || prev.id !== pollId || prev.closed) return prev;
            if (!prev.options.some((o) => o.id === optionId)) return prev;
            return {
              ...prev,
              votes: {
                ...prev.votes,
                [voterId]: optionId,
              },
            };
          });
          break;
        }
        case 'poll-close': {
          if (!senderIsAdmin) return;
          setActivePoll((prev) =>
            prev && prev.id === parsed.pollId ? { ...prev, closed: true } : prev
          );
          break;
        }
        case 'state-sync-request': {
          if (!isTeacher || parsed.requesterId === userId) return;
          const responseSignal: ClassroomSignal = {
            type: 'state-sync-response',
            targetId: parsed.requesterId,
            allowStudentsDraw: allowStudentsDrawRef.current,
            strokes: strokesRef.current.slice(-250),
            raisedHands: raisedHandsRef.current,
            activePoll: activePollRef.current,
          };
          void sendSignalRef.current?.(responseSignal);
          if (backgroundImageRef.current) {
            void sendBackgroundImageOverDataChannel(backgroundImageRef.current);
          }
          break;
        }
        case 'state-sync-response': {
          if (!senderIsAdmin) return;
          if (parsed.targetId && parsed.targetId !== userId) return;
          setAllowStudentsDraw(Boolean(parsed.allowStudentsDraw));
          if (Array.isArray(parsed.strokes)) {
            setStrokes((prev) => {
              const known = new Set(prev.map((s) => s.id));
              const merged = [...prev];
              for (const s of parsed.strokes) {
                if (!known.has(s.id)) merged.push(s);
              }
              return merged;
            });
          }
          if (parsed.raisedHands && typeof parsed.raisedHands === 'object') {
            setRaisedHands((prev) => ({ ...parsed.raisedHands, ...prev }));
          }
          if (parsed.activePoll) {
            setActivePoll(parsed.activePoll);
          }
          break;
        }
      }
    },
    [isTeacher, localParticipant, userId]
  );

  const { send } = useDataChannel(CLASSROOM_TOPIC, handleIncomingSignal);

  const publishSignal = useCallback(
    async (signal: ClassroomSignal) => {
      try {
        const bytes = encoder.encode(JSON.stringify(signal));
        await send(bytes, { reliable: true });
      } catch {
        // Ignore transient disconnect while sending
      }
    },
    [send]
  );

  sendSignalRef.current = publishSignal;

  const sendBackgroundImageOverDataChannel = useCallback(
    async (imageDataUrl: string | null) => {
      if (!imageDataUrl || imageDataUrl.length <= BG_CHUNK_SIZE) {
        await publishSignal({
          type: 'wb-bg',
          imageDataUrl,
          byUserId: userId,
        });
        return;
      }

      const transferId = `bg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const total = Math.ceil(imageDataUrl.length / BG_CHUNK_SIZE);
      for (let index = 0; index < total; index++) {
        const chunk = imageDataUrl.slice(index * BG_CHUNK_SIZE, (index + 1) * BG_CHUNK_SIZE);
        await publishSignal({
          type: 'wb-bg-chunk',
          transferId,
          index,
          total,
          chunk,
          byUserId: userId,
        });
      }
    },
    [publishSignal, userId]
  );

  // Request current classroom state once connected as student
  useEffect(() => {
    if (isTeacher || requestedInitialSyncRef.current || participants.length === 0) return;
    requestedInitialSyncRef.current = true;
    const timer = window.setTimeout(() => {
      void publishSignal({
        type: 'state-sync-request',
        requesterId: userId,
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [isTeacher, participants.length, publishSignal, userId]);

  // Audio-only low bandwidth mode: stop subscribing to remote video tracks
  useEffect(() => {
    const syncRemoteVideoSubscriptions = () => {
      room.remoteParticipants.forEach((remote) => {
        remote.trackPublications.forEach((pub) => {
          if (pub instanceof RemoteTrackPublication && pub.kind === Track.Kind.Video) {
            pub.setSubscribed(!audioOnlyMode);
          }
        });
      });
    };

    syncRemoteVideoSubscriptions();

    if (!audioOnlyMode) return;

    const handleTrackPublished = (pub: RemoteTrackPublication) => {
      if (pub.kind === Track.Kind.Video) {
        pub.setSubscribed(false);
      }
    };

    room.on(RoomEvent.TrackPublished, handleTrackPublished);
    return () => {
      room.off(RoomEvent.TrackPublished, handleTrackPublished);
    };
  }, [audioOnlyMode, room]);

  // Auto Attendance Session Tracker
  useEffect(() => {
    const nowMs = Date.now();
    const nowLabel = formatClockTime(new Date(nowMs));
    const map = attendanceMapRef.current;
    const presentIds = new Set(participants.map((p) => p.identity));

    // Mark joins and stay updates
    participants.forEach((p) => {
      const id = p.identity;
      const isHost = isParticipantHost(p) || (id === userId && isTeacher);
      const roleLabel = isHost ? 'معلم' : 'طالب';
      const displayName = p.name || id;
      const existing = map.get(id);

      if (!existing) {
        map.set(id, {
          userId: id,
          userName: displayName,
          roleLabel,
          firstJoinedAt: nowLabel,
          lastJoinedMs: nowMs,
          lastLeftAt: '',
          accumulatedSeconds: 0,
          currentlyOnline: true,
        });
      } else {
        existing.userName = displayName;
        existing.roleLabel = roleLabel;
        if (!existing.currentlyOnline) {
          existing.currentlyOnline = true;
          existing.lastJoinedMs = nowMs;
        } else if (existing.lastJoinedMs !== null) {
          const delta = Math.max(0, Math.floor((nowMs - existing.lastJoinedMs) / 1000));
          existing.accumulatedSeconds += delta;
          existing.lastJoinedMs = nowMs;
        }
      }
    });

    // Mark leaves
    map.forEach((rec, id) => {
      if (!presentIds.has(id) && rec.currentlyOnline) {
        if (rec.lastJoinedMs !== null) {
          rec.accumulatedSeconds += Math.max(0, Math.floor((nowMs - rec.lastJoinedMs) / 1000));
        }
        rec.currentlyOnline = false;
        rec.lastJoinedMs = null;
        rec.lastLeftAt = nowLabel;
      }
    });

    setAttendanceRecords(Array.from(map.values()));
  }, [isTeacher, participants, userId]);

  // Periodic duration ticker for online attendees
  useEffect(() => {
    const interval = window.setInterval(() => {
      const nowMs = Date.now();
      const map = attendanceMapRef.current;
      let changed = false;
      map.forEach((rec) => {
        if (rec.currentlyOnline && rec.lastJoinedMs !== null) {
          const delta = Math.floor((nowMs - rec.lastJoinedMs) / 1000);
          if (delta >= 1) {
            rec.accumulatedSeconds += delta;
            rec.lastJoinedMs = nowMs;
            changed = true;
          }
        }
      });
      if (changed) {
        setAttendanceRecords(Array.from(map.values()));
      }
    }, 5000);

    return () => window.clearInterval(interval);
  }, []);

  const isLocalHandRaised = Boolean(raisedHands[userId]);
  const raisedHandsCount = useMemo(
    () => participants.filter((p) => raisedHands[p.identity]).length,
    [participants, raisedHands]
  );

  const handleToggleHandRaise = () => {
    const nextRaised = !isLocalHandRaised;
    setRaisedHands((prev) => ({ ...prev, [userId]: nextRaised }));
    void publishSignal({
      type: 'hand-raise',
      userId,
      userName,
      raised: nextRaised,
      timestamp: Date.now(),
    });
  };

  const handleLowerAllHands = () => {
    if (!isTeacher) return;
    setRaisedHands({});
    void publishSignal({
      type: 'lower-all-hands',
      byUserId: userId,
    });
  };

  const handleMuteAllStudents = () => {
    if (!isTeacher) return;
    void publishSignal({
      type: 'mute-all-students',
      byUserId: userId,
      byName: userName,
    });
    setClassroomNotice('تم إرسال أمر كتم الميكروفونات لجميع الطلاب فوراً.');
  };

  const handleAddStroke = (stroke: WhiteboardStroke) => {
    setStrokes((prev) => [...prev.slice(-399), stroke]);
    void publishSignal({
      type: 'wb-stroke',
      stroke,
    });
  };

  const handleClearBoard = () => {
    if (!isTeacher) return;
    setStrokes([]);
    void publishSignal({
      type: 'wb-clear',
      byUserId: userId,
    });
  };

  const handleBackgroundChange = (imageDataUrl: string | null) => {
    if (!isTeacher) return;
    setBackgroundImage(imageDataUrl);
    void sendBackgroundImageOverDataChannel(imageDataUrl);
  };

  const handleToggleStudentDraw = (allowed: boolean) => {
    if (!isTeacher) return;
    setAllowStudentsDraw(allowed);
    void publishSignal({
      type: 'wb-permission',
      allowStudentsDraw: allowed,
      byUserId: userId,
    });
  };

  const handleCreatePoll = (poll: LivePoll) => {
    if (!isTeacher) return;
    setActivePoll(poll);
    void publishSignal({
      type: 'poll-create',
      poll,
    });
  };

  const handleVotePoll = (pollId: string, optionId: string) => {
    setActivePoll((prev) => {
      if (!prev || prev.id !== pollId || prev.closed) return prev;
      return {
        ...prev,
        votes: {
          ...prev.votes,
          [userId]: optionId,
        },
      };
    });
    void publishSignal({
      type: 'poll-vote',
      pollId,
      optionId,
      voterId: userId,
    });
  };

  const handleEndPoll = (pollId: string) => {
    if (!isTeacher) return;
    setActivePoll((prev) => (prev && prev.id === pollId ? { ...prev, closed: true } : prev));
    void publishSignal({
      type: 'poll-close',
      pollId,
    });
  };

  const handleToggleAudioOnly = () => {
    const next = !audioOnlyMode;
    setAudioOnlyMode(next);
    setClassroomNotice(
      next
        ? 'تم تفعيل وضع توفير البيانات الفائق: تم إيقاف استقبال الفيديو والاكتفاء بالصوت والسبورة.'
        : 'تم إيقاف وضع توفير البيانات واستئناف بث الفيديو.'
    );
  };

  const handleExportAttendanceCsv = () => {
    const nowMs = Date.now();
    const snapshot = Array.from(attendanceMapRef.current.values()).map((rec) => {
      if (rec.currentlyOnline && rec.lastJoinedMs !== null) {
        return {
          ...rec,
          accumulatedSeconds:
            rec.accumulatedSeconds + Math.max(0, Math.floor((nowMs - rec.lastJoinedMs) / 1000)),
        };
      }
      return rec;
    });
    downloadAttendanceCsv(roomName, snapshot);
  };

  return (
    <div className="flex flex-col w-full">
      {/* Unified RTL Arabic Classroom Toolbar */}
      <div
        dir="rtl"
        className="flex flex-col gap-3 px-gutter-md py-3 bg-dark-surface-container-low border-b border-dark-outline-variant"
      >
        {/* Top Row: Session Title, Live Attendance Count & Primary Exit Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-dark-on-surface-variant font-label text-label-sm">
              <span className="inline-flex items-center gap-1.5 text-dark-secondary font-bold">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  podcasts
                </span>
                <span>بث LiveKit المباشر</span>
              </span>
              <span aria-hidden="true">·</span>
              <span dir="ltr" className="font-mono text-xs text-dark-on-surface-variant">
                {roomName}
              </span>
              {subjectName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{subjectName}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-dark-on-surface font-bold tabular-nums">
                <span className="material-symbols-outlined text-title-md text-dark-secondary" aria-hidden="true">
                  groups
                </span>
                <span>الحضور: {participants.length}</span>
              </span>
            </div>
            <h3 className="font-title text-title-md text-dark-on-surface truncate">
              {sessionTitle || roomName}
            </h3>
            <div className="font-body text-body-sm text-dark-on-surface-variant flex flex-wrap items-center gap-2">
              <span>{userName}</span>
              <span aria-hidden="true">·</span>
              <span>
                {isTeacher
                  ? 'المعلم (تحكم كامل بالصف والسبورة)'
                  : 'طالب (الكاميرا والميكروفون مغلقان افتراضياً)'}
              </span>
              {isLocalHandRaised && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-label text-label-sm">
                  <span className="material-symbols-outlined text-label-md" aria-hidden="true">
                    front_hand
                  </span>
                  <span>يدك مرفوعة الآن</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onReconnect}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-dark-surface-container text-dark-on-surface hover:bg-dark-surface-container-high font-label text-label-sm cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                refresh
              </span>
              <span>إعادة الاتصال</span>
            </button>

            {onLeave && (
              <button
                type="button"
                onClick={onLeave}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-error text-on-error hover:opacity-95 font-label text-label-sm cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  call_end
                </span>
                <span>مغادرة الحصة</span>
              </button>
            )}
          </div>
        </div>

        {/* Second Row: Mode Switchers & Classroom Interactive Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-dark-outline-variant/60">
          {/* View Toggle: Video vs Whiteboard */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-dark-surface-container">
              <button
                type="button"
                onClick={() => setViewMode('video')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-label text-label-sm cursor-pointer whitespace-nowrap ${
                  viewMode === 'video'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  videocam
                </span>
                <span>شاشة الفيديو</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('whiteboard')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-label text-label-sm cursor-pointer whitespace-nowrap ${
                  viewMode === 'whiteboard'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-dark-on-surface-variant hover:text-dark-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  draw
                </span>
                <span>السبورة التفاعلية</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowParticipants((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-label text-label-sm cursor-pointer whitespace-nowrap ${
                showParticipants
                  ? 'bg-dark-secondary text-dark-on-secondary'
                  : 'bg-dark-surface-container text-dark-on-surface hover:bg-dark-surface-container-high'
              }`}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                groups
              </span>
              <span className="tabular-nums">قائمة الحضور ({participants.length})</span>
              {raisedHandsCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-bold text-xs tabular-nums">
                  ✋ {raisedHandsCount}
                </span>
              )}
            </button>
          </div>

          {/* Interactive Actions: Hand Raise, Mute All, Data Saver, Poll, CSV */}
          <div className="flex flex-wrap items-center gap-2">
            {!isTeacher && (
              <button
                type="button"
                onClick={handleToggleHandRaise}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-label text-label-sm cursor-pointer whitespace-nowrap ${
                  isLocalHandRaised
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-dark-surface-container text-dark-on-surface hover:bg-dark-surface-container-high'
                }`}
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  front_hand
                </span>
                <span>{isLocalHandRaised ? 'إنزال يدي' : 'رفع اليد'}</span>
              </button>
            )}

            {isTeacher && raisedHandsCount > 0 && (
              <button
                type="button"
                onClick={handleLowerAllHands}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 text-white font-label text-label-sm cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  do_not_touch
                </span>
                <span>إنزال جميع الأيدي ({raisedHandsCount})</span>
              </button>
            )}

            {isTeacher && (
              <button
                type="button"
                onClick={handleMuteAllStudents}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-error-container text-on-error-container hover:opacity-95 font-label text-label-sm cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  mic_off
                </span>
                <span>كتم صوت الجميع</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleAudioOnly}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-label text-label-sm cursor-pointer whitespace-nowrap ${
                audioOnlyMode
                  ? 'bg-emerald-600 text-white'
                  : 'bg-dark-surface-container text-dark-on-surface hover:bg-dark-surface-container-high'
              }`}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                {audioOnlyMode ? 'data_saver_on' : 'network_check'}
              </span>
              <span>{audioOnlyMode ? 'وضع توفير البيانات (مفعّل)' : 'وضع توفير البيانات'}</span>
            </button>

            {(isTeacher || activePoll) && (
              <button
                type="button"
                onClick={() => setIsPollModalOpen(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-label text-label-sm cursor-pointer whitespace-nowrap ${
                  activePoll && !activePoll.closed
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-dark-surface-container text-dark-on-surface hover:bg-dark-surface-container-high'
                }`}
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  poll
                </span>
                <span>{isTeacher ? 'تصويت سريع' : 'التصويت الحالي'}</span>
              </button>
            )}

            {isTeacher && (
              <button
                type="button"
                onClick={handleExportAttendanceCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-dark-surface-container text-dark-secondary hover:bg-dark-surface-container-high font-label text-label-sm cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  download
                </span>
                <span>تصدير كشف الحضور (CSV)</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Notices */}
      {(mediaNotice || classroomNotice) && (
        <div
          dir="rtl"
          role="status"
          className="px-gutter-md py-2 bg-dark-surface-container text-dark-secondary border-b border-dark-outline-variant flex items-center justify-between gap-2 font-body text-body-sm"
        >
          <span>{classroomNotice || mediaNotice}</span>
          <button
            type="button"
            onClick={() => {
              setClassroomNotice('');
              onDismissMediaNotice();
            }}
            aria-label="إغلاق التنبيه"
            className="cursor-pointer text-dark-on-surface-variant hover:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {/* Main Responsive Stage + Optional Participants Drawer */}
      <div className="flex flex-col lg:flex-row w-full bg-dark-surface-container-lowest">
        {showParticipants && (
          <ParticipantsPanel
            participants={participants}
            localIdentity={userId}
            isLocalTeacher={isTeacher}
            raisedHands={raisedHands}
            attendanceRecords={attendanceRecords}
            onLowerAllHands={handleLowerAllHands}
            onExportCsv={handleExportAttendanceCsv}
            onClose={() => setShowParticipants(false)}
          />
        )}

        <div className="flex-1 min-w-0">
          {/* Keep VideoConference mounted so RoomAudioRenderer stays active even on Whiteboard / Audio-Only */}
          <div
            dir="ltr"
            className={
              viewMode === 'video' && !audioOnlyMode
                ? 'w-full h-[540px] sm:h-[600px] min-h-[440px]'
                : 'hidden'
            }
          >
            <VideoConference />
          </div>

          {/* Audio-Only Data Saver Stage */}
          {viewMode === 'video' && audioOnlyMode && (
            <div
              dir="rtl"
              className="w-full min-h-[440px] sm:min-h-[540px] flex flex-col items-center justify-center gap-4 p-gutter-xl text-center bg-dark-surface-container-lowest"
            >
              <div className="w-16 h-16 rounded-full bg-emerald-600/20 text-emerald-400 flex items-center justify-center">
                <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
                  graphic_eq
                </span>
              </div>
              <div className="max-w-lg flex flex-col gap-1.5">
                <h4 className="font-title text-headline-sm text-dark-on-surface">
                  وضع توفير الإنترنت الفائق مفعّل (صوت وسبورة فقط)
                </h4>
                <p className="font-body text-body-md text-dark-on-surface-variant">
                  تم إيقاف استقبال مسارات الفيديو لتقليل استهلاك البيانات وضمان استقرار صوت المعلم
                  وتفاعل السبورة حتى مع الشبكات الضعيفة.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg font-label text-label-md cursor-pointer ${
                    isMicrophoneEnabled
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-dark-surface-container text-dark-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    {isMicrophoneEnabled ? 'mic' : 'mic_off'}
                  </span>
                  <span>{isMicrophoneEnabled ? 'الميكروفون مفعّل (إغلاق)' : 'فتح الميكروفون'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('whiteboard')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-md cursor-pointer"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    draw
                  </span>
                  <span>الانتقال إلى السبورة التفاعلية</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleAudioOnly}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-dark-outline text-dark-on-surface font-label text-label-md cursor-pointer"
                >
                  <span>استعادة بث الفيديو</span>
                </button>
              </div>
            </div>
          )}

          {/* Interactive Synchronized Whiteboard */}
          {viewMode === 'whiteboard' && (
            <InteractiveWhiteboard
              isTeacher={isTeacher}
              userId={userId}
              allowStudentsDraw={allowStudentsDraw}
              strokes={strokes}
              backgroundImage={backgroundImage}
              onAddStroke={handleAddStroke}
              onClearBoard={handleClearBoard}
              onBackgroundChange={handleBackgroundChange}
              onToggleStudentDraw={handleToggleStudentDraw}
            />
          )}
        </div>
      </div>

      {/* Live Poll Modal */}
      <LivePollModal
        isTeacher={isTeacher}
        userId={userId}
        activePoll={activePoll}
        isOpen={isPollModalOpen}
        onCloseModal={() => setIsPollModalOpen(false)}
        onCreatePoll={handleCreatePoll}
        onVote={handleVotePoll}
        onEndPoll={handleEndPoll}
      />
    </div>
  );
};

export const VirtualClassroom: React.FC<VirtualClassroomProps> = ({
  roomName,
  userId,
  userName,
  role,
  authToken,
  sessionTitle,
  subjectName,
  onLeave,
}) => {
  const [connection, setConnection] = useState<TokenConnectionState | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [mediaNotice, setMediaNotice] = useState<string>('');
  const [retryNonce, setRetryNonce] = useState<number>(0);

  const onLeaveRef = useRef(onLeave);
  useEffect(() => {
    onLeaveRef.current = onLeave;
  }, [onLeave]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadLocalToken() {
      setLoading(true);
      setErrorMessage('');
      setMediaNotice('');
      setConnection(null);

      try {
        const payload = await apiFetch<{ token?: string; serverUrl?: string }>(
          '/api/livekit/token',
          {
            method: 'POST',
            body: JSON.stringify({
              room_name: roomName,
              user_id: userId,
              user_name: userName,
              role,
            }),
            signal: controller.signal,
          },
          authToken,
          { silent: true }
        );

        const token = typeof payload.token === 'string' ? payload.token.trim() : '';
        const serverUrl = typeof payload.serverUrl === 'string' ? payload.serverUrl.trim() : '';

        if (!token || !serverUrl) {
          throw new Error('استجابة توليد تصريح LiveKit المحلي غير مكتملة.');
        }

        if (active) {
          setConnection({ token, serverUrl });
        }
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === 'AbortError')) return;
        const message =
          err instanceof ApiError
            ? err.message
            : err instanceof Error && err.message
              ? err.message
              : 'حدث خطأ غير متوقع أثناء توليد تصريح الاتصال بالحصة المباشرة.';
        setErrorMessage(message);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadLocalToken();

    return () => {
      active = false;
      controller.abort();
    };
  }, [roomName, userId, userName, role, authToken, retryNonce]);

  const roomOptions = useMemo<RoomOptions>(
    () => ({
      adaptiveStream: true,
      dynacast: true,
      publishDefaults: {
        simulcast: true,
      },
    }),
    []
  );

  const handleMediaFailure = (failure?: MediaDeviceFailure) => {
    setMediaNotice(
      `تنبيه الوسائط (${failure ?? 'device'}): تأكد من منح المتصفح إذن الوصول إلى الكاميرا والميكروفون، ويمكنك الاستمرار في متابعة البث.`
    );
  };

  const isTeacher = role === 'teacher';

  return (
    <section
      id="active-livekit-stage"
      aria-label="قاعة البث المباشر LiveKit"
      className="bg-dark-surface text-dark-on-surface border border-dark-outline-variant rounded-lg overflow-hidden shadow-md flex flex-col"
    >
      {/* Loading State */}
      {loading && (
        <div
          dir="rtl"
          className="w-full h-[560px] flex flex-col items-center justify-center gap-3 p-gutter-lg bg-dark-surface-container-lowest text-center"
        >
          <span
            className="material-symbols-outlined text-headline-lg text-dark-secondary animate-spin"
            aria-hidden="true"
          >
            progress_activity
          </span>
          <p className="font-title text-title-md text-dark-on-surface">
            جاري تجهيز قاعة البث المباشر والحصول على تصريح الاتصال...
          </p>
          <p className="font-body text-body-sm text-dark-on-surface-variant">
            الغرفة: <span dir="ltr">{roomName}</span>
          </p>
        </div>
      )}

      {/* Error State */}
      {!loading && errorMessage && (
        <div
          dir="rtl"
          role="alert"
          className="w-full min-h-[420px] flex flex-col items-center justify-center gap-4 p-gutter-xl bg-dark-surface-container-lowest text-center"
        >
          <span className="material-symbols-outlined text-headline-lg text-error" aria-hidden="true">
            error_outline
          </span>
          <div className="max-w-lg flex flex-col gap-1">
            <h4 className="font-title text-title-lg text-dark-on-surface">
              تعذر الاتصال بغرفة الحصة المباشرة
            </h4>
            <p className="font-body text-body-md text-dark-on-surface-variant">{errorMessage}</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-md cursor-pointer"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                refresh
              </span>
              <span>إعادة المحاولة</span>
            </button>
            {onLeave && (
              <button
                type="button"
                onClick={() => onLeaveRef.current?.()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-dark-outline text-dark-on-surface font-label text-label-md cursor-pointer"
              >
                <span>مغادرة الحصة</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Active LiveKit Interactive Classroom */}
      {!loading && !errorMessage && connection && (
        <LiveKitRoom
          data-lk-theme="default"
          serverUrl={connection.serverUrl}
          token={connection.token}
          connect={true}
          video={isTeacher}
          audio={isTeacher}
          options={roomOptions}
          onMediaDeviceFailure={handleMediaFailure}
          onError={(err) => {
            setErrorMessage(err.message || 'انقطع الاتصال بخادم البث المباشر LiveKit.');
          }}
          onDisconnected={() => {
            onLeaveRef.current?.();
          }}
          className="w-full flex flex-col"
        >
          <ClassroomWorkspace
            roomName={roomName}
            userId={userId}
            userName={userName}
            isTeacher={isTeacher}
            sessionTitle={sessionTitle}
            subjectName={subjectName}
            mediaNotice={mediaNotice}
            onDismissMediaNotice={() => setMediaNotice('')}
            onReconnect={() => setRetryNonce((n) => n + 1)}
            onLeave={() => onLeaveRef.current?.()}
          />
        </LiveKitRoom>
      )}
    </section>
  );
};
