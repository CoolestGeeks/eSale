import { RefreshCw } from 'lucide-react';
import { formatDateTimeFa } from '../../domain/formatters';
import { useSalesEngine } from '../../state/store';
import { Button, StatusBadge } from '../ui/Primitives';

export function IntegrationsView() {
  const { state, updateIntegration } = useSalesEngine();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">اتصال‌ها و سرویس‌های متصل</h1>
        <p className="text-xs text-slate-400 mt-1">
          تمام اتصال‌های این نسخه در حالت شبیه‌سازی (Demo / Sandbox) اجرا می‌شوند و هیچ اتصال واقعی بیرونی برقرار نمی‌شود.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {state.integrations.map((intg) => (
          <div
            key={intg.id}
            className="bg-[#121821] border border-[#1f2a38] rounded-lg p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-100">{intg.name}</h2>
                <StatusBadge
                  label={
                    intg.status === 'connected'
                      ? 'متصل (دمو)'
                      : intg.status === 'degraded'
                        ? 'کاهش کیفیت'
                        : intg.status === 'suspended'
                          ? 'معلق'
                          : 'قطع'
                  }
                  tone={
                    intg.status === 'connected'
                      ? 'success'
                      : intg.status === 'degraded'
                        ? 'warning'
                        : 'error'
                  }
                />
              </div>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">{intg.description}</p>
            </div>

            <div className="space-y-3 pt-3 border-t border-[#1f2a38] text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">سهمیه / ظرفیت</span>
                <span className="text-slate-200 tabular-nums">{intg.dailyQuota}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">آخرین همگام‌سازی</span>
                <span className="text-slate-400 tabular-nums">{formatDateTimeFa(intg.lastSyncAt)}</span>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<RefreshCw className="w-3.5 h-3.5" />}
                  onClick={() => updateIntegration(intg.id, { status: 'connected', enabled: true })}
                >
                  تست همگام‌سازی
                </Button>
                <Button
                  size="sm"
                  variant={intg.status === 'suspended' ? 'success' : 'danger'}
                  onClick={() =>
                    updateIntegration(intg.id, {
                      status: intg.status === 'suspended' ? 'connected' : 'suspended',
                      enabled: intg.status === 'suspended',
                    })
                  }
                >
                  {intg.status === 'suspended' ? 'فعال‌سازی مجدد' : 'تعلیق کانال'}
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
