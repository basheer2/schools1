import React, { useState } from 'react';
import type { LivePoll, LivePollKind } from './types';

interface LivePollModalProps {
  isTeacher: boolean;
  userId: string;
  activePoll: LivePoll | null;
  isOpen: boolean;
  onCloseModal: () => void;
  onCreatePoll: (poll: LivePoll) => void;
  onVote: (pollId: string, optionId: string) => void;
  onEndPoll: (pollId: string) => void;
}

export const LivePollModal: React.FC<LivePollModalProps> = ({
  isTeacher,
  userId,
  activePoll,
  isOpen,
  onCloseModal,
  onCreatePoll,
  onVote,
  onEndPoll,
}) => {
  const [kind, setKind] = useState<LivePollKind>('boolean');
  const [question, setQuestion] = useState('');
  const [optionTexts, setOptionTexts] = useState<string[]>(['الإجابة الأولى', 'الإجابة الثانية', 'الإجابة الثالثة']);

  if (!isOpen) return null;

  const handleSubmitNewPoll = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQuestion = question.trim();
    if (!cleanQuestion) return;

    const options =
      kind === 'boolean'
        ? [
            { id: 'opt-true', label: 'صح' },
            { id: 'opt-false', label: 'خطأ' },
          ]
        : optionTexts
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 4)
            .map((label, idx) => ({ id: `opt-${idx + 1}`, label }));

    if (options.length < 2) return;

    const poll: LivePoll = {
      id: `poll-${Date.now()}`,
      question: cleanQuestion,
      kind,
      options,
      votes: {},
      createdBy: userId,
      createdAt: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
      closed: false,
    };

    onCreatePoll(poll);
    setQuestion('');
  };

  const totalVotes = activePoll ? Object.keys(activePoll.votes).length : 0;
  const userSelectedOption = activePoll ? activePoll.votes[userId] : undefined;

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="التصويت والاختبار السريع"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-lg bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant rounded-xl shadow-xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 bg-light-surface-container-low border-b border-light-outline-variant">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">
              poll
            </span>
            <h3 className="font-title text-title-md text-light-on-surface">
              {activePoll && !activePoll.closed ? 'سؤال وتصويت مباشر' : 'إنشاء تصويت أو اختبار سريع'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCloseModal}
            aria-label="إغلاق نافذة التصويت"
            className="w-8 h-8 rounded-lg hover:bg-light-surface-container inline-flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4 max-h-[80vh] overflow-y-auto">
          {/* Active or recently closed poll results */}
          {activePoll && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2 text-body-sm text-light-on-surface-variant">
                <span>
                  {activePoll.closed ? 'تصويت منتهٍ' : 'تصويت مفتوح الآن'} · {activePoll.createdAt}
                </span>
                <span className="font-label text-label-sm tabular-nums text-light-primary">
                  إجمالي المشاركين: {totalVotes}
                </span>
              </div>

              <h4 className="font-headline text-headline-sm text-light-on-surface">{activePoll.question}</h4>

              <div className="flex flex-col gap-2.5">
                {activePoll.options.map((opt) => {
                  const count = Object.values(activePoll.votes).filter((v) => v === opt.id).length;
                  const percent = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                  const isMine = userSelectedOption === opt.id;
                  const canVote = !activePoll.closed && !isTeacher;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!canVote}
                      onClick={() => canVote && onVote(activePoll.id, opt.id)}
                      className={`relative w-full text-right rounded-lg border p-3 overflow-hidden transition-colors ${
                        isMine
                          ? 'border-light-primary bg-light-primary-container/40'
                          : 'border-light-outline-variant bg-light-surface-container-low'
                      } ${canVote ? 'hover:border-light-primary cursor-pointer' : 'cursor-default'}`}
                    >
                      <div
                        className="absolute inset-y-0 right-0 bg-light-primary/15 transition-all duration-300"
                        style={{ width: `${percent}%` }}
                      />
                      <div className="relative z-10 flex items-center justify-between gap-3">
                        <span className="font-title text-title-md text-light-on-surface flex items-center gap-2">
                          {isMine && (
                            <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                              check_circle
                            </span>
                          )}
                          <span>{opt.label}</span>
                        </span>
                        <span className="font-label text-label-md tabular-nums text-light-primary">
                          {percent}% ({count})
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {isTeacher && !activePoll.closed && (
                <div className="flex justify-end pt-2 border-t border-light-outline-variant">
                  <button
                    type="button"
                    onClick={() => onEndPoll(activePoll.id)}
                    className="px-4 py-2 rounded-lg bg-error text-on-error font-label text-label-sm cursor-pointer"
                  >
                    إنهاء التصويت وإغلاق الإجابات
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Teacher Create New Poll Form */}
          {isTeacher && (!activePoll || activePoll.closed) && (
            <form onSubmit={handleSubmitNewPoll} className="flex flex-col gap-3 pt-1">
              {activePoll && activePoll.closed && (
                <div className="border-t border-light-outline-variant pt-3 font-title text-title-md text-light-primary">
                  إنشاء سؤال جديد
                </div>
              )}

              <div className="flex items-center gap-2 p-1 rounded-lg bg-light-surface-container-low border border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setKind('boolean')}
                  className={`flex-1 py-2 rounded-md font-label text-label-sm cursor-pointer ${
                    kind === 'boolean' ? 'bg-light-primary text-light-on-primary' : 'text-light-on-surface-variant'
                  }`}
                >
                  سؤال صح / خطأ
                </button>
                <button
                  type="button"
                  onClick={() => setKind('multiple')}
                  className={`flex-1 py-2 rounded-md font-label text-label-sm cursor-pointer ${
                    kind === 'multiple' ? 'bg-light-primary text-light-on-primary' : 'text-light-on-surface-variant'
                  }`}
                >
                  اختيار من متعدد
                </button>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">نص السؤال السريع *</span>
                <input
                  type="text"
                  required
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="مثال: هل يتناسب التيار المستحث طردياً مع معدل تغير التدفق؟"
                  className="px-3 py-2.5 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                />
              </label>

              {kind === 'multiple' && (
                <div className="flex flex-col gap-2">
                  <span className="font-label text-label-sm">الخيارات المتاحة (2 إلى 4 خيارات)</span>
                  {optionTexts.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        required={idx < 2}
                        value={opt}
                        onChange={(e) => {
                          const next = [...optionTexts];
                          next[idx] = e.target.value;
                          setOptionTexts(next);
                        }}
                        placeholder={`الخيار ${idx + 1}`}
                        className="flex-1 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest"
                      />
                      {optionTexts.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setOptionTexts(optionTexts.filter((_, i) => i !== idx))}
                          aria-label="حذف خيار"
                          className="p-2 rounded-lg text-error hover:bg-error-container cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      )}
                    </div>
                  ))}
                  {optionTexts.length < 4 && (
                    <button
                      type="button"
                      onClick={() => setOptionTexts([...optionTexts, `الخيار ${optionTexts.length + 1}`])}
                      className="self-start text-light-primary font-label text-label-sm hover:underline cursor-pointer"
                    >
                      + إضافة خيار رابع
                    </button>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onCloseModal}
                  className="px-4 py-2 rounded-lg border border-light-outline-variant font-label text-label-sm cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer"
                >
                  إرسال للجميع
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
