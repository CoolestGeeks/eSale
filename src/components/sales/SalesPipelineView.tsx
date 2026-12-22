import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import type { OpportunityStage, TargetType } from '../../domain/models';
import {
  formatMoney,
  formatMoneyByCurrency,
  labelForCurrency,
  labelForOpportunityStage,
} from '../../domain/formatters';
import {
  createMoney,
  DEFAULT_CURRENCY,
  sumMoneyByCurrency,
  SUPPORTED_CURRENCIES,
} from '../../domain/money';
import { useSalesEngine } from '../../state/store';
import {
  Button,
  FormField,
  Modal,
  inputClass,
  selectClass,
} from '../ui/Primitives';

const STAGES: OpportunityStage[] = [
  'new_opportunity',
  'contacted',
  'qualified',
  'demo_requested',
  'quote_requested',
  'negotiation',
  'won',
  'lost',
];

export function SalesPipelineView() {
  const { state, moveOpportunityStage, createOpportunity, navigate } = useSalesEngine();
  const [dragOppId, setDragOppId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const individuals = useMemo(
    () => state.contacts.filter((ct) => ct.companyId === null),
    [state.contacts]
  );

  const [title, setTitle] = useState('');
  const [targetType, setTargetType] = useState<TargetType>('company');
  const [companyId, setCompanyId] = useState(state.companies[0]?.id ?? '');
  const [contactId, setContactId] = useState('');
  const [productId, setProductId] = useState(state.products[0]?.id ?? '');
  const [campaignId, setCampaignId] = useState(state.campaigns[0]?.id ?? '');
  const [value, setValue] = useState('35000000');
  const [currency, setCurrency] = useState(DEFAULT_CURRENCY);
  const [nextAction, setNextAction] = useState('تماس اولیه معرفی پیشنهاد');

  const wonSummary = sumMoneyByCurrency(
    state.opportunities.filter((o) => o.stage === 'won').map((o) => o.value),
    DEFAULT_CURRENCY
  );
  const openSummary = sumMoneyByCurrency(
    state.opportunities
      .filter((o) => o.stage !== 'won' && o.stage !== 'lost')
      .map((o) => o.value),
    DEFAULT_CURRENCY
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !productId) return;
    if (targetType === 'company' && !companyId) return;
    const resolvedContactId =
      targetType === 'individual' ? contactId || individuals[0]?.id || '' : null;
    if (targetType === 'individual' && !resolvedContactId) return;

    createOpportunity({
      title: title.trim(),
      targetType,
      companyId: targetType === 'company' ? companyId : null,
      contactId: targetType === 'individual' ? resolvedContactId : null,
      productId,
      campaignId: campaignId || null,
      stage: 'new_opportunity',
      value: createMoney(Number(value) || 0, currency),
      probability: 20,
      expectedCloseDate: new Date(Date.now() + 21 * 86400_000).toISOString().slice(0, 10),
      assignedUser: state.settings.ownerName,
      nextAction: nextAction.trim() || 'پیگیری',
      notes: '',
    });
    setTitle('');
    setCreateOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">پایپ‌لاین فروش (Sales Pipeline)</h1>
          <p className="text-xs text-slate-400 mt-1 tabular-nums">
            کاملاً مجزا از قیف بازاریابی · ارزش فرصت‌های باز:{' '}
            <span className="text-sky-400 font-medium">
              {formatMoneyByCurrency(openSummary.byCurrency)}
            </span>{' '}
            · فروش قطعی (Won):{' '}
            <span className="text-emerald-400 font-medium">
              {formatMoneyByCurrency(wonSummary.byCurrency)}
            </span>
          </p>
        </div>
        <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setCreateOpen(true)}>
          ایجاد فرصت فروش
        </Button>
      </div>

      {/* Horizontal Kanban board */}
      <div className="overflow-x-auto pb-4">
        <div className="flex gap-3 min-w-max">
          {STAGES.map((stage) => {
            const items = state.opportunities.filter((o) => o.stage === stage);
            const sumSummary = sumMoneyByCurrency(items.map((o) => o.value), DEFAULT_CURRENCY);
            const headerTone =
              stage === 'won'
                ? 'text-emerald-400'
                : stage === 'lost'
                  ? 'text-rose-400'
                  : 'text-slate-200';
            return (
              <div
                key={stage}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragOppId) {
                    moveOpportunityStage(dragOppId, stage);
                    setDragOppId(null);
                  }
                }}
                className="w-[260px] bg-[#0e131a] border border-[#1f2a38] rounded-lg flex flex-col min-h-[460px]"
              >
                <header className="px-3.5 py-3 border-b border-[#1f2a38] bg-[#121821] rounded-t-lg">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-semibold ${headerTone}`}>
                      {labelForOpportunityStage(stage)}
                    </span>
                    <span className="text-[11px] text-slate-500 tabular-nums">{items.length}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {formatMoneyByCurrency(sumSummary.byCurrency)}
                  </div>
                </header>

                <div className="p-2.5 space-y-2.5 flex-1">
                  {items.length === 0 ? (
                    <div className="text-[11px] text-slate-600 text-center py-8 border border-dashed border-[#1f2a38] rounded">
                      فرصتی در این مرحله نیست
                    </div>
                  ) : (
                    items.map((opp) => {
                      const comp = opp.companyId
                        ? state.companies.find((c) => c.id === opp.companyId)
                        : null;
                      const contact = opp.contactId
                        ? state.contacts.find((ct) => ct.id === opp.contactId)
                        : null;
                      const prod = state.products.find((p) => p.id === opp.productId);
                      const camp = opp.campaignId
                        ? state.campaigns.find((c) => c.id === opp.campaignId)
                        : null;
                      return (
                        <article
                          key={opp.id}
                          draggable
                          onDragStart={() => setDragOppId(opp.id)}
                          className="bg-[#121821] border border-[#243142] hover:border-blue-500/60 rounded-md p-3 space-y-2 cursor-grab active:cursor-grabbing transition-colors"
                        >
                          <div className="text-xs font-semibold text-slate-100 leading-snug">
                            {opp.title}
                          </div>
                          <div className="text-[11px] text-slate-400 space-y-0.5">
                            {comp ? (
                              <button
                                type="button"
                                onClick={() => navigate({ page: 'prospects', selectedCompanyId: comp.id })}
                                className="text-blue-400 hover:underline block text-right cursor-pointer truncate max-w-full"
                              >
                                {comp.name}
                              </button>
                            ) : (
                              <div className="text-sky-300 truncate">
                                {contact?.name ?? 'مشتری فردی (B2C)'}
                              </div>
                            )}
                            <div className="truncate">{prod?.name}</div>
                            {camp && <div className="text-slate-500 truncate">منبع: {camp.name}</div>}
                          </div>
                          <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-[#1f2a38]">
                            <span className="font-semibold text-emerald-400 tabular-nums">
                              {formatMoney(opp.value)}
                            </span>
                            <span className="text-slate-500">{opp.assignedUser}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            اقدام بعدی: {opp.nextAction}
                          </div>
                          <select
                            aria-label={`تغییر مرحله ${opp.title}`}
                            value={opp.stage}
                            onChange={(e) => moveOpportunityStage(opp.id, e.target.value as OpportunityStage)}
                            className="w-full bg-[#0b0f14] border border-[#1f2a38] rounded px-2 py-1 text-[11px] text-slate-300"
                          >
                            {STAGES.map((st) => (
                              <option key={st} value={st}>
                                انتقال به: {labelForOpportunityStage(st)}
                              </option>
                            ))}
                          </select>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="ایجاد فرصت فروش جدید">
        <form onSubmit={handleCreate} className="space-y-4">
          <FormField label="عنوان فرصت" required>
            <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: قرارداد سالانه رسانا — فروشگاه ..." />
          </FormField>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <FormField label="نوع مخاطب">
              <select className={selectClass} value={targetType} onChange={(e) => setTargetType(e.target.value as TargetType)}>
                <option value="company">شرکت (B2B)</option>
                <option value="individual" disabled={individuals.length === 0}>
                  مشتری فردی (B2C)
                </option>
              </select>
            </FormField>
            {targetType === 'company' ? (
              <FormField label="شرکت">
                <select className={selectClass} value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                  {state.companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </FormField>
            ) : (
              <FormField label="مشتری فردی">
                <select className={selectClass} value={contactId || individuals[0]?.id || ''} onChange={(e) => setContactId(e.target.value)}>
                  {individuals.map((ct) => <option key={ct.id} value={ct.id}>{ct.name}</option>)}
                </select>
              </FormField>
            )}
            <FormField label="محصول">
              <select className={selectClass} value={productId} onChange={(e) => setProductId(e.target.value)}>
                {state.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </FormField>
            <FormField label="کمپین منبع">
              <select className={selectClass} value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
                <option value="">بدون کمپین</option>
                {state.campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </FormField>
            <FormField label="ارزش تخمینی">
              <input type="number" className={`${inputClass} ltr text-right`} value={value} onChange={(e) => setValue(e.target.value)} />
            </FormField>
            <FormField label="ارز (ISO 4217)">
              <select className={selectClass} value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {SUPPORTED_CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {labelForCurrency(code)}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          <FormField label="اقدام بعدی">
            <input className={inputClass} value={nextAction} onChange={(e) => setNextAction(e.target.value)} />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#1f2a38]">
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>انصراف</Button>
            <Button type="submit" variant="primary">ثبت فرصت فروش</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
