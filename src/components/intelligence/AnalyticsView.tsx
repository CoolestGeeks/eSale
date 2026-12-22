import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeDashboardKPIs,
  revenueByCampaign,
  revenueByProduct,
} from '../../domain/logic';
import {
  formatMoney,
  formatMoneyByCurrency,
  formatNumber,
  formatPercent,
} from '../../domain/formatters';
import { useSalesEngine } from '../../state/store';
import {
  MetricCard,
  SegmentedControl,
  Surface,
} from '../ui/Primitives';

export function AnalyticsView() {
  const { state, updateSettings } = useSalesEngine();
  const [days, setDays] = useState<'7' | '30' | 'all'>('all');

  const kpis = useMemo(
    () => computeDashboardKPIs(state, { days: days === 'all' ? 'all' : Number(days) }),
    [state, days]
  );
  const byCampaign = useMemo(() => revenueByCampaign(state), [state]);
  const byProduct = useMemo(() => revenueByProduct(state), [state]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">گزارش‌ها و تحلیل کسب‌وکار</h1>
          <p className="text-xs text-slate-400 mt-1">
            تمام شاخص‌ها مستقیماً از رویدادهای مشترک محاسبه می‌شوند؛ در صورت صفر بودن مخرج، مقدار N/A نمایش داده می‌شود.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            options={[
              { id: '7', label: '۷ روز' },
              { id: '30', label: '۳۰ روز' },
              { id: 'all', label: 'کل دوره' },
            ]}
            value={days}
            onChange={(v) => setDays(v as typeof days)}
          />
          <SegmentedControl
            options={[
              { id: 'call_number', label: 'Call Number DID' },
              { id: 'first_touch', label: 'First Touch' },
              { id: 'last_touch', label: 'Last Touch' },
            ]}
            value={state.settings.attributionModel}
            onChange={(v) =>
              updateSettings({
                attributionModel: v as 'call_number' | 'first_touch' | 'last_touch',
              })
            }
          />
        </div>
      </div>

      {/* North Star & Derived KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <MetricCard
          label="شاخص اصلی: تماس‌های ورودی واجد شرایط"
          value={formatNumber(kpis.qualifiedInboundCalls)}
          hint={`نرخ واجد شرایط: ${formatPercent(kpis.qualifiedCallRate)}`}
          tone="success"
        />
        <MetricCard
          label="هزینه هر تماس واجد شرایط"
          value={kpis.costPerQualifiedCall === null ? 'N/A' : formatMoney(kpis.costPerQualifiedCall)}
          hint={`هزینه کل: ${kpis.totalCampaignCost ? formatMoney(kpis.totalCampaignCost) : formatMoneyByCurrency(kpis.totalCampaignCostByCurrency.byCurrency)}`}
        />
        <MetricCard
          label="نرخ تبدیل تماس به فروش"
          value={formatPercent(kpis.callToSaleConversion)}
          hint={`${formatNumber(kpis.wonDeals)} معامله موفق`}
          tone="info"
        />
        <MetricCard
          label="نرخ واجد شرایط شدن سرنخ‌ها"
          value={formatPercent(kpis.qualificationRate)}
          hint={`${formatNumber(kpis.qualifiedProspects)} از ${formatNumber(state.companies.length)} شرکت`}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Surface title="درآمد بر اساس کمپین" subtitle={`مدل انتساب فعال: ${state.settings.attributionModel}`}>
          <div className="h-[260px] w-full ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCampaign} margin={{ top: 10, right: 16, left: 10, bottom: 0 }}>
                <CartesianGrid stroke="#1f2a38" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#94a3b8', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: string) => (v.length > 20 ? v.slice(0, 20) + '…' : v)}
                />
                <YAxis
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${Math.round(v / 1_000_000)}M`}
                />
                <Tooltip
                  formatter={(v: unknown, name: unknown, item: { payload?: { revenueByCurrency?: { singleCurrencyTotal: { currency: string } | null }; costByCurrency?: { singleCurrencyTotal: { currency: string } | null } } }) => {
                    const row = item?.payload;
                    const currency =
                      name === 'هزینه کمپین'
                        ? row?.costByCurrency?.singleCurrencyTotal?.currency
                        : row?.revenueByCurrency?.singleCurrencyTotal?.currency;
                    return formatMoney({ amount: Number(v), currency: currency ?? 'IRR' });
                  }}
                  contentStyle={{
                    backgroundColor: '#121821',
                    borderColor: '#2b394b',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#f1f5f9',
                  }}
                />
                <Bar dataKey="revenue" name="درآمد موفق" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="cost" name="هزینه کمپین" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Surface>

        <Surface title="درآمد و ارزش پایپ‌لاین بر اساس محصول">
          <div className="h-[260px] w-full ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byProduct} margin={{ top: 10, right: 16, left: 10, bottom: 0 }}>
                <CartesianGrid stroke="#1f2a38" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#94a3b8', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: string) => (v.length > 20 ? v.slice(0, 20) + '…' : v)}
                />
                <YAxis
                  tick={{ fill: '#94a3b8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${Math.round(v / 1_000_000)}M`}
                />
                <Tooltip
                  formatter={(v: unknown, _name: unknown, item: { payload?: { currency?: string } }) =>
                    formatMoney({ amount: Number(v), currency: item?.payload?.currency ?? 'IRR' })
                  }
                  contentStyle={{
                    backgroundColor: '#121821',
                    borderColor: '#2b394b',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#f1f5f9',
                  }}
                />
                <Bar dataKey="revenue" name="فروش موفق" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pipeline" name="فرصت‌های باز" fill="#38bdf8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Surface>
      </div>

      <Surface title="جدول مقایسه اقتصادی کمپین‌ها" noPadding>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead>
              <tr className="border-b border-[#1f2a38] text-slate-400 bg-[#0e131a]">
                <th className="py-2.5 px-4 font-medium">کمپین</th>
                <th className="py-2.5 px-4 font-medium">کل تماس</th>
                <th className="py-2.5 px-4 font-medium">تماس واجد شرایط</th>
                <th className="py-2.5 px-4 font-medium">هزینه کل</th>
                <th className="py-2.5 px-4 font-medium">هزینه / تماس واجد شرایط</th>
                <th className="py-2.5 px-4 font-medium">درآمد</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f2a38]">
              {byCampaign.map((row) => (
                <tr key={row.id}>
                  <td className="py-3 px-4 font-medium text-slate-100">{row.name}</td>
                  <td className="py-3 px-4 tabular-nums">{formatNumber(row.calls)}</td>
                  <td className="py-3 px-4 tabular-nums text-emerald-400">{formatNumber(row.qualifiedCalls)}</td>
                  <td className="py-3 px-4 tabular-nums text-slate-300">
                    {row.costByCurrency.singleCurrencyTotal
                      ? formatMoney(row.costByCurrency.singleCurrencyTotal)
                      : formatMoneyByCurrency(row.costByCurrency.byCurrency)}
                  </td>
                  <td className="py-3 px-4 tabular-nums text-slate-200">
                    {row.costPerQualifiedCall === null ? 'N/A' : formatMoney(row.costPerQualifiedCall)}
                  </td>
                  <td className="py-3 px-4 tabular-nums font-semibold text-slate-100">
                    {row.revenueByCurrency.singleCurrencyTotal
                      ? formatMoney(row.revenueByCurrency.singleCurrencyTotal)
                      : formatMoneyByCurrency(row.revenueByCurrency.byCurrency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Surface>
    </div>
  );
}
