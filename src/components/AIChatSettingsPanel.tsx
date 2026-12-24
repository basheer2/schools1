import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Download,
  RefreshCw,
  Save,
  Search,
  AlertCircle,
  Users,
} from 'lucide-react';
import { apiFetch, ApiError } from '../api/client';
import type { AIChatLead, AIChatScope, AIChatSettings } from '../types';
import {
  buildAIChatLeadsCsv,
  DEFAULT_PLATFORM_AI_SETTINGS,
  DEFAULT_SCHOOL_AI_SETTINGS,
} from '../utils/aiChatUtils';

interface AIChatSettingsPanelProps {
  scope: AIChatScope;
  token: string;
  schoolName?: string;
}

interface AIChatAdminPayload {
  settings: AIChatSettings;
  leads: AIChatLead[];
  totalLeads: number;
}

export const AIChatSettingsPanel: React.FC<AIChatSettingsPanelProps> = ({
  scope,
  token,
  schoolName,
}) => {
  const endpoint =
    scope === 'platform' ? '/api/owner/ai-chat' : '/api/principal/ai-chat';
  const fallbackSettings =
    scope === 'platform' ? DEFAULT_PLATFORM_AI_SETTINGS : DEFAULT_SCHOOL_AI_SETTINGS;

  const [settings, setSettings] = useState<AIChatSettings>(fallbackSettings);
  const [leads, setLeads] = useState<AIChatLead[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch<AIChatAdminPayload>(endpoint, {}, token);
      setSettings(res.settings || fallbackSettings);
      setLeads(Array.isArray(res.leads) ? res.leads : []);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'تعذر تحميل إعدادات المساعد الذكي وسجل الزوار.'
      );
    } finally {
      setLoading(false);
    }
  }, [endpoint, token, fallbackSettings]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await apiFetch<{ ok: boolean; settings: AIChatSettings }>(
        endpoint,
        {
          method: 'PUT',
          body: JSON.stringify(settings),
        },
        token,
        { successMessage: 'تم حفظ إعدادات المساعد الذكي بنجاح.' }
      );
      setSettings(res.settings);
      setSuccessMsg('تم حفظ إعدادات المساعد الذكي بنجاح.');
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'تعذر حفظ الإعدادات حالياً.'
      );
    } finally {
      setSaving(false);
    }
  };

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter(
      (lead) =>
        lead.name.toLowerCase().includes(q) ||
        lead.email.toLowerCase().includes(q) ||
        (lead.lastMessage || '').toLowerCase().includes(q)
    );
  }, [leads, searchQuery]);

  const handleExportCsv = () => {
    const csv = buildAIChatLeadsCsv(filteredLeads);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const prefix = scope === 'platform' ? 'najah-platform' : 'school';
    link.download = `${prefix}-ai-chat-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="ai-chatbot-settings"
      dir="rtl"
      className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-lg shadow-sm flex flex-col gap-gutter-md"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-light-outline-variant pb-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-lg bg-light-primary/10 text-light-primary border border-light-outline-variant flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-0.5">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              إعدادات المساعد الذكي (AI Chatbot)
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              {scope === 'platform'
                ? 'تحكم في ظهور المساعد الذكي في الصفحة الرئيسية للمنصة، وأضف معلومات الدعم والباقات، واستعرض سجل الزوار.'
                : `تحكم في المساعد الذكي لبوابة ${schoolName || 'مدرستك'} فقط، وزوّده بقاعدة معرفة خاصة (مواعيد الدوام، خصومات الإخوة، العنوان).`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-label text-label-sm text-light-on-surface cursor-pointer self-start sm:self-center disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>تحديث</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 text-red-800 px-3.5 py-2.5 text-body-sm font-body flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 px-3.5 py-2.5 text-body-sm font-body flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Configuration Form */}
      <form onSubmit={handleSave} className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4 p-3.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low/50">
          <div className="flex flex-col gap-0.5">
            <span className="font-title text-title-sm text-light-on-surface">
              تفعيل أيقونة المساعد الذكي للزوار
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              عند التعطيل ستختفي أيقونة المحادثة الذكية فوراً من الواجهة العامة.
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.enabled}
            aria-label="تفعيل المساعد الذكي"
            onClick={() => setSettings((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 border ${
              settings.enabled
                ? 'bg-emerald-600 border-emerald-700'
                : 'bg-light-surface-container-high border-light-outline'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow transition-transform mt-0.5 ${
                settings.enabled ? '-translate-x-0.5' : '-translate-x-6'
              }`}
            />
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={`ai-welcome-${scope}`}
            className="font-label text-label-md text-light-on-surface"
          >
            رسالة الترحيب بعد تسجيل دخول الزائر
          </label>
          <input
            id={`ai-welcome-${scope}`}
            type="text"
            maxLength={400}
            value={settings.welcomeMessage}
            onChange={(e) =>
              setSettings((prev) => ({ ...prev, welcomeMessage: e.target.value }))
            }
            className="w-full h-11 px-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={`ai-kb-${scope}`}
            className="font-label text-label-md text-light-on-surface"
          >
            قاعدة المعرفة والأسئلة الشائعة المخصصة (Knowledge Base)
          </label>
          <textarea
            id={`ai-kb-${scope}`}
            rows={5}
            maxLength={6000}
            value={settings.customKnowledgeBase}
            onChange={(e) =>
              setSettings((prev) => ({ ...prev, customKnowledgeBase: e.target.value }))
            }
            placeholder={
              scope === 'platform'
                ? 'مثال: أوقات عمل الدعم الفني من 8 صباحاً حتى 6 مساءً، نقدم خصم 15% للاشتراك السنوي...'
                : 'مثال: مواعيد الدوام من 7:30 صباحاً حتى 1:30 ظهراً، خصم 10% للأخ الثالث، العنوان صنعاء شارع حدة...'
            }
            className="w-full p-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary leading-relaxed"
          />
          <span className="font-body text-label-sm text-light-on-surface-variant">
            يُمرر هذا النص مباشرةً لتوجيه ردود المساعد الذكي بدقة دون تسريب أي بيانات أخرى. ({settings.customKnowledgeBase.length}/6000)
          </span>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || loading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-light-primary text-white font-label text-label-md hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>{saving ? 'جارٍ الحفظ...' : 'حفظ إعدادات المساعد الذكي'}</span>
          </button>
        </div>
      </form>

      {/* AI Chat Leads Log */}
      <div className="border-t border-light-outline-variant pt-5 flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-light-primary shrink-0" aria-hidden="true" />
            <h3 className="font-title text-title-md text-light-on-surface">
              سجل زوار المحادثة الذكية (AI Chat Leads)
            </h3>
            <span className="px-2 py-0.5 rounded-md border border-light-outline-variant bg-light-surface-container-low font-label text-label-sm text-light-on-surface tabular-nums">
              {leads.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="w-4 h-4 text-light-on-surface-variant absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث بالاسم أو البريد..."
                className="h-9 pr-9 pl-3 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest font-body text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredLeads.length === 0}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low hover:bg-light-surface-container font-label text-label-sm text-light-on-surface cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>تصدير CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border border-light-outline-variant rounded-lg">
          <table className="w-full text-right border-collapse">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr className="font-label text-label-sm text-light-on-surface-variant">
                <th className="py-2.5 px-3 whitespace-nowrap">الزائر</th>
                <th className="py-2.5 px-3 whitespace-nowrap">البريد الإلكتروني</th>
                <th className="py-2.5 px-3 whitespace-nowrap">الرسائل</th>
                <th className="py-2.5 px-3 whitespace-nowrap">آخر استفسار</th>
                <th className="py-2.5 px-3 whitespace-nowrap">آخر نشاط</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant font-body text-body-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-light-on-surface-variant">
                    جارٍ تحميل سجل الزوار...
                  </td>
                </tr>
              ) : filteredLeads.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-light-on-surface-variant">
                    لا توجد محادثات مسجلة حتى الآن.
                  </td>
                </tr>
              ) : (
                filteredLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-light-surface-container-low/40">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {lead.picture ? (
                          <img
                            src={lead.picture}
                            alt={lead.name}
                            referrerPolicy="no-referrer"
                            className="w-7 h-7 rounded-full object-cover border border-light-outline-variant shrink-0"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-light-primary/15 text-light-primary flex items-center justify-center font-label text-label-sm shrink-0">
                            {lead.name.slice(0, 1)}
                          </div>
                        )}
                        <span className="font-title text-body-sm text-light-on-surface">
                          {lead.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-light-on-surface-variant" dir="ltr">
                      {lead.email}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-light-on-surface">
                      {lead.messageCount}
                    </td>
                    <td className="py-2.5 px-3 max-w-[260px] truncate text-light-on-surface-variant">
                      {lead.lastMessage || '—'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-light-on-surface-variant">
                      {new Date(lead.lastActiveAt).toLocaleString('ar-YE', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
