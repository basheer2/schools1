import React from 'react';
import type { LocalParticipant, RemoteParticipant } from 'livekit-client';
import type { AttendanceSessionRecord } from './types';

interface ParticipantsPanelProps {
  participants: (RemoteParticipant | LocalParticipant)[];
  localIdentity: string;
  isLocalTeacher: boolean;
  raisedHands: Record<string, boolean>;
  attendanceRecords: AttendanceSessionRecord[];
  onLowerAllHands: () => void;
  onExportCsv: () => void;
  onClose: () => void;
}

export const ParticipantsPanel: React.FC<ParticipantsPanelProps> = ({
  participants,
  localIdentity,
  isLocalTeacher,
  raisedHands,
  attendanceRecords,
  onLowerAllHands,
  onExportCsv,
  onClose,
}) => {
  const raisedCount = participants.filter((p) => raisedHands[p.identity]).length;

  return (
    <aside
      dir="rtl"
      aria-label="قائمة الحضور المباشر"
      className="w-full lg:w-80 shrink-0 bg-dark-surface-container-low border-t lg:border-t-0 lg:border-r border-dark-outline-variant flex flex-col max-h-[600px]"
    >
      <div className="px-4 py-3 border-b border-dark-outline-variant flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-title-lg text-dark-secondary" aria-hidden="true">
            groups
          </span>
          <h4 className="font-title text-title-md text-dark-on-surface tabular-nums">
            المتواجدون الآن ({participants.length})
          </h4>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق قائمة الحضور"
          className="w-8 h-8 rounded-lg hover:bg-dark-surface-container inline-flex items-center justify-center text-dark-on-surface-variant cursor-pointer"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            close
          </span>
        </button>
      </div>

      {isLocalTeacher && (
        <div className="px-4 py-2.5 border-b border-dark-outline-variant flex flex-wrap items-center gap-2 bg-dark-surface-container">
          {raisedCount > 0 && (
            <button
              type="button"
              onClick={onLowerAllHands}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 text-white font-label text-label-sm cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                do_not_touch
              </span>
              <span>إنزال جميع الأيدي ({raisedCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-sm cursor-pointer whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              download
            </span>
            <span>تصدير كشف الحضور (CSV)</span>
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto divide-y divide-dark-outline-variant">
        {participants.map((p) => {
          const isMe = p.identity === localIdentity;
          let metadataIsTeacher = false;
          if (p.metadata) {
            try {
              const parsedMeta = JSON.parse(p.metadata) as { role?: string };
              metadataIsTeacher = parsedMeta.role === 'teacher';
            } catch {
              metadataIsTeacher = false;
            }
          }
          const isHost =
            metadataIsTeacher ||
            Boolean(p.permissions?.canUpdateMetadata) ||
            (isMe && isLocalTeacher);
          const handRaised = Boolean(raisedHands[p.identity]);
          const micOn = p.isMicrophoneEnabled;

          return (
            <div key={p.identity} className="px-4 py-3 flex items-center justify-between gap-2">
              <div className="min-w-0 flex flex-col gap-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="font-title text-title-md text-dark-on-surface truncate">
                    {p.name || p.identity}
                    {isMe ? ' (أنت)' : ''}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-body text-body-sm text-dark-on-surface-variant">
                  <span className={isHost ? 'text-dark-secondary font-bold' : ''}>
                    {isHost ? 'المعلم / المشرف' : 'طالب'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span dir="ltr" className="font-mono text-xs truncate">
                    {p.identity}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {handRaised && (
                  <span
                    title="يطلب الإذن بالحديث"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-500/20 text-amber-300 font-label text-label-sm"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      front_hand
                    </span>
                    <span>يد مرفوعة</span>
                  </span>
                )}
                <span
                  aria-label={micOn ? 'الميكروفون مفعل' : 'الميكروفون مكتوم'}
                  className={`material-symbols-outlined text-title-md ${
                    micOn ? 'text-dark-secondary' : 'text-dark-on-surface-variant'
                  }`}
                >
                  {micOn ? 'mic' : 'mic_off'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="px-4 py-2.5 border-t border-dark-outline-variant bg-dark-surface-container text-dark-on-surface-variant font-body text-body-sm tabular-nums flex items-center justify-between">
        <span>إجمالي سجل الجلسة:</span>
        <span>{attendanceRecords.length} مشارك</span>
      </div>
    </aside>
  );
};
