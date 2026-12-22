import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useSalesEngine } from '../../state/store';
import {
  Button,
  ConfirmDialog,
  FormField,
  Surface,
  inputClass,
  selectClass,
} from '../ui/Primitives';

export function SettingsView() {
  const { state, appMode, repositorySource, updateSettings, resetDemoData } = useSalesEngine();
  const [workspaceName, setWorkspaceName] = useState(state.settings.workspaceName);
  const [ownerName, setOwnerName] = useState(state.settings.ownerName);
  const [ownerEmail, setOwnerEmail] = useState(state.settings.ownerEmail);
  const [dailyLimit, setDailyLimit] = useState(String(state.settings.globalDailyContactLimit));
  const [quietStart, setQuietStart] = useState(state.settings.quietHoursStart);
  const [quietEnd, setQuietEnd] = useState(state.settings.quietHoursEnd);
  const [dncInput, setDncInput] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">تنظیمات فضای کاری</h1>
        <p className="text-xs text-slate-400 mt-1">
          کنترل قوانین ایمنی ارتباطات، مدل پیش‌فرض انتساب تماس، فهرست سراسری منع تماس (DNC) و مدیریت داده‌های دمو
        </p>
      </div>

      <Surface title="مشخصات و قوانین عمومی">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField label="نام فضای کاری">
            <input className={inputClass} value={workspaceName} onChange={(e) => setWorkspaceName(e.target.value)} />
          </FormField>
          <FormField label="نام مالک حساب">
            <input className={inputClass} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
          </FormField>
          <FormField label="ایمیل">
            <input className={`${inputClass} ltr text-right`} value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} />
          </FormField>
          <FormField label="مدل پیش‌فرض Attribution">
            <select
              className={selectClass}
              value={state.settings.attributionModel}
              onChange={(e) =>
                updateSettings({ attributionModel: e.target.value as 'call_number' | 'first_touch' | 'last_touch' })
              }
            >
              <option value="call_number">شماره اختصاصی تماس (DID)</option>
              <option value="first_touch">اولین تماس (First Touch)</option>
              <option value="last_touch">آخرین تماس (Last Touch)</option>
            </select>
          </FormField>
          <FormField label="سقف روزانه تماس در کل سیستم">
            <input type="number" className={`${inputClass} ltr text-right`} value={dailyLimit} onChange={(e) => setDailyLimit(e.target.value)} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="شروع ساعات سکوت">
              <input className={`${inputClass} ltr text-right font-mono`} value={quietStart} onChange={(e) => setQuietStart(e.target.value)} />
            </FormField>
            <FormField label="پایان ساعات سکوت">
              <input className={`${inputClass} ltr text-right font-mono`} value={quietEnd} onChange={(e) => setQuietEnd(e.target.value)} />
            </FormField>
          </div>
        </div>

        <div className="mt-4 space-y-2.5 text-xs">
          <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={state.settings.requireApprovalForOutreach}
              onChange={(e) => updateSettings({ requireApprovalForOutreach: e.target.checked })}
              className="accent-blue-500"
            />
            <span>الزام تأیید انسانی پیش از ارسال هر پیام اولیه توسط AI Agents</span>
          </label>
          <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={state.settings.demoBannerVisible}
              onChange={(e) => updateSettings({ demoBannerVisible: e.target.checked })}
              className="accent-blue-500"
            />
            <span>نمایش نوار اطلاع‌رسانی حالت دمو در بالای صفحات</span>
          </label>
        </div>

        <div className="mt-5 pt-4 border-t border-[#1f2a38] flex justify-end">
          <Button
            variant="primary"
            onClick={() =>
              updateSettings({
                workspaceName,
                ownerName,
                ownerEmail,
                globalDailyContactLimit: Number(dailyLimit) || 100,
                quietHoursStart: quietStart,
                quietHoursEnd: quietEnd,
              })
            }
          >
            ذخیره تنظیمات
          </Button>
        </div>
      </Surface>

      <Surface title="فهرست سراسری منع تماس (Global Do Not Contact)" subtitle="این قانون توسط هیچ Agentی قابل دور زدن نیست.">
        <div className="flex gap-2 mb-3">
          <input
            className={`${inputClass} ltr text-right`}
            value={dncInput}
            onChange={(e) => setDncInput(e.target.value)}
            placeholder="0912... یا email@domain.ir"
          />
          <Button
            variant="secondary"
            onClick={() => {
              if (!dncInput.trim()) return;
              updateSettings({
                globalDoNotContactList: Array.from(
                  new Set([...state.settings.globalDoNotContactList, dncInput.trim()])
                ),
              });
              setDncInput('');
            }}
          >
            افزودن
          </Button>
        </div>
        <div className="divide-y divide-[#1f2a38] text-xs">
          {state.settings.globalDoNotContactList.map((entry) => (
            <div key={entry} className="py-2 flex items-center justify-between">
              <span className="ltr font-mono text-slate-300">{entry}</span>
              <button
                type="button"
                onClick={() =>
                  updateSettings({
                    globalDoNotContactList: state.settings.globalDoNotContactList.filter((i) => i !== entry),
                  })
                }
                className="text-rose-400 hover:underline cursor-pointer"
              >
                حذف
              </button>
            </div>
          ))}
        </div>
      </Surface>

      <Surface
        title="فضای کاری و واحدهای کسب‌وکار (Workspace & Business Units)"
        subtitle="ساختار تفکیک برندها و عملیات فروش در نسخه داده‌های Backend-Ready"
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 bg-[#0e131a] border border-[#1f2a38] rounded-md">
              <div className="text-[11px] text-slate-500">فضای کاری فعال</div>
              <div className="text-slate-100 font-medium mt-1">
                {state.workspaces[0]?.name ?? state.settings.workspaceName}
              </div>
              {state.workspaces[0] && (
                <div className="text-[11px] text-slate-400 mt-0.5 ltr text-right font-mono">
                  {state.workspaces[0].slug} · {state.workspaces[0].defaultCurrency}
                </div>
              )}
            </div>
            <div className="p-3 bg-[#0e131a] border border-[#1f2a38] rounded-md">
              <div className="text-[11px] text-slate-500">حالت اجرا (Application Mode)</div>
              <div className="text-slate-100 font-medium mt-1 ltr text-right font-mono">
                {appMode}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {appMode === 'demo' ? 'شبیه‌سازی‌های دمو فعال هستند' : 'عملیات شبیه‌سازی غیرفعال است'}
              </div>
            </div>
            <div className="p-3 bg-[#0e131a] border border-[#1f2a38] rounded-md">
              <div className="text-[11px] text-slate-500">منبع Repository</div>
              <div className="text-slate-100 font-medium mt-1 ltr text-right font-mono">
                {repositorySource}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                نسخه شما: <span className="tabular-nums font-mono">v{state.schemaVersion}</span>
              </div>
            </div>
          </div>

          <div className="divide-y divide-[#1f2a38] border border-[#1f2a38] rounded-md">
            {state.businessUnits.map((bu) => (
              <div key={bu.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-slate-100 font-medium">{bu.name}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5 truncate">{bu.description}</div>
                </div>
                <div className="text-[11px] text-slate-400 ltr font-mono shrink-0">
                  {bu.defaultCurrency}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Surface>

      <Surface title="مدیریت داده‌های دمو (ذخیره‌سازی محلی)">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <p className="text-slate-400 leading-relaxed">
            تمام تغییرات شما در <span className="ltr font-mono text-slate-300">localStorage</span> مرورگر با نسخه شمای{' '}
            <span className="tabular-nums text-slate-200">v{state.schemaVersion}</span> ذخیره می‌شوند.
          </p>
          <Button
            variant="danger"
            disabled={appMode !== 'demo'}
            icon={<RotateCcw className="w-4 h-4" />}
            onClick={() => setConfirmReset(true)}
          >
            Reset Demo Data
          </Button>
        </div>
      </Surface>

      <ConfirmDialog
        open={confirmReset}
        title="بازنشانی کامل داده‌های دمو"
        message="آیا مطمئن هستید که تمام داده‌های ساخته‌شده پاک شوند و سناریوهای اولیه دمو بازیابی گردند؟"
        confirmLabel="بازنشانی"
        danger
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          resetDemoData();
          setConfirmReset(false);
        }}
      />
    </div>
  );
}
