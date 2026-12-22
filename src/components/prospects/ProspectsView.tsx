import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  PhoneIncoming,
  Plus,
  ShieldBan,
  UserPlus,
} from 'lucide-react';
import type { Company, VerificationStatus } from '../../domain/models';
import {
  formatDateFa,
  formatDateTimeFa,
  labelForCallOutcome,
  labelForChannel,
  labelForFunnelStage,
} from '../../domain/formatters';
import { useSalesEngine } from '../../state/store';
import {
  Breadcrumb,
  Button,
  EmptyState,
  FormField,
  Modal,
  SearchInput,
  SegmentedControl,
  StatusBadge,
  Surface,
  Tabs,
  inputClass,
  selectClass,
} from '../ui/Primitives';

export function ProspectsView() {
  const {
    state,
    nav,
    appMode,
    navigate,
    addCompany,
    addIndividualContact,
    enrollCompanyInCampaign,
    enrollIndividualInCampaign,
    addCompanyNote,
    toggleDoNotContact,
    simulateIncomingCall,
    createOpportunity,
  } = useSalesEngine();

  const [search, setSearch] = useState('');
  const [industryFilter, setIndustryFilter] = useState('all');
  const [productFilter, setProductFilter] = useState('all');
  const [qualFilter, setQualFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addIndividualOpen, setAddIndividualOpen] = useState(false);
  const [detailTab, setDetailTab] = useState('profile');
  const [noteInput, setNoteInput] = useState('');
  const [enrollCampId, setEnrollCampId] = useState(state.campaigns[0]?.id ?? '');

  const individualContacts = useMemo(
    () => state.contacts.filter((ct) => ct.companyId === null),
    [state.contacts]
  );

  const industries = useMemo(
    () => Array.from(new Set(state.companies.map((c) => c.industry))),
    [state.companies]
  );

  const selectedCompany = useMemo(
    () => state.companies.find((c) => c.id === nav.selectedCompanyId) ?? null,
    [state.companies, nav.selectedCompanyId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.companies.filter((co) => {
      const matchQ =
        !q ||
        co.name.toLowerCase().includes(q) ||
        co.domain.toLowerCase().includes(q) ||
        co.city.toLowerCase().includes(q) ||
        co.phone.includes(q);
      const matchInd = industryFilter === 'all' || co.industry === industryFilter;
      const matches = state.productMatches.filter(
        (m) => m.companyId === co.id && (productFilter === 'all' || m.productId === productFilter)
      );
      const matchProd = productFilter === 'all' || matches.length > 0;
      const matchQual =
        qualFilter === 'all' || matches.some((m) => m.qualificationStatus === qualFilter);
      return matchQ && matchInd && matchProd && matchQual;
    });
  }, [state.companies, state.productMatches, search, industryFilter, productFilter, qualFilter]);

  const verificationBadge = (v: VerificationStatus) =>
    v === 'verified'
      ? { label: 'تأییدشده', tone: 'success' as const }
      : v === 'estimated'
        ? { label: 'تخمینی', tone: 'warning' as const }
        : { label: 'نامشخص', tone: 'neutral' as const };

  // Company Detail View
  if (selectedCompany) {
    const contacts = state.contacts.filter((ct) => ct.companyId === selectedCompany.id);
    const matches = state.productMatches.filter((m) => m.companyId === selectedCompany.id);
    const enrollments = state.enrollments.filter((e) => e.companyId === selectedCompany.id);
    const conversations = state.conversations.filter((cv) => cv.companyId === selectedCompany.id);
    const calls = state.calls.filter((c) => c.companyId === selectedCompany.id);
    const activities = state.activities.filter((a) => a.companyId === selectedCompany.id);

    return (
      <div className="space-y-5">
        <Breadcrumb
          items={[
            { label: 'مشتریان بالقوه', onClick: () => navigate({ page: 'prospects', selectedCompanyId: null }) },
            { label: selectedCompany.name },
          ]}
        />

        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-[#1f2a38]">
          <div>
            <h1 className="text-xl font-semibold text-slate-100">{selectedCompany.name}</h1>
            <div className="flex items-center gap-2 text-xs text-slate-400 mt-1.5 flex-wrap">
              <span>{selectedCompany.industry}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedCompany.city}</span>
              <span aria-hidden="true">·</span>
              <span className="ltr font-mono text-slate-300">{selectedCompany.domain}</span>
              <span aria-hidden="true">·</span>
              <span className="ltr font-mono text-slate-300">{selectedCompany.phone}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              icon={<ArrowRight className="w-4 h-4" />}
              onClick={() => navigate({ page: 'prospects', selectedCompanyId: null })}
            >
              بازگشت
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={appMode !== 'demo'}
              icon={<PhoneIncoming className="w-3.5 h-3.5 text-emerald-400" />}
              onClick={() => simulateIncomingCall({ companyId: selectedCompany.id })}
            >
              شبیه‌سازی تماس این شرکت
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={state.products.length === 0}
              onClick={() => {
                const topMatch = [...matches].sort((a, b) => b.fitScore - a.fitScore)[0];
                const prod = state.products.find((p) => p.id === topMatch?.productId) ?? state.products[0];
                if (!prod) return;
                createOpportunity({
                  title: `فرصت فروش — ${selectedCompany.name}`,
                  targetType: 'company',
                  companyId: selectedCompany.id,
                  contactId: contacts[0]?.id ?? null,
                  productId: prod.id,
                  campaignId: enrollments[0]?.campaignId ?? null,
                  stage: 'new_opportunity',
                  value: { ...prod.unitPrice },
                  probability: 25,
                  expectedCloseDate: new Date(Date.now() + 21 * 86400_000).toISOString().slice(0, 10),
                  assignedUser: state.settings.ownerName,
                  nextAction: 'تماس اولیه معرفی پیشنهاد',
                  notes: 'ساخته‌شده از صفحه پروفایل شرکت',
                });
                navigate({ page: 'pipeline' });
              }}
            >
              ساخت فرصت فروش
            </Button>
          </div>
        </div>

        <Tabs
          activeId={detailTab}
          onChange={setDetailTab}
          tabs={[
            { id: 'profile', label: 'پروفایل و شواهد تحقیق', count: selectedCompany.evidence.length },
            { id: 'matches', label: 'تناسب محصول (Product Match)', count: matches.length },
            { id: 'contacts', label: 'مخاطبان', count: contacts.length },
            { id: 'campaigns', label: 'کمپین‌ها', count: enrollments.length },
            { id: 'conversations', label: 'مکالمات', count: conversations.length },
            { id: 'calls', label: 'تماس‌ها', count: calls.length },
            { id: 'notes', label: 'یادداشت و تاریخچه', count: selectedCompany.notes.length + activities.length },
          ]}
        />

        {detailTab === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Surface className="lg:col-span-2" title="شواهد تحقیقاتی (تفکیک تأییدشده از تخمینی)">
              {selectedCompany.evidence.length === 0 ? (
                <p className="text-xs text-slate-500">هنوز شواهدی ثبت نشده است.</p>
              ) : (
                <div className="divide-y divide-[#1f2a38]">
                  {selectedCompany.evidence.map((ev) => {
                    const badge = verificationBadge(ev.verificationStatus);
                    return (
                      <div key={ev.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5 text-xs">
                        <div className="flex items-start justify-between gap-3">
                          <span className="text-slate-100 leading-relaxed">{ev.finding}</span>
                          <StatusBadge label={badge.label} tone={badge.tone} />
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap">
                          <span>منبع: {ev.source}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">اطمینان: {ev.confidence}٪</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatDateFa(ev.collectedAt)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Surface>

            <Surface title="اطلاعات پایه کسب‌وکار">
              <dl className="space-y-3 text-xs">
                <div><dt className="text-slate-500">توضیحات</dt><dd className="text-slate-300 mt-0.5 leading-relaxed">{selectedCompany.description}</dd></div>
                <div><dt className="text-slate-500">مدل کسب‌وکار / اندازه</dt><dd className="text-slate-200 mt-0.5">{selectedCompany.businessType} · {selectedCompany.size}</dd></div>
                <div><dt className="text-slate-500">وب‌سایت</dt><dd className="ltr font-mono text-right text-blue-400 mt-0.5">{selectedCompany.website}</dd></div>
                <div><dt className="text-slate-500">ایمیل عمومی</dt><dd className="ltr font-mono text-right text-slate-200 mt-0.5">{selectedCompany.email}</dd></div>
                <div><dt className="text-slate-500">کانال‌های شناسایی‌شده</dt><dd className="text-slate-300 mt-0.5">{selectedCompany.channels.join(' · ')}</dd></div>
              </dl>
            </Surface>
          </div>
        )}

        {detailTab === 'matches' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {matches.length === 0 ? (
              <EmptyState title="تناسب محصولی ارزیابی نشده" description="هنوز Product Match برای این شرکت ثبت نشده است." />
            ) : (
              matches.map((m) => {
                const product = state.products.find((p) => p.id === m.productId);
                return (
                  <Surface
                    key={m.id}
                    title={product?.name ?? m.productId}
                    action={
                      <span
                        className={`text-sm font-semibold tabular-nums ${
                          m.qualificationStatus === 'qualified'
                            ? 'text-emerald-400'
                            : m.qualificationStatus === 'review_required'
                              ? 'text-amber-400'
                              : 'text-rose-400'
                        }`}
                      >
                        {m.fitScore} / 100
                      </span>
                    }
                  >
                    <div className="space-y-3 text-xs">
                      <StatusBadge
                        label={
                          m.qualificationStatus === 'qualified'
                            ? 'واجد شرایط (Qualified)'
                            : m.qualificationStatus === 'review_required'
                              ? 'نیاز به بررسی'
                              : 'نامتناسب (Disqualified)'
                        }
                        tone={
                          m.qualificationStatus === 'qualified'
                            ? 'success'
                            : m.qualificationStatus === 'review_required'
                              ? 'warning'
                              : 'error'
                        }
                      />
                      <div>
                        <div className="text-slate-500 mb-1">چرا این محصول مرتبط است؟</div>
                        <ul className="space-y-1 text-slate-200 list-disc list-inside">
                          {m.reasons.map((r, i) => <li key={i}>{r}</li>)}
                        </ul>
                      </div>
                      {m.positiveEvidence.length > 0 && (
                        <div>
                          <div className="text-emerald-400/90 mb-1">شواهد مثبت</div>
                          <ul className="space-y-1 text-slate-300 list-disc list-inside">
                            {m.positiveEvidence.map((e, i) => <li key={i}>{e}</li>)}
                          </ul>
                        </div>
                      )}
                      {m.missingEvidence.length > 0 && (
                        <div>
                          <div className="text-amber-400/90 mb-1">شواهد مفقود / نیازمند استعلام</div>
                          <ul className="space-y-1 text-slate-400 list-disc list-inside">
                            {m.missingEvidence.map((e, i) => <li key={i}>{e}</li>)}
                          </ul>
                        </div>
                      )}
                      <div className="pt-2 border-t border-[#1f2a38] text-slate-300">
                        <span className="text-slate-500">پیشنهاد توصیه‌شده: </span>
                        {m.recommendedOffer}
                      </div>
                    </div>
                  </Surface>
                );
              })
            )}
          </div>
        )}

        {detailTab === 'contacts' && (
          <Surface title="افراد و تصمیم‌گیرندگان مرتبط">
            {contacts.length === 0 ? (
              <p className="text-xs text-slate-500">هنوز مخاطبی برای این شرکت ثبت نشده است.</p>
            ) : (
              <div className="divide-y divide-[#1f2a38]">
                {contacts.map((ct) => (
                  <div key={ct.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-100">{ct.name}</span>
                        {ct.isDecisionMaker && <StatusBadge label="تصمیم‌گیرنده" tone="info" />}
                        {ct.doNotContact && <StatusBadge label="منع تماس (DNC)" tone="error" />}
                      </div>
                      <div className="text-slate-400 mt-0.5 flex items-center gap-2 flex-wrap">
                        <span>{ct.role}</span>
                        <span aria-hidden="true">·</span>
                        <span className="ltr font-mono">{ct.phone}</span>
                        <span aria-hidden="true">·</span>
                        <span className="ltr font-mono">{ct.email}</span>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={ct.doNotContact ? 'secondary' : 'danger'}
                      icon={<ShieldBan className="w-3.5 h-3.5" />}
                      onClick={() => toggleDoNotContact(ct.id)}
                    >
                      {ct.doNotContact ? 'لغو منع تماس' : 'فعال‌سازی DNC'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Surface>
        )}

        {detailTab === 'campaigns' && (
          <Surface
            title="حضور مستقل در کمپین‌ها (Enrollments)"
            action={
              <div className="flex items-center gap-2">
                <select
                  aria-label="انتخاب کمپین"
                  value={enrollCampId}
                  onChange={(e) => setEnrollCampId(e.target.value)}
                  className="bg-[#0b0f14] border border-[#243142] rounded px-2 py-1 text-xs text-slate-200"
                >
                  {state.campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => enrollCompanyInCampaign(enrollCampId, selectedCompany.id, contacts[0]?.id)}
                >
                  ورود به کمپین
                </Button>
              </div>
            }
          >
            {enrollments.length === 0 ? (
              <p className="text-xs text-slate-500">این شرکت هنوز وارد هیچ کمپینی نشده است.</p>
            ) : (
              <ul className="divide-y divide-[#1f2a38] text-xs">
                {enrollments.map((enr) => {
                  const camp = state.campaigns.find((c) => c.id === enr.campaignId);
                  return (
                    <li key={enr.id} className="py-3 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'campaigns', selectedCampaignId: enr.campaignId })}
                        className="text-blue-400 hover:underline font-medium cursor-pointer"
                      >
                        {camp?.name ?? enr.campaignId}
                      </button>
                      <div className="flex items-center gap-4">
                        <span className="tabular-nums text-emerald-400 font-medium">{enr.fitScore}/100</span>
                        <span className="text-slate-300">{labelForFunnelStage(enr.funnelStage)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Surface>
        )}

        {detailTab === 'conversations' && (
          <Surface title="مکالمات مرتبط">
            {conversations.length === 0 ? (
              <p className="text-xs text-slate-500">مکالمه‌ای ثبت نشده است.</p>
            ) : (
              <div className="space-y-3 text-xs">
                {conversations.map((cv) => (
                  <div key={cv.id} className="p-3 bg-[#0e131a] border border-[#1f2a38] rounded">
                    <div className="text-slate-400 mb-1.5">
                      {labelForChannel(cv.channel)} · {cv.messages.length} پیام
                    </div>
                    <p className="text-slate-200 leading-relaxed">
                      {cv.messages[cv.messages.length - 1]?.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Surface>
        )}

        {detailTab === 'calls' && (
          <Surface title="تاریخچه تماس‌ها">
            {calls.length === 0 ? (
              <p className="text-xs text-slate-500">تماسی برای این شرکت ثبت نشده است.</p>
            ) : (
              <ul className="divide-y divide-[#1f2a38] text-xs">
                {calls.map((c) => (
                  <li key={c.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="ltr font-mono text-slate-200 text-right">{c.sourceNumber} → {c.dialedDid}</div>
                      <div className="text-slate-500 mt-0.5">{c.notes}</div>
                    </div>
                    <StatusBadge
                      label={c.status === 'missed' ? 'ازدست‌رفته' : labelForCallOutcome(c.outcome)}
                      tone={c.status === 'missed' ? 'error' : c.isQualified ? 'success' : 'neutral'}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Surface>
        )}

        {detailTab === 'notes' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Surface title="یادداشت‌های فروش">
              <div className="flex gap-2 mb-4">
                <input
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="یادداشت جدید..."
                  className={inputClass}
                />
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    addCompanyNote(selectedCompany.id, noteInput);
                    setNoteInput('');
                  }}
                >
                  ثبت
                </Button>
              </div>
              <ul className="space-y-2 text-xs text-slate-300">
                {selectedCompany.notes.map((n, i) => (
                  <li key={i} className="p-2.5 bg-[#0e131a] border border-[#1f2a38] rounded">{n}</li>
                ))}
              </ul>
            </Surface>
            <Surface title="رویدادهای مرتبط">
              <ul className="divide-y divide-[#1f2a38] text-xs">
                {activities.map((a) => (
                  <li key={a.id} className="py-2">
                    <div className="text-slate-200 font-medium">{a.title}</div>
                    <div className="text-slate-500 mt-0.5">{formatDateTimeFa(a.timestamp)}</div>
                  </li>
                ))}
              </ul>
            </Surface>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">مشتریان بالقوه (شرکت‌ها و مخاطبان)</h1>
          <p className="text-xs text-slate-400 mt-1">
            مخزن مرکزی یکتا با کنترل خودکار عدم تکرار بر اساس دامنه، شماره تلفن و ایمیل
          </p>
        </div>
        <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setAddModalOpen(true)}>
          افزودن شرکت جدید
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="جستجو نام، دامنه، شهر یا تلفن..."
            className="w-full sm:w-64"
          />
          <select
            aria-label="فیلتر صنعت"
            value={industryFilter}
            onChange={(e) => setIndustryFilter(e.target.value)}
            className={`${selectClass} !w-auto min-w-[140px]`}
          >
            <option value="all">همه صنایع</option>
            {industries.map((ind) => (
              <option key={ind} value={ind}>{ind}</option>
            ))}
          </select>
          <select
            aria-label="فیلتر محصول مرتبط"
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            className={`${selectClass} !w-auto min-w-[160px]`}
          >
            <option value="all">همه محصولات</option>
            {state.products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <select
            aria-label="فیلتر وضعیت صلاحیت"
            value={qualFilter}
            onChange={(e) => setQualFilter(e.target.value)}
            className={`${selectClass} !w-auto min-w-[140px]`}
          >
            <option value="all">همه وضعیت‌ها</option>
            <option value="qualified">واجد شرایط</option>
            <option value="review_required">نیاز به بررسی</option>
            <option value="disqualified">نامتناسب</option>
          </select>
        </div>

        <SegmentedControl
          options={[
            { id: 'table', label: 'جدول' },
            { id: 'grid', label: 'کارت' },
          ]}
          value={viewMode}
          onChange={(v) => setViewMode(v as 'table' | 'grid')}
        />
      </div>

      {selectedIds.length > 0 && (
        <div className="bg-[#18202c] border border-blue-500/40 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-slate-200 tabular-nums">{selectedIds.length} شرکت انتخاب شده‌اند</span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                const targetCamp = state.campaigns[0]?.id;
                if (targetCamp) {
                  selectedIds.forEach((id) => enrollCompanyInCampaign(targetCamp, id));
                  setSelectedIds([]);
                }
              }}
            >
              افزودن گروهی به اولین کمپین فعال
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
              لغو انتخاب
            </Button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Building2 className="w-8 h-8" />}
          title="شرکتی با این فیلتر یافت نشد"
          description="فیلترها را تغییر دهید یا یک شرکت جدید ثبت کنید."
        />
      ) : viewMode === 'table' ? (
        <Surface noPadding>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead>
                <tr className="border-b border-[#1f2a38] text-slate-400 bg-[#0e131a]">
                  <th className="py-2.5 px-3 w-10">
                    <input
                      type="checkbox"
                      aria-label="انتخاب همه"
                      checked={selectedIds.length === filtered.length && filtered.length > 0}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? filtered.map((f) => f.id) : [])
                      }
                      className="accent-blue-500"
                    />
                  </th>
                  <th className="py-2.5 px-4 font-medium">نام شرکت</th>
                  <th className="py-2.5 px-4 font-medium">دامنه</th>
                  <th className="py-2.5 px-4 font-medium">صنعت · شهر</th>
                  <th className="py-2.5 px-4 font-medium">بالاترین Fit Score</th>
                  <th className="py-2.5 px-4 font-medium">کمپین‌ها</th>
                  <th className="py-2.5 px-4 font-medium">آخرین فعالیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f2a38]">
                {filtered.map((co) => {
                  const matches = state.productMatches.filter((m) => m.companyId === co.id);
                  const best = matches.sort((a, b) => b.fitScore - a.fitScore)[0];
                  const enrCount = state.enrollments.filter((e) => e.companyId === co.id).length;
                  return (
                    <tr key={co.id} className="hover:bg-[#151c27] transition-colors">
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          aria-label={`انتخاب ${co.name}`}
                          checked={selectedIds.includes(co.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, co.id] : prev.filter((id) => id !== co.id)
                            )
                          }
                          className="accent-blue-500"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => navigate({ page: 'prospects', selectedCompanyId: co.id })}
                          className="font-medium text-blue-400 hover:underline cursor-pointer text-right"
                        >
                          {co.name}
                        </button>
                      </td>
                      <td className="py-3 px-4 ltr font-mono text-right text-slate-400">{co.domain}</td>
                      <td className="py-3 px-4 text-slate-300">{co.industry} · {co.city}</td>
                      <td className="py-3 px-4 tabular-nums">
                        {best ? (
                          <span className={best.qualificationStatus === 'qualified' ? 'text-emerald-400 font-semibold' : 'text-amber-400'}>
                            {best.fitScore} / 100
                          </span>
                        ) : (
                          <span className="text-slate-500">N/A</span>
                        )}
                      </td>
                      <td className="py-3 px-4 tabular-nums text-slate-300">{enrCount}</td>
                      <td className="py-3 px-4 tabular-nums text-slate-500">{formatDateFa(co.lastActivityAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Surface>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((co) => {
            const best = state.productMatches
              .filter((m) => m.companyId === co.id)
              .sort((a, b) => b.fitScore - a.fitScore)[0];
            return (
              <div key={co.id} className="bg-[#121821] border border-[#1f2a38] rounded-lg p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-100">{co.name}</h2>
                  {best && (
                    <span className="text-xs font-semibold tabular-nums text-emerald-400">
                      {best.fitScore}/100
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-400">{co.industry} · {co.city}</div>
                <div className="text-[11px] ltr font-mono text-right text-slate-500">{co.domain}</div>
                <div className="pt-2 border-t border-[#1f2a38] flex justify-end">
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'prospects', selectedCompanyId: co.id })}
                    className="text-xs text-blue-400 hover:underline font-medium cursor-pointer"
                  >
                    مشاهده پروفایل
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* B2C Individual prospects quiet section (unified Contact model with companyId = null) */}
      <Surface
        title="مشتریان فردی (B2C بدون وابستگی به شرکت)"
        subtitle="ذخیره‌شده در مدل یکپارچه Contact با companyId = null"
        action={
          <Button size="sm" variant="secondary" icon={<UserPlus className="w-3.5 h-3.5" />} onClick={() => setAddIndividualOpen(true)}>
            افزودن مشتری فردی
          </Button>
        }
      >
        {individualContacts.length === 0 ? (
          <p className="text-xs text-slate-500">هنوز مشتری فردی ثبت نشده است.</p>
        ) : (
          <div className="divide-y divide-[#1f2a38] text-xs">
            {individualContacts.map((ind) => {
              const enrCount = state.enrollments.filter(
                (e) => e.targetType === 'individual' && e.contactId === ind.id
              ).length;
              return (
                <div key={ind.id} className="py-2.5 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <div>
                      <span className="font-medium text-slate-200">{ind.name}</span>
                      {(ind.city || ind.interest) && (
                        <span className="text-slate-500 mr-2">
                          · {[ind.city, ind.interest].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {enrCount} کمپین · {ind.doNotContact ? 'منع تماس (DNC)' : 'مجاز به تماس'}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="ltr font-mono text-slate-400">{ind.phone}</span>
                    {state.campaigns[0] && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => enrollIndividualInCampaign(state.campaigns[0].id, ind.id)}
                      >
                        ورود به کمپین
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Surface>

      <AddCompanyModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onAdd={(comp, contact, forceMerge) => addCompany(comp, contact, forceMerge)}
      />
      <AddIndividualContactModal
        open={addIndividualOpen}
        onClose={() => setAddIndividualOpen(false)}
        onAdd={(contact) => addIndividualContact(contact)}
      />
    </div>
  );
}

function AddIndividualContactModal({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (contact: {
    name: string;
    role: string;
    phone: string;
    email: string;
    city?: string;
    interest?: string;
    source?: string;
    isDecisionMaker: boolean;
    permissions: { sms: 'allowed'; whatsapp: 'allowed'; telegram: 'allowed'; email: 'allowed'; call: 'allowed' };
    doNotContact: boolean;
    preferredChannel: 'call' | 'whatsapp';
    notes: string;
  }) => { ok: true; contactId: string } | { ok: false; matchedContact: { name: string }; matchedBy: string[] };
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('تهران');
  const [interest, setInterest] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim() || !phone.trim()) {
      setError('نام و شماره تماس الزامی است.');
      return;
    }
    const res = onAdd({
      name: name.trim(),
      role: 'مشتری فردی (B2C)',
      phone: phone.trim(),
      email: email.trim(),
      city: city.trim() || undefined,
      interest: interest.trim() || undefined,
      source: 'ثبت دستی',
      isDecisionMaker: true,
      permissions: {
        sms: 'allowed',
        whatsapp: 'allowed',
        telegram: 'allowed',
        email: 'allowed',
        call: 'allowed',
      },
      doNotContact: false,
      preferredChannel: 'whatsapp',
      notes: '',
    });
    if (!res.ok) {
      setError(`مخاطب «${res.matchedContact.name}» بر اساس ${res.matchedBy.join(', ')} قبلاً ثبت شده است.`);
      return;
    }
    setName('');
    setPhone('');
    setEmail('');
    setInterest('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="افزودن مشتری فردی (B2C)"
      subtitle="بدون نیاز به ایجاد شرکت ساختگی — companyId به‌صورت null ذخیره می‌شود."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-xs text-rose-400 bg-rose-950/30 border border-rose-500/35 rounded p-2.5">{error}</div>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <FormField label="نام و نام خانوادگی" required>
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <FormField label="شماره تماس" required>
            <input className={`${inputClass} ltr text-right font-mono`} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </FormField>
          <FormField label="ایمیل (اختیاری)">
            <input className={`${inputClass} ltr text-right`} value={email} onChange={(e) => setEmail(e.target.value)} />
          </FormField>
          <FormField label="شهر">
            <input className={inputClass} value={city} onChange={(e) => setCity(e.target.value)} />
          </FormField>
        </div>
        <FormField label="علاقه‌مندی / محصول مدنظر">
          <input className={inputClass} value={interest} onChange={(e) => setInterest(e.target.value)} placeholder="مثال: خرید تابلو دست‌ساز" />
        </FormField>
        <div className="flex justify-end gap-2 pt-2 border-t border-[#1f2a38]">
          <Button variant="ghost" onClick={onClose}>انصراف</Button>
          <Button type="submit" variant="primary">ثبت مشتری فردی</Button>
        </div>
      </form>
    </Modal>
  );
}

function AddCompanyModal({
  open,
  onClose,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (
    company: Omit<Company, 'id' | 'createdAt' | 'lastActivityAt' | 'domain'>,
    contact?: {
      name: string;
      role: string;
      phone: string;
      email: string;
      isDecisionMaker: boolean;
      permissions: { sms: 'allowed'; whatsapp: 'allowed'; telegram: 'allowed'; email: 'allowed'; call: 'allowed' };
      doNotContact: boolean;
      preferredChannel: 'call';
      notes: string;
    },
    forceMerge?: boolean
  ) => { ok: true; companyId: string } | { ok: false; matchedCompany: Company; matchedBy: string[] };
}) {
  const [name, setName] = useState('');
  const [website, setWebsite] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [industry, setIndustry] = useState('تجارت الکترونیک');
  const [city, setCity] = useState('تهران');
  const [description, setDescription] = useState('');
  const [contactName, setContactName] = useState('');
  const [dupWarning, setDupWarning] = useState<{ matchedCompany: Company; matchedBy: string[] } | null>(null);
  const [error, setError] = useState('');

  const buildPayload = () => ({
    company: {
      name: name.trim(),
      website: website.trim(),
      phone: phone.trim(),
      email: email.trim(),
      industry: industry.trim(),
      businessType: 'B2B' as const,
      size: 'نامشخص',
      country: 'ایران',
      city: city.trim(),
      description: description.trim() || 'ثبت‌شده به‌صورت دستی در مخزن مرکزی.',
      channels: ['وب‌سایت'],
      socialProfiles: [],
      evidence: [],
      notes: [],
    },
    contact: contactName.trim()
      ? {
          name: contactName.trim(),
          role: 'رابط اصلی',
          phone: phone.trim(),
          email: email.trim(),
          isDecisionMaker: true,
          permissions: {
            sms: 'allowed' as const,
            whatsapp: 'allowed' as const,
            telegram: 'allowed' as const,
            email: 'allowed' as const,
            call: 'allowed' as const,
          },
          doNotContact: false,
          preferredChannel: 'call' as const,
          notes: '',
        }
      : undefined,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('نام شرکت الزامی است.');
      return;
    }
    const { company, contact } = buildPayload();
    const res = onAdd(company, contact, false);
    if (!res.ok) {
      setDupWarning({ matchedCompany: res.matchedCompany, matchedBy: res.matchedBy });
      return;
    }
    setDupWarning(null);
    setName('');
    setWebsite('');
    setPhone('');
    setEmail('');
    setDescription('');
    setContactName('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        setDupWarning(null);
        onClose();
      }}
      title="افزودن شرکت به مخزن مرکزی"
      subtitle="دامنه، شماره تلفن و ایمیل پیش از ثبت برای جلوگیری از تکرار بررسی می‌شوند."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-xs text-rose-400 bg-rose-950/30 border border-rose-500/35 rounded p-2.5">{error}</div>}
        {dupWarning && (
          <div className="p-3.5 rounded-lg bg-amber-950/30 border border-amber-500/45 space-y-2.5 text-xs">
            <div className="flex items-start gap-2 text-amber-300 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>هشدار رکورد تکراری احتمالی</span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              شرکت «{dupWarning.matchedCompany.name}» بر اساس{' '}
              <span className="font-mono text-amber-300">{dupWarning.matchedBy.join(', ')}</span>{' '}
              قبلاً در سیستم وجود دارد.
            </p>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  const { company, contact } = buildPayload();
                  onAdd(company, contact, true);
                  setDupWarning(null);
                  onClose();
                }}
              >
                ادغام در پروفایل موجود
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDupWarning(null)}>
                ویرایش اطلاعات
              </Button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <FormField label="نام شرکت" required>
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="نام شرکت یا گالری" />
          </FormField>
          <FormField label="صنعت">
            <input className={inputClass} value={industry} onChange={(e) => setIndustry(e.target.value)} />
          </FormField>
          <FormField label="وب‌سایت" hint="مثال برای تست تکرار: parskala-demo.ir">
            <input className={`${inputClass} ltr text-right`} value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://example.ir" />
          </FormField>
          <FormField label="تلفن">
            <input className={`${inputClass} ltr text-right font-mono`} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="02188441120" />
          </FormField>
          <FormField label="ایمیل">
            <input className={`${inputClass} ltr text-right`} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="info@example.ir" />
          </FormField>
          <FormField label="شهر">
            <input className={inputClass} value={city} onChange={(e) => setCity(e.target.value)} />
          </FormField>
        </div>

        <FormField label="نام مخاطب / تصمیم‌گیرنده (اختیاری)">
          <div className="relative">
            <input className={inputClass} value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="نام و نام خانوادگی" />
            <UserPlus className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3 pointer-events-none" />
          </div>
        </FormField>

        <FormField label="توضیحات">
          <textarea rows={2} className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} />
        </FormField>

        <div className="flex justify-end gap-2 pt-2 border-t border-[#1f2a38]">
          <Button variant="ghost" onClick={onClose}>انصراف</Button>
          <Button type="submit" variant="primary">بررسی و ثبت</Button>
        </div>
      </form>
    </Modal>
  );
}
