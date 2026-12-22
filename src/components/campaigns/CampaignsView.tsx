import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Megaphone,
  Pause,
  PhoneIncoming,
  Play,
  Plus,
} from 'lucide-react';
import {
  computeDashboardKPIs,
  computeFunnelCounts,
  getCampaignTrackingNumbers,
  getPrimaryCampaignDid,
} from '../../domain/logic';
import {
  formatMoney,
  formatMoneyByCurrency,
  formatNumber,
  labelForCampaignStatus,
  labelForFunnelStage,
} from '../../domain/formatters';
import { useSalesEngine } from '../../state/store';
import {
  Breadcrumb,
  Button,
  EmptyState,
  MetricCard,
  SearchInput,
  SegmentedControl,
  StatusBadge,
  Surface,
  Tabs,
} from '../ui/Primitives';
import { CampaignWizard } from './CampaignWizard';
import { WorkflowCanvas } from '../workflow/WorkflowCanvas';

export function CampaignsView() {
  const {
    state,
    nav,
    appMode,
    navigate,
    updateCampaignStatus,
    runDiscoverySimulation,
    simulateIncomingCall,
    enrollCompanyInCampaign,
    enrollIndividualInCampaign,
    updateEnrollmentStage,
  } = useSalesEngine();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [wizardOpen, setWizardOpen] = useState(Boolean(nav.openWizardForProductId));
  const [detailTab, setDetailTab] = useState(nav.campaignDetailTab || 'overview');
  const [enrollCompanyId, setEnrollCompanyId] = useState(state.companies[0]?.id ?? '');
  const [enrollIndividualId, setEnrollIndividualId] = useState('');

  useEffect(() => {
    if (nav.openWizardForProductId) {
      setWizardOpen(true);
    }
  }, [nav.openWizardForProductId]);

  useEffect(() => {
    if (nav.campaignDetailTab) {
      setDetailTab(nav.campaignDetailTab);
    }
  }, [nav.campaignDetailTab]);

  const selectedCampaign = useMemo(
    () => state.campaigns.find((c) => c.id === nav.selectedCampaignId) ?? null,
    [state.campaigns, nav.selectedCampaignId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.campaigns.filter((c) => {
      const matchQ = !q || c.name.toLowerCase().includes(q) || c.market.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'all' || c.status === statusFilter;
      return matchQ && matchStatus;
    });
  }, [state.campaigns, search, statusFilter]);

  if (wizardOpen) {
    return (
      <CampaignWizard
        initialProductId={nav.openWizardForProductId ?? undefined}
        onClose={() => {
          setWizardOpen(false);
          navigate({ page: 'campaigns', openWizardForProductId: null });
        }}
        onCreated={(campId, openCanvas) => {
          setWizardOpen(false);
          setDetailTab(openCanvas ? 'workflow' : 'overview');
          navigate({
            page: 'campaigns',
            selectedCampaignId: campId,
            openWizardForProductId: null,
            campaignDetailTab: openCanvas ? 'workflow' : 'overview',
          });
        }}
      />
    );
  }

  if (selectedCampaign) {
    const product = state.products.find((p) => p.id === selectedCampaign.productId);
    const bu = state.businessUnits.find((b) => b.id === selectedCampaign.businessUnitId);
    const workflowDef = state.workflowDefinitions.find((w) => w.id === selectedCampaign.workflowId);
    const trackingNumbers = getCampaignTrackingNumbers(state, selectedCampaign.id);
    const primaryDid = getPrimaryCampaignDid(state, selectedCampaign.id);
    const enrollments = state.enrollments.filter((e) => e.campaignId === selectedCampaign.id);
    const kpis = computeDashboardKPIs(state, { campaignId: selectedCampaign.id });
    const funnel = computeFunnelCounts(state, selectedCampaign.id);
    const activities = state.activities.filter((a) => a.campaignId === selectedCampaign.id);
    const unenrolled = state.companies.filter(
      (co) => !enrollments.some((e) => e.targetType === 'company' && e.companyId === co.id)
    );
    const unenrolledIndividuals = state.contacts.filter(
      (ct) =>
        ct.companyId === null &&
        !enrollments.some((e) => e.targetType === 'individual' && e.contactId === ct.id)
    );
    const revenueDisplay = kpis.campaignRevenue
      ? formatMoney(kpis.campaignRevenue)
      : formatMoneyByCurrency(kpis.campaignRevenueByCurrency.byCurrency);
    const costDisplay = kpis.totalCampaignCost
      ? formatMoney(kpis.totalCampaignCost)
      : formatMoneyByCurrency(kpis.totalCampaignCostByCurrency.byCurrency);

    return (
      <div className="space-y-5">
        <Breadcrumb
          items={[
            { label: 'کمپین‌ها', onClick: () => navigate({ page: 'campaigns', selectedCampaignId: null }) },
            { label: selectedCampaign.name },
          ]}
        />

        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-[#1f2a38]">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-xl font-semibold text-slate-100">{selectedCampaign.name}</h1>
              <StatusBadge
                label={labelForCampaignStatus(selectedCampaign.status)}
                tone={selectedCampaign.status === 'active' ? 'success' : selectedCampaign.status === 'paused' ? 'warning' : 'neutral'}
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400 mt-1.5 flex-wrap">
              <span>{bu?.name ?? ''}</span>
              {bu && <span aria-hidden="true">·</span>}
              <span>{product?.name ?? 'محصول'}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedCampaign.market}</span>
              <span aria-hidden="true">·</span>
              <span className="ltr font-mono text-slate-300">{primaryDid}</span>
              {trackingNumbers.length > 1 && (
                <span className="text-[11px] text-slate-500 tabular-nums">
                  (+{trackingNumbers.length - 1} خط دیگر)
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              icon={<ArrowRight className="w-4 h-4" />}
              onClick={() => navigate({ page: 'campaigns', selectedCampaignId: null })}
            >
              بازگشت
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={appMode !== 'demo'}
              icon={<Compass className="w-3.5 h-3.5" />}
              onClick={() => runDiscoverySimulation(selectedCampaign.id)}
            >
              اجرای Discovery (دمو)
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={appMode !== 'demo'}
              icon={<PhoneIncoming className="w-3.5 h-3.5 text-emerald-400" />}
              onClick={() => simulateIncomingCall({ campaignId: selectedCampaign.id, missed: false })}
            >
              تست تماس این کمپین
            </Button>
            <Button
              size="sm"
              variant={selectedCampaign.status === 'active' ? 'danger' : 'primary'}
              icon={selectedCampaign.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              onClick={() =>
                updateCampaignStatus(
                  selectedCampaign.id,
                  selectedCampaign.status === 'active' ? 'paused' : 'active'
                )
              }
            >
              {selectedCampaign.status === 'active' ? 'توقف کمپین' : 'فعال‌سازی'}
            </Button>
          </div>
        </div>

        <Tabs
          activeId={detailTab}
          onChange={setDetailTab}
          tabs={[
            { id: 'overview', label: 'نمای کلی' },
            { id: 'audience', label: 'مخاطب و ICP' },
            { id: 'workflow', label: 'Workflow Canvas' },
            { id: 'offers', label: 'پیشنهاد و CTA' },
            { id: 'enrollments', label: 'مخاطبان واردشده', count: enrollments.length },
            { id: 'analytics', label: 'عملکرد و KPI' },
            { id: 'activity', label: 'فعالیت‌ها', count: activities.length },
            { id: 'settings', label: 'تنظیمات' },
          ]}
        />

        {detailTab === 'overview' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <MetricCard label="تماس‌های واجد شرایط" value={formatNumber(kpis.qualifiedInboundCalls)} tone="success" />
              <MetricCard label="مخاطبان واردشده" value={formatNumber(enrollments.length)} />
              <MetricCard
                label="هزینه هر تماس واجد شرایط"
                value={kpis.costPerQualifiedCall === null ? 'N/A' : formatMoney(kpis.costPerQualifiedCall)}
              />
              <MetricCard label="درآمد ثبت‌شده" value={revenueDisplay} tone="info" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Surface title="هدف و شرح کمپین">
                <p className="text-xs text-slate-300 leading-relaxed">{selectedCampaign.description}</p>
                <div className="mt-4 pt-3 border-t border-[#1f2a38] text-xs space-y-1.5">
                  <div><span className="text-slate-500">هدف اصلی:</span> <span className="text-slate-200">{selectedCampaign.goal}</span></div>
                  <div><span className="text-slate-500">پیشنهاد فعال:</span> <span className="text-slate-200">{selectedCampaign.offer.title}</span></div>
                  <div><span className="text-slate-500">دعوت به اقدام:</span> <span className="text-slate-200">{selectedCampaign.offer.cta}</span></div>
                </div>
              </Surface>

              <Surface title="وضعیت قیف بازاریابی کمپین">
                <div className="space-y-2">
                  {funnel.map((f) => (
                    <div key={f.stage} className="flex items-center justify-between gap-3 text-xs">
                      <span className="text-slate-300 w-32 truncate">{f.label}</span>
                      <div className="flex-1 h-2 bg-[#0e131a] rounded overflow-hidden">
                        <div
                          className="h-full bg-blue-500"
                          style={{
                            width: `${enrollments.length ? (f.count / enrollments.length) * 100 : 0}%`,
                          }}
                        />
                      </div>
                      <span className="tabular-nums text-slate-200 w-6 text-left">{f.count}</span>
                    </div>
                  ))}
                </div>
              </Surface>
            </div>
          </div>
        )}

        {detailTab === 'audience' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Surface title="مشخصات مشتری ایده‌آل (ICP)">
              <dl className="space-y-3 text-xs">
                <div><dt className="text-slate-500">صنایع</dt><dd className="text-slate-200 mt-0.5">{selectedCampaign.icp.industries.join(' · ')}</dd></div>
                <div><dt className="text-slate-500">مناطق جغرافیایی</dt><dd className="text-slate-200 mt-0.5">{selectedCampaign.icp.geography.join(' · ')}</dd></div>
                <div><dt className="text-slate-500">معیارهای مثبت</dt><dd className="text-emerald-400 mt-0.5">{selectedCampaign.icp.positiveCriteria.join(' · ')}</dd></div>
                <div><dt className="text-slate-500">معیارهای منفی</dt><dd className="text-rose-400 mt-0.5">{selectedCampaign.icp.negativeCriteria.join(' · ')}</dd></div>
              </dl>
            </Surface>
            <Surface title="استراتژی کشف (Discovery)">
              <ul className="space-y-2 text-xs">
                {selectedCampaign.discovery.sources.map((s) => (
                  <li key={s.id} className="flex items-center justify-between border-b border-[#1f2a38] pb-2 last:border-0">
                    <span className="text-slate-200">{s.label}</span>
                    <StatusBadge label={s.enabled ? 'فعال' : 'غیرفعال'} tone={s.enabled ? 'success' : 'neutral'} />
                  </li>
                ))}
              </ul>
              <div className="mt-3 pt-3 border-t border-[#1f2a38] text-xs text-slate-400">
                کلیدواژه‌ها: {selectedCampaign.discovery.keywords.join(' · ')}
              </div>
            </Surface>
          </div>
        )}

        {detailTab === 'workflow' && workflowDef && <WorkflowCanvas definition={workflowDef} />}

        {detailTab === 'offers' && (
          <Surface title="پیشنهاد فروش و دعوت به اقدام">
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div><dt className="text-slate-500 mb-1">عنوان پیشنهاد</dt><dd className="text-slate-100 font-medium">{selectedCampaign.offer.title}</dd></div>
              <div>
                <dt className="text-slate-500 mb-1">شماره‌های ردیابی تماس (DID)</dt>
                <dd className="space-y-1">
                  {trackingNumbers.length === 0 ? (
                    <span className="text-slate-500">—</span>
                  ) : (
                    trackingNumbers.map((tn) => (
                      <div key={tn.id} className="flex items-center gap-2">
                        <span className="ltr font-mono text-slate-100">{tn.number}</span>
                        <span className="text-slate-500">({tn.label})</span>
                      </div>
                    ))
                  )}
                </dd>
              </div>
              <div className="md:col-span-2"><dt className="text-slate-500 mb-1">ارزش پیشنهادی</dt><dd className="text-slate-200">{selectedCampaign.offer.valueProposition}</dd></div>
              <div className="md:col-span-2"><dt className="text-slate-500 mb-1">دعوت به اقدام (CTA)</dt><dd className="text-slate-200">{selectedCampaign.offer.cta}</dd></div>
            </dl>
          </Surface>
        )}

        {detailTab === 'enrollments' && (
          <Surface
            title="وضعیت مستقل مخاطبان در این کمپین"
            subtitle="هر شرکت بدون ایجاد رکورد تکراری می‌تواند در چند کمپین حضور مستقل داشته باشد."
            action={
              (unenrolled.length > 0 || unenrolledIndividuals.length > 0) && (
                <div className="flex flex-wrap items-center gap-2">
                  {unenrolled.length > 0 && (
                    <>
                      <select
                        aria-label="انتخاب شرکت برای ورود به کمپین"
                        value={enrollCompanyId}
                        onChange={(e) => setEnrollCompanyId(e.target.value)}
                        className="bg-[#0b0f14] border border-[#243142] rounded px-2.5 py-1.5 text-xs text-slate-200"
                      >
                        {unenrolled.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          const target = unenrolled.find((u) => u.id === enrollCompanyId) ?? unenrolled[0];
                          if (target) enrollCompanyInCampaign(selectedCampaign.id, target.id);
                        }}
                      >
                        افزودن شرکت
                      </Button>
                    </>
                  )}
                  {unenrolledIndividuals.length > 0 && (
                    <>
                      <select
                        aria-label="انتخاب مشتری فردی برای ورود به کمپین"
                        value={enrollIndividualId || unenrolledIndividuals[0].id}
                        onChange={(e) => setEnrollIndividualId(e.target.value)}
                        className="bg-[#0b0f14] border border-[#243142] rounded px-2.5 py-1.5 text-xs text-slate-200"
                      >
                        {unenrolledIndividuals.map((ct) => (
                          <option key={ct.id} value={ct.id}>
                            {ct.name} (B2C)
                          </option>
                        ))}
                      </select>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const target =
                            unenrolledIndividuals.find((ct) => ct.id === enrollIndividualId) ??
                            unenrolledIndividuals[0];
                          if (target) enrollIndividualInCampaign(selectedCampaign.id, target.id);
                        }}
                      >
                        افزودن فردی
                      </Button>
                    </>
                  )}
                </div>
              )
            }
            noPadding
          >
            {enrollments.length === 0 ? (
              <div className="p-5">
                <EmptyState title="هنوز مخاطبی وارد نشده است" description="از دکمه افزودن یا اجرای Discovery استفاده کنید." />
              </div>
            ) : (
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-[#1f2a38] text-slate-400 bg-[#0e131a]">
                    <th className="py-2.5 px-4 font-medium">مخاطب</th>
                    <th className="py-2.5 px-4 font-medium">نوع</th>
                    <th className="py-2.5 px-4 font-medium">امتیاز تناسب</th>
                    <th className="py-2.5 px-4 font-medium">مرحله قیف</th>
                    <th className="py-2.5 px-4 font-medium">تلاش‌ها</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f2a38]">
                  {enrollments.map((enr) => {
                    const comp = enr.companyId
                      ? state.companies.find((c) => c.id === enr.companyId)
                      : null;
                    const contact = enr.contactId
                      ? state.contacts.find((ct) => ct.id === enr.contactId)
                      : null;
                    const isCompany = enr.targetType === 'company' && enr.companyId;
                    return (
                      <tr key={enr.id} className="hover:bg-[#151c27]">
                        <td className="py-3 px-4">
                          {isCompany ? (
                            <button
                              type="button"
                              onClick={() => navigate({ page: 'prospects', selectedCompanyId: enr.companyId })}
                              className="text-blue-400 hover:underline font-medium cursor-pointer"
                            >
                              {comp?.name ?? enr.companyId}
                            </button>
                          ) : (
                            <span className="text-slate-100 font-medium">
                              {contact?.name ?? enr.contactId ?? 'نامشخص'}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge
                            label={enr.targetType === 'individual' ? 'B2C فردی' : 'B2B شرکت'}
                            tone={enr.targetType === 'individual' ? 'info' : 'neutral'}
                          />
                        </td>
                        <td className="py-3 px-4 tabular-nums font-semibold text-emerald-400">{enr.fitScore}/100</td>
                        <td className="py-3 px-4">
                          <select
                            aria-label="تغییر مرحله قیف"
                            value={enr.funnelStage}
                            onChange={(e) =>
                              updateEnrollmentStage(enr.id, e.target.value as typeof enr.funnelStage)
                            }
                            className="bg-[#0b0f14] border border-[#243142] rounded px-2 py-1 text-xs text-slate-200"
                          >
                            {(
                              [
                                'discovered',
                                'researched',
                                'qualified',
                                'approved',
                                'entered_campaign',
                                'initial_outreach',
                                'follow_up',
                                'responded',
                                'interested',
                                'sales_handoff',
                                'disqualified',
                              ] as const
                            ).map((st) => (
                              <option key={st} value={st}>
                                {labelForFunnelStage(st)}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-4 tabular-nums text-slate-300">{enr.attempts}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Surface>
        )}

        {detailTab === 'analytics' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <MetricCard label="کل هزینه کمپین" value={costDisplay} />
            <MetricCard label="تماس‌های پاسخ داده شده" value={formatNumber(kpis.answeredCalls)} />
            <MetricCard
              label="نرخ تبدیل تماس به فروش"
              value={kpis.callToSaleConversion === null ? 'N/A' : `${kpis.callToSaleConversion.toFixed(1)}%`}
            />
          </div>
        )}

        {detailTab === 'activity' && (
          <Surface title="رویدادهای کمپین">
            {activities.length === 0 ? (
              <p className="text-xs text-slate-500">رویدادی ثبت نشده.</p>
            ) : (
              <ul className="divide-y divide-[#1f2a38]">
                {activities.map((a) => (
                  <li key={a.id} className="py-2.5 text-xs">
                    <div className="text-slate-100 font-medium">{a.title}</div>
                    <div className="text-slate-500 mt-0.5">{a.description}</div>
                  </li>
                ))}
              </ul>
            )}
          </Surface>
        )}

        {detailTab === 'settings' && (
          <Surface title="محدودیت‌ها و کنترل انسانی">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div><dt className="text-slate-500">سقف بودجه</dt><dd className="text-slate-200 tabular-nums mt-0.5">{formatMoney(selectedCampaign.kpi.maxBudget)}</dd></div>
              <div><dt className="text-slate-500">حداکثر مخاطب در روز</dt><dd className="text-slate-200 tabular-nums mt-0.5">{selectedCampaign.kpi.maxContactsPerDay}</dd></div>
              <div><dt className="text-slate-500">حداکثر تلاش ارتباطی</dt><dd className="text-slate-200 tabular-nums mt-0.5">{selectedCampaign.kpi.maxAttempts}</dd></div>
              <div><dt className="text-slate-500">حداقل امتیاز صلاحیت</dt><dd className="text-slate-200 tabular-nums mt-0.5">{selectedCampaign.minQualifiedScore}/100</dd></div>
            </dl>
          </Surface>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">کمپین‌های بازاریابی و فروش</h1>
          <p className="text-xs text-slate-400 mt-1">
            هر کمپین منطق، مخاطب، شماره تماس اختصاصی (DID) و Workflow مستقل خود را دارد.
          </p>
        </div>
        <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setWizardOpen(true)}>
          ساخت کمپین جدید
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <SearchInput value={search} onChange={setSearch} placeholder="جستجو در کمپین‌ها..." className="w-full sm:w-72" />
          <SegmentedControl
            options={[
              { id: 'all', label: 'همه' },
              { id: 'active', label: 'فعال' },
              { id: 'paused', label: 'متوقف' },
              { id: 'draft', label: 'پیش‌نویس' },
            ]}
            value={statusFilter}
            onChange={setStatusFilter}
          />
        </div>
        <SegmentedControl
          options={[
            { id: 'grid', label: 'کارت' },
            { id: 'table', label: 'جدول' },
          ]}
          value={viewMode}
          onChange={(v) => setViewMode(v as 'grid' | 'table')}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="w-8 h-8" />}
          title="کمپینی پیدا نشد"
          description="یک کمپین جدید با Wizard ۱۰ مرحله‌ای و Workflow Canvas بسازید."
          action={<Button variant="primary" onClick={() => setWizardOpen(true)}>ساخت کمپین جدید</Button>}
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((camp) => {
            const product = state.products.find((p) => p.id === camp.productId);
            const kpis = computeDashboardKPIs(state, { campaignId: camp.id });
            const enrolled = state.enrollments.filter((e) => e.campaignId === camp.id).length;
            return (
              <div
                key={camp.id}
                className="bg-[#121821] border border-[#1f2a38] hover:border-[#2b394b] rounded-lg p-5 space-y-4 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-100">{camp.name}</h2>
                    <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
                      <span>{product?.name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="ltr font-mono">{getPrimaryCampaignDid(state, camp.id)}</span>
                    </div>
                  </div>
                  <StatusBadge
                    label={labelForCampaignStatus(camp.status)}
                    tone={camp.status === 'active' ? 'success' : camp.status === 'paused' ? 'warning' : 'neutral'}
                  />
                </div>

                <div className="grid grid-cols-4 gap-3 pt-2 border-t border-[#1f2a38] text-xs">
                  <div>
                    <div className="text-slate-500">مخاطب</div>
                    <div className="text-slate-100 font-semibold tabular-nums mt-0.5">{enrolled}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">تماس واجد</div>
                    <div className="text-emerald-400 font-semibold tabular-nums mt-0.5">{kpis.qualifiedInboundCalls}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">هزینه / تماس</div>
                    <div className="text-slate-200 tabular-nums mt-0.5 truncate">
                      {kpis.costPerQualifiedCall === null ? 'N/A' : formatMoney(kpis.costPerQualifiedCall)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">درآمد</div>
                    <div className="text-slate-100 font-semibold tabular-nums mt-0.5 truncate">
                      {kpis.campaignRevenue
                        ? formatMoney(kpis.campaignRevenue)
                        : formatMoneyByCurrency(kpis.campaignRevenueByCurrency.byCurrency)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1f2a38]">
                  <button
                    type="button"
                    onClick={() => {
                      setDetailTab('workflow');
                      navigate({ page: 'campaigns', selectedCampaignId: camp.id });
                    }}
                    className="text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    باز کردن Workflow Canvas
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDetailTab('overview');
                      navigate({ page: 'campaigns', selectedCampaignId: camp.id });
                    }}
                    className="text-xs text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                  >
                    جزئیات کمپین
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Surface noPadding>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead>
                <tr className="border-b border-[#1f2a38] text-slate-400 bg-[#0e131a]">
                  <th className="py-2.5 px-4 font-medium">نام کمپین</th>
                  <th className="py-2.5 px-4 font-medium">محصول</th>
                  <th className="py-2.5 px-4 font-medium">وضعیت</th>
                  <th className="py-2.5 px-4 font-medium">شماره DID</th>
                  <th className="py-2.5 px-4 font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f2a38]">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-[#151c27]">
                    <td className="py-3 px-4 font-medium text-slate-100">{c.name}</td>
                    <td className="py-3 px-4 text-slate-400">{state.products.find((p) => p.id === c.productId)?.name}</td>
                    <td className="py-3 px-4">
                      <StatusBadge label={labelForCampaignStatus(c.status)} tone={c.status === 'active' ? 'success' : 'neutral'} />
                    </td>
                    <td className="py-3 px-4 ltr font-mono text-right text-slate-300">
                      {getPrimaryCampaignDid(state, c.id)}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'campaigns', selectedCampaignId: c.id })}
                        className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                      >
                        مشاهده
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Surface>
      )}
    </div>
  );
}
