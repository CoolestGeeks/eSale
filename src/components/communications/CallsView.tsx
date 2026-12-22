import { useMemo, useState } from 'react';
import { PhoneCall, PhoneIncoming, PhoneMissed, HelpCircle } from 'lucide-react';
import type { CallOutcome, CallRecord } from '../../domain/models';
import {
  formatDateTimeFa,
  formatDuration,
  formatNumber,
  formatPercent,
  labelForCallDirection,
  labelForCallOutcome,
} from '../../domain/formatters';
import { computeDashboardKPIs } from '../../domain/logic';
import { useSalesEngine } from '../../state/store';
import {
  Button,
  EmptyState,
  MetricCard,
  Modal,
  StatusBadge,
  Surface,
  Tabs,
  selectClass,
} from '../ui/Primitives';

export function CallsView() {
  const { state, appMode, simulateIncomingCall, recordCallOutcome, navigate } = useSalesEngine();
  const [tab, setTab] = useState('all');
  const [campaignFilter, setCampaignFilter] = useState('all');
  const [outcomeTarget, setOutcomeTarget] = useState<CallRecord | null>(null);
  const [outcome, setOutcome] = useState<CallOutcome>('demo_requested');
  const [isQualified, setIsQualified] = useState(true);
  const [notes, setNotes] = useState('');
  const [createOpp, setCreateOpp] = useState(true);

  const kpis = useMemo(() => computeDashboardKPIs(state, { campaignId: campaignFilter }), [state, campaignFilter]);

  const filtered = useMemo(() => {
    return state.calls.filter((c) => {
      const matchCamp = campaignFilter === 'all' || c.campaignId === campaignFilter;
      if (!matchCamp) return false;
      if (tab === 'missed') return c.status === 'missed';
      if (tab === 'qualified') return c.isQualified;
      if (tab === 'unknown') return c.attributionStatus === 'unknown';
      return true;
    });
  }, [state.calls, tab, campaignFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">مرکز تماس‌های ورودی (VoIP شبیه‌سازی)</h1>
          <p className="text-xs text-slate-400 mt-1">
            ردیابی و انتساب تماس‌ها از طریق شماره اختصاصی کمپین (DID)؛ تماس‌های بدون DID با برچسب Unknown ذخیره می‌شوند.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="primary"
            disabled={appMode !== 'demo'}
            icon={<PhoneIncoming className="w-3.5 h-3.5" />}
            onClick={() => simulateIncomingCall({ missed: false })}
          >
            شبیه‌سازی تماس ورودی
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={appMode !== 'demo'}
            icon={<PhoneMissed className="w-3.5 h-3.5" />}
            onClick={() => simulateIncomingCall({ missed: true })}
          >
            تماس ازدست‌رفته
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={appMode !== 'demo'}
            icon={<HelpCircle className="w-3.5 h-3.5" />}
            onClick={() => simulateIncomingCall({ unknownCaller: true })}
          >
            تماس ناشناس
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <MetricCard label="کل تماس‌های ورودی" value={formatNumber(kpis.totalInboundCalls)} />
        <MetricCard label="تماس‌های واجد شرایط" value={formatNumber(kpis.qualifiedInboundCalls)} tone="success" />
        <MetricCard label="تماس‌های ازدست‌رفته" value={formatNumber(kpis.missedCalls)} tone={kpis.missedCalls > 0 ? 'error' : 'neutral'} />
        <MetricCard label="نرخ واجد شرایط بودن" value={formatPercent(kpis.qualifiedCallRate)} tone="info" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          activeId={tab}
          onChange={setTab}
          tabs={[
            { id: 'all', label: 'تاریخچه کل تماس‌ها', count: state.calls.length },
            { id: 'qualified', label: 'واجد شرایط', count: state.calls.filter((c) => c.isQualified).length },
            { id: 'missed', label: 'ازدست‌رفته', count: state.calls.filter((c) => c.status === 'missed').length },
            { id: 'unknown', label: 'انتساب نامشخص', count: state.calls.filter((c) => c.attributionStatus === 'unknown').length },
          ]}
        />
        <select
          aria-label="فیلتر بر اساس کمپین"
          value={campaignFilter}
          onChange={(e) => setCampaignFilter(e.target.value)}
          className={`${selectClass} !w-auto min-w-[200px]`}
        >
          <option value="all">همه کمپین‌ها</option>
          {state.campaigns.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      <Surface noPadding>
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<PhoneCall className="w-8 h-8" />}
              title="تماسی در این بخش ثبت نشده"
              description="برای آزمایش جریان ردیابی تماس از دکمه‌های شبیه‌سازی بالا استفاده کنید."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead>
                <tr className="border-b border-[#1f2a38] text-slate-400 bg-[#0e131a]">
                  <th className="py-2.5 px-4 font-medium">تماس‌گیرنده</th>
                  <th className="py-2.5 px-4 font-medium">شماره DID</th>
                  <th className="py-2.5 px-4 font-medium">کمپین منبع</th>
                  <th className="py-2.5 px-4 font-medium">وضعیت / نتیجه</th>
                  <th className="py-2.5 px-4 font-medium">مدت</th>
                  <th className="py-2.5 px-4 font-medium">زمان</th>
                  <th className="py-2.5 px-4 font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f2a38]">
                {filtered.map((call) => {
                  const comp = call.companyId
                    ? state.companies.find((c) => c.id === call.companyId)
                    : null;
                  const contact = call.contactId
                    ? state.contacts.find((ct) => ct.id === call.contactId)
                    : null;
                  const camp = call.campaignId
                    ? state.campaigns.find((c) => c.id === call.campaignId)
                    : null;
                  return (
                    <tr key={call.id} className="hover:bg-[#151c27]">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-100 flex items-center gap-1.5 flex-wrap">
                          {comp ? (
                            <button
                              type="button"
                              onClick={() => navigate({ page: 'prospects', selectedCompanyId: comp.id })}
                              className="text-blue-400 hover:underline cursor-pointer"
                            >
                              {comp.name}
                            </button>
                          ) : contact ? (
                            <span>{contact.name}</span>
                          ) : (
                            'تماس ناشناس'
                          )}
                          {call.callDirection === 'outbound' && (
                            <span className="text-[10px] text-slate-500">({labelForCallDirection(call.callDirection)})</span>
                          )}
                        </div>
                        <div className="ltr font-mono text-[11px] text-slate-500 text-right">{call.sourceNumber}</div>
                      </td>
                      <td className="py-3 px-4 ltr font-mono text-right text-slate-300">{call.dialedDid}</td>
                      <td className="py-3 px-4 text-slate-300">
                        {camp ? camp.name : <span className="text-amber-400">Unknown Attribution</span>}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge
                          label={
                            call.status === 'missed'
                              ? 'ازدست‌رفته'
                              : labelForCallOutcome(call.outcome)
                          }
                          tone={
                            call.status === 'missed'
                              ? 'error'
                              : call.isQualified
                                ? 'success'
                                : 'neutral'
                          }
                        />
                      </td>
                      <td className="py-3 px-4 tabular-nums ltr text-right text-slate-400">
                        {formatDuration(call.durationSec)}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-slate-500">{formatDateTimeFa(call.startedAt)}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => {
                            setOutcomeTarget(call);
                            setOutcome(call.outcome ?? 'demo_requested');
                            setIsQualified(call.isQualified);
                            setNotes(call.notes);
                          }}
                          className="text-blue-400 hover:underline font-medium cursor-pointer"
                        >
                          ثبت نتیجه
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Surface>

      <Modal
        open={Boolean(outcomeTarget)}
        onClose={() => setOutcomeTarget(null)}
        title="ثبت نتیجه تماس"
        subtitle={outcomeTarget ? `شماره: ${outcomeTarget.sourceNumber}` : undefined}
      >
        {outcomeTarget && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">نتیجه تماس</label>
              <select
                value={outcome}
                onChange={(e) => {
                  const v = e.target.value as CallOutcome;
                  setOutcome(v);
                  setIsQualified(v !== 'unqualified' && v !== 'lost');
                }}
                className={selectClass}
              >
                {(
                  [
                    'demo_requested',
                    'price_requested',
                    'interested',
                    'follow_up_required',
                    'negotiation',
                    'won',
                    'lost',
                    'unqualified',
                  ] as CallOutcome[]
                ).map((o) => (
                  <option key={o} value={o}>{labelForCallOutcome(o)}</option>
                ))}
              </select>
            </div>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="یادداشت فروش..."
              className="w-full bg-[#0b0f14] border border-[#243142] rounded-md p-3 text-xs text-slate-100"
            />
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={isQualified} onChange={(e) => setIsQualified(e.target.checked)} className="accent-blue-500" />
              <span>تماس واجد شرایط (Qualified Inbound Call)</span>
            </label>
            {(outcomeTarget.companyId || outcomeTarget.contactId) && (
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input type="checkbox" checked={createOpp} onChange={(e) => setCreateOpp(e.target.checked)} className="accent-blue-500" />
                <span>ایجاد فرصت فروش مرتبط در Sales Pipeline</span>
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-[#1f2a38]">
              <Button variant="ghost" onClick={() => setOutcomeTarget(null)}>انصراف</Button>
              <Button
                variant="primary"
                onClick={() => {
                  const hasTarget = Boolean(outcomeTarget.companyId || outcomeTarget.contactId);
                  recordCallOutcome(outcomeTarget.id, outcome, isQualified, notes, Boolean(hasTarget && createOpp));
                  setOutcomeTarget(null);
                }}
              >
                ذخیره نتیجه
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
