import { useState } from 'react';
import { Check, MessageSquareWarning, ShieldCheck, X } from 'lucide-react';
import { formatDateTimeFa, labelForApprovalType } from '../../domain/formatters';
import { useSalesEngine } from '../../state/store';
import {
  Button,
  EmptyState,
  SegmentedControl,
  StatusBadge,
  Surface,
  inputClass,
} from '../ui/Primitives';

export function ApprovalsView() {
  const { state, decideApproval, navigate } = useSalesEngine();
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [notes, setNotes] = useState<Record<string, string>>({});

  const items = state.approvals.filter((a) => (filter === 'pending' ? a.status === 'pending' : true));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">مرکز تأیید انسانی (Approval Center)</h1>
          <p className="text-xs text-slate-400 mt-1">
            کنترل نهایی پیام‌ها، مخاطبان جدید، تغییرات محصول و تصمیمات حساس AI Agents پیش از اجرا
          </p>
        </div>
        <SegmentedControl
          options={[
            { id: 'pending', label: `منتظر تأیید (${state.approvals.filter((a) => a.status === 'pending').length})` },
            { id: 'all', label: 'همه درخواست‌ها' },
          ]}
          value={filter}
          onChange={(v) => setFilter(v as typeof filter)}
        />
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="w-8 h-8" />}
          title="درخواستی در صف تأیید نیست"
          description="تمام عملیات حساس بررسی و تعیین تکلیف شده‌اند."
        />
      ) : (
        <div className="space-y-4">
          {items.map((apr) => {
            const comp = state.companies.find((c) => c.id === apr.companyId);
            const camp = state.campaigns.find((c) => c.id === apr.campaignId);
            const prod = state.products.find((p) => p.id === apr.productId);
            return (
              <Surface
                key={apr.id}
                title={apr.title}
                subtitle={`${labelForApprovalType(apr.type)} · درخواست‌کننده: ${apr.requester} · ${formatDateTimeFa(apr.requestedAt)}`}
                action={
                  <StatusBadge
                    label={
                      apr.status === 'pending'
                        ? 'در انتظار تصمیم'
                        : apr.status === 'approved'
                          ? 'تأییدشده'
                          : apr.status === 'rejected'
                            ? 'رد شده'
                            : 'درخواست اصلاح'
                    }
                    tone={
                      apr.status === 'pending'
                        ? 'warning'
                        : apr.status === 'approved'
                          ? 'success'
                          : apr.status === 'rejected'
                            ? 'error'
                            : 'info'
                    }
                  />
                }
              >
                <div className="space-y-3 text-xs">
                  <p className="text-slate-300 leading-relaxed">{apr.description}</p>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    {prod && (
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'products', selectedProductId: prod.id })}
                        className="text-blue-400 hover:underline cursor-pointer"
                      >
                        محصول: {prod.name}
                      </button>
                    )}
                    {camp && (
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'campaigns', selectedCampaignId: camp.id })}
                        className="text-blue-400 hover:underline cursor-pointer"
                      >
                        کمپین: {camp.name}
                      </button>
                    )}
                    {comp && (
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'prospects', selectedCompanyId: comp.id })}
                        className="text-blue-400 hover:underline cursor-pointer"
                      >
                        شرکت: {comp.name}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="p-3 bg-[#0e131a] border border-[#1f2a38] rounded">
                      <div className="text-[11px] text-slate-500 mb-1">ورودی بررسی‌شده</div>
                      <div className="text-slate-300 leading-relaxed">{apr.proposedInput}</div>
                    </div>
                    <div className="p-3 bg-[#0e131a] border border-[#1f2a38] rounded">
                      <div className="text-[11px] text-slate-500 mb-1">خروجی پیشنهادی</div>
                      <div className="text-slate-100 leading-relaxed">{apr.proposedOutput}</div>
                    </div>
                  </div>

                  {apr.status === 'pending' && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-[#1f2a38]">
                      <input
                        className={`${inputClass} flex-1`}
                        placeholder="یادداشت تصمیم (اختیاری)..."
                        value={notes[apr.id] ?? ''}
                        onChange={(e) => setNotes((prev) => ({ ...prev, [apr.id]: e.target.value }))}
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          variant="success"
                          icon={<Check className="w-3.5 h-3.5" />}
                          onClick={() => decideApproval(apr.id, 'approved', notes[apr.id])}
                        >
                          تأیید و اجرا
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<MessageSquareWarning className="w-3.5 h-3.5" />}
                          onClick={() => decideApproval(apr.id, 'changes_requested', notes[apr.id])}
                        >
                          درخواست اصلاح
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          icon={<X className="w-3.5 h-3.5" />}
                          onClick={() => decideApproval(apr.id, 'rejected', notes[apr.id])}
                        >
                          رد
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </Surface>
            );
          })}
        </div>
      )}
    </div>
  );
}
