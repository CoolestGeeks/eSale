import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Edit3,
  ExternalLink,
  Megaphone,
  Package,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Product, ProductReadiness, ProductType } from '../../domain/models';
import {
  formatDateFa,
  formatMoney,
  labelForCampaignStatus,
  labelForCurrency,
  labelForProductType,
  labelForReadiness,
} from '../../domain/formatters';
import { getPrimaryCampaignDid } from '../../domain/logic';
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCIES } from '../../domain/money';
import { useSalesEngine } from '../../state/store';
import {
  Breadcrumb,
  Button,
  ConfirmDialog,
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

export function ProductsView() {
  const { state, nav, navigate, saveProduct, deleteProduct } = useSalesEngine();
  const [search, setSearch] = useState('');
  const [readinessFilter, setReadinessFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [detailTab, setDetailTab] = useState('overview');
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const selectedProduct = useMemo(
    () => state.products.find((p) => p.id === nav.selectedProductId) ?? null,
    [state.products, nav.selectedProductId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.products.filter((p) => {
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      const matchReady = readinessFilter === 'all' || p.readiness === readinessFilter;
      return matchQ && matchReady;
    });
  }, [state.products, search, readinessFilter]);

  const readinessTone = (r: ProductReadiness) =>
    r === 'ready' ? 'success' : r === 'needs_review' ? 'warning' : r === 'archived' ? 'neutral' : 'info';

  // Product detail view
  if (selectedProduct) {
    const relatedCampaigns = state.campaigns.filter((c) => c.productId === selectedProduct.id);
    const productActivities = state.activities.filter((a) => a.productId === selectedProduct.id);
    const bu = state.businessUnits.find((b) => b.id === selectedProduct.businessUnitId);

    return (
      <div className="space-y-5">
        <Breadcrumb
          items={[
            { label: 'محصولات', onClick: () => navigate({ page: 'products', selectedProductId: null }) },
            { label: selectedProduct.name },
          ]}
        />

        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-[#1f2a38]">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-xl font-semibold text-slate-100">{selectedProduct.name}</h1>
              <StatusBadge
                label={labelForReadiness(selectedProduct.readiness)}
                tone={readinessTone(selectedProduct.readiness)}
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400 mt-1.5 flex-wrap">
              <span>{bu?.name ?? selectedProduct.brand}</span>
              <span aria-hidden="true">·</span>
              <span>{labelForProductType(selectedProduct.type)}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedProduct.category}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{selectedProduct.priceRangeLabel}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              icon={<ArrowRight className="w-4 h-4" />}
              onClick={() => navigate({ page: 'products', selectedProductId: null })}
            >
              بازگشت
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<Edit3 className="w-3.5 h-3.5" />}
              onClick={() => setEditingProduct(selectedProduct)}
            >
              ویرایش
            </Button>
            <Button
              variant="danger"
              size="sm"
              icon={<Trash2 className="w-3.5 h-3.5" />}
              onClick={() => setDeleteTarget(selectedProduct)}
            >
              حذف
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<Megaphone className="w-3.5 h-3.5" />}
              disabled={selectedProduct.readiness !== 'ready'}
              onClick={() =>
                navigate({
                  page: 'campaigns',
                  openWizardForProductId: selectedProduct.id,
                })
              }
            >
              ساخت کمپین برای این محصول
            </Button>
          </div>
        </div>

        <Tabs
          activeId={detailTab}
          onChange={setDetailTab}
          tabs={[
            { id: 'overview', label: 'نمای کلی' },
            { id: 'features', label: 'ویژگی‌ها و مزایا' },
            { id: 'commercial', label: 'اطلاعات تجاری' },
            { id: 'markets', label: 'بازارهای هدف' },
            { id: 'kb', label: 'پایگاه دانش (KB)', count: selectedProduct.faqs.length },
            { id: 'assets', label: 'فایل‌ها و دمو', count: selectedProduct.assets.length },
            { id: 'campaigns', label: 'کمپین‌های مرتبط', count: relatedCampaigns.length },
            { id: 'activity', label: 'فعالیت‌ها', count: productActivities.length },
          ]}
        />

        {detailTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Surface className="lg:col-span-2" title="توضیحات و ارزش پیشنهادی">
              <p className="text-sm text-slate-300 leading-relaxed">{selectedProduct.description}</p>
              <div className="mt-5 pt-4 border-t border-[#1f2a38]">
                <h3 className="text-xs font-semibold text-slate-200 mb-2">مزیت رقابتی</h3>
                <p className="text-xs text-slate-400 leading-relaxed">{selectedProduct.competitiveAdvantage}</p>
              </div>
              {selectedProduct.differentiators.length > 0 && (
                <div className="mt-4">
                  <h3 className="text-xs font-semibold text-slate-200 mb-2">تفاوت با رقبا</h3>
                  <ul className="space-y-1.5 text-xs text-slate-300 list-disc list-inside">
                    {selectedProduct.differentiators.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}
            </Surface>

            <Surface title="خلاصه آمادگی کمپین">
              <div className="space-y-3 text-xs">
                <div className="flex justify-between gap-2 pb-2 border-b border-[#1f2a38]">
                  <span className="text-slate-500">قیمت واحد پایه</span>
                  <span className="text-slate-100 tabular-nums font-medium">{formatMoney(selectedProduct.unitPrice)}</span>
                </div>
                <div className="flex justify-between gap-2 pb-2 border-b border-[#1f2a38]">
                  <span className="text-slate-500">تعداد سؤالات پرتکرار</span>
                  <span className="text-slate-200 tabular-nums">{selectedProduct.faqs.length}</span>
                </div>
                <div className="flex justify-between gap-2 pb-2 border-b border-[#1f2a38]">
                  <span className="text-slate-500">ادعاهای غیرمجاز</span>
                  <span className="text-amber-400 tabular-nums">{selectedProduct.forbiddenClaims.length}</span>
                </div>
                <div className="flex justify-between gap-2 pb-2 border-b border-[#1f2a38]">
                  <span className="text-slate-500">کمپین‌های متصل</span>
                  <span className="text-slate-200 tabular-nums">{relatedCampaigns.length}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">آخرین به‌روزرسانی</span>
                  <span className="text-slate-300 tabular-nums">{formatDateFa(selectedProduct.updatedAt)}</span>
                </div>
              </div>
              {selectedProduct.readiness !== 'ready' && (
                <div className="mt-4 pt-3 border-t border-[#1f2a38]">
                  <p className="text-xs text-amber-300 leading-relaxed mb-3">
                    برای استفاده از این محصول در Campaign Wizard ابتدا وضعیت آن را به «آماده کمپین» تغییر دهید.
                  </p>
                  <Button
                    size="sm"
                    variant="success"
                    className="w-full"
                    onClick={() => saveProduct({ ...selectedProduct, readiness: 'ready' })}
                  >
                    تأیید و تغییر به Ready
                  </Button>
                </div>
              )}
            </Surface>
          </div>
        )}

        {detailTab === 'features' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Surface title="ویژگی‌ها و امکانات">
              <ul className="space-y-2 text-xs text-slate-300 list-disc list-inside leading-relaxed">
                {selectedProduct.features.map((f, i) => <li key={i}>{f}</li>)}
              </ul>
            </Surface>
            <Surface title="مزایای کلیدی مشتری">
              <ul className="space-y-2 text-xs text-slate-300 list-disc list-inside leading-relaxed">
                {selectedProduct.benefits.map((b, i) => <li key={i}>{b}</li>)}
              </ul>
            </Surface>
            <Surface title="کاربردهای اصلی">
              <ul className="space-y-2 text-xs text-slate-300 list-disc list-inside leading-relaxed">
                {selectedProduct.useCases.map((u, i) => <li key={i}>{u}</li>)}
              </ul>
            </Surface>
          </div>
        )}

        {detailTab === 'commercial' && (
          <Surface title="شرایط تجاری و قیمت‌گذاری">
            <dl className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
              <div>
                <dt className="text-slate-500 mb-1">محدوده قیمت</dt>
                <dd className="text-slate-100 font-medium tabular-nums">{selectedProduct.priceRangeLabel}</dd>
              </div>
              <div>
                <dt className="text-slate-500 mb-1">شرایط پرداخت</dt>
                <dd className="text-slate-200">{selectedProduct.paymentTerms}</dd>
              </div>
              <div>
                <dt className="text-slate-500 mb-1">حداقل سفارش</dt>
                <dd className="text-slate-200">{selectedProduct.minOrder}</dd>
              </div>
              <div>
                <dt className="text-slate-500 mb-1">تخفیف‌های مجاز برای تیم فروش / Agent</dt>
                <dd className="text-slate-200">{selectedProduct.allowedDiscounts}</dd>
              </div>
              {selectedProduct.wholesaleTerms && (
                <div className="md:col-span-2">
                  <dt className="text-slate-500 mb-1">شرایط عمده‌فروشی</dt>
                  <dd className="text-slate-200 leading-relaxed">{selectedProduct.wholesaleTerms}</dd>
                </div>
              )}
            </dl>
          </Surface>
        )}

        {detailTab === 'markets' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Surface title="مشتریان ایده‌آل و صنایع هدف">
              <div className="space-y-4 text-xs">
                <div>
                  <div className="text-slate-500 mb-1.5">صنایع هدف</div>
                  <p className="text-slate-200">{selectedProduct.targetIndustries.join(' · ')}</p>
                </div>
                <div>
                  <div className="text-slate-500 mb-1.5">کشورهای هدف</div>
                  <p className="text-slate-200">{selectedProduct.targetCountries.join(' · ')}</p>
                </div>
                <div>
                  <div className="text-slate-500 mb-1.5">مناسب برای</div>
                  <ul className="space-y-1.5 text-slate-300 list-disc list-inside">
                    {selectedProduct.idealBuyers.map((b, i) => <li key={i}>{b}</li>)}
                  </ul>
                </div>
              </div>
            </Surface>
            <Surface title="مشتریان نامناسب (Exclusion Criteria)">
              <ul className="space-y-2 text-xs text-rose-300 list-disc list-inside leading-relaxed">
                {selectedProduct.excludedBuyers.map((b, i) => <li key={i}>{b}</li>)}
              </ul>
            </Surface>
          </div>
        )}

        {detailTab === 'kb' && (
          <div className="space-y-4">
            <Surface title="سؤالات پرتکرار و پاسخ‌های تأییدشده">
              {selectedProduct.faqs.length === 0 ? (
                <p className="text-xs text-slate-500">هنوز سؤالی ثبت نشده است.</p>
              ) : (
                <div className="divide-y divide-[#1f2a38]">
                  {selectedProduct.faqs.map((faq) => (
                    <div key={faq.id} className="py-3 first:pt-0 last:pb-0 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-100">{faq.question}</span>
                        <StatusBadge
                          label={faq.verified ? 'تأییدشده' : 'نیاز به بازبینی'}
                          tone={faq.verified ? 'success' : 'warning'}
                        />
                      </div>
                      <p className="text-slate-400 mt-1.5 leading-relaxed">{faq.answer}</p>
                    </div>
                  ))}
                </div>
              )}
            </Surface>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Surface title="اعتراضات رایج و پاسخ پیشنهادی">
                {selectedProduct.objections.length === 0 ? (
                  <p className="text-xs text-slate-500">موردی ثبت نشده.</p>
                ) : (
                  <div className="space-y-3 text-xs">
                    {selectedProduct.objections.map((obj) => (
                      <div key={obj.id} className="pb-3 border-b border-[#1f2a38] last:border-0 last:pb-0">
                        <div className="text-amber-300 font-medium">اعتراض: {obj.objection}</div>
                        <div className="text-slate-300 mt-1 leading-relaxed">{obj.response}</div>
                      </div>
                    ))}
                  </div>
                )}
              </Surface>
              <Surface title="ادعاهای غیرمجاز و محدودیت‌ها">
                <div className="space-y-3 text-xs">
                  <div>
                    <div className="text-rose-400 font-medium mb-1">خطوط قرمز برای AI Agents</div>
                    <ul className="space-y-1 text-slate-300 list-disc list-inside">
                      {selectedProduct.forbiddenClaims.map((c, i) => <li key={i}>{c}</li>)}
                    </ul>
                  </div>
                  <div className="pt-2 border-t border-[#1f2a38]">
                    <div className="text-slate-400 font-medium mb-1">محدودیت‌های واقعی محصول</div>
                    <ul className="space-y-1 text-slate-400 list-disc list-inside">
                      {selectedProduct.limitations.map((l, i) => <li key={i}>{l}</li>)}
                    </ul>
                  </div>
                </div>
              </Surface>
            </div>
          </div>
        )}

        {detailTab === 'assets' && (
          <Surface title="کاتالوگ، لینک دمو و مستندات فروش">
            {selectedProduct.assets.length === 0 ? (
              <EmptyState title="فایلی ثبت نشده" description="می‌توانید از بخش ویرایش، کاتالوگ یا لینک دمو اضافه کنید." />
            ) : (
              <div className="divide-y divide-[#1f2a38]">
                {selectedProduct.assets.map((ast) => (
                  <div key={ast.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="text-slate-100 font-medium">{ast.title}</div>
                      <div className="text-slate-500 mt-0.5 ltr text-right">{ast.url}</div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {ast.sizeLabel && <span className="text-slate-500 tabular-nums">{ast.sizeLabel}</span>}
                      <span className="inline-flex items-center gap-1 text-blue-400">
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>لینک دمو</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Surface>
        )}

        {detailTab === 'campaigns' && (
          <Surface title="کمپین‌های ایجادشده برای این محصول" noPadding>
            {relatedCampaigns.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="کمپینی برای این محصول وجود ندارد"
                  description="اولین کمپین بازاریابی و جذب تماس ورودی را برای این محصول بسازید."
                  action={
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => navigate({ page: 'campaigns', openWizardForProductId: selectedProduct.id })}
                    >
                      ساخت کمپین جدید
                    </Button>
                  }
                />
              </div>
            ) : (
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-[#1f2a38] text-slate-400 bg-[#0e131a]">
                    <th className="py-2.5 px-4 font-medium">نام کمپین</th>
                    <th className="py-2.5 px-4 font-medium">بازار</th>
                    <th className="py-2.5 px-4 font-medium">وضعیت</th>
                    <th className="py-2.5 px-4 font-medium">شماره DID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f2a38]">
                  {relatedCampaigns.map((c) => (
                    <tr
                      key={c.id}
                      onClick={() => navigate({ page: 'campaigns', selectedCampaignId: c.id })}
                      className="hover:bg-[#151c27] cursor-pointer"
                    >
                      <td className="py-3 px-4 font-medium text-slate-100">{c.name}</td>
                      <td className="py-3 px-4 text-slate-400">{c.market}</td>
                      <td className="py-3 px-4">
                        <StatusBadge label={labelForCampaignStatus(c.status)} tone={c.status === 'active' ? 'success' : 'neutral'} />
                      </td>
                      <td className="py-3 px-4 ltr font-mono text-right text-slate-300">
                        {getPrimaryCampaignDid(state, c.id)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Surface>
        )}

        {detailTab === 'activity' && (
          <Surface title="تاریخچه فعالیت‌های مرتبط">
            {productActivities.length === 0 ? (
              <p className="text-xs text-slate-500">فعالیتی ثبت نشده است.</p>
            ) : (
              <ul className="divide-y divide-[#1f2a38]">
                {productActivities.map((act) => (
                  <li key={act.id} className="py-2.5 text-xs">
                    <div className="text-slate-200 font-medium">{act.title}</div>
                    <div className="text-slate-500 mt-0.5">{act.description}</div>
                  </li>
                ))}
              </ul>
            )}
          </Surface>
        )}

        <ProductFormModal
          open={Boolean(editingProduct)}
          initial={editingProduct}
          onClose={() => setEditingProduct(null)}
          onSave={(prod) => {
            saveProduct(prod);
            setEditingProduct(null);
          }}
        />
        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="حذف محصول"
          message={`آیا مطمئن هستید که محصول «${deleteTarget?.name ?? ''}» حذف شود؟`}
          confirmLabel="حذف"
          danger
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            if (deleteTarget) {
              deleteProduct(deleteTarget.id);
              navigate({ page: 'products', selectedProductId: null });
            }
            setDeleteTarget(null);
          }}
        />
      </div>
    );
  }

  // Products List View
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">محصولات و خدمات</h1>
          <p className="text-xs text-slate-400 mt-1">
            مرجع اصلی اطلاعات تأییدشده محصولات برای AI Agents و طراحی کمپین‌های مستقل
          </p>
        </div>
        <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setCreateOpen(true)}>
          ثبت محصول جدید
        </Button>
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="جستجو در نام، برند یا دسته..."
            className="w-full sm:w-72"
          />
          <SegmentedControl
            options={[
              { id: 'all', label: 'همه' },
              { id: 'ready', label: 'آماده کمپین' },
              { id: 'needs_review', label: 'نیاز به بررسی' },
              { id: 'draft', label: 'پیش‌نویس' },
            ]}
            value={readinessFilter}
            onChange={setReadinessFilter}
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
          icon={<Package className="w-8 h-8" />}
          title="محصولی یافت نشد"
          description="فیلترها را تغییر دهید یا یک محصول جدید ثبت کنید."
          action={<Button variant="primary" onClick={() => setCreateOpen(true)}>ثبت محصول جدید</Button>}
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((product) => {
            const campCount = state.campaigns.filter((c) => c.productId === product.id).length;
            return (
              <div
                key={product.id}
                className="bg-[#121821] border border-[#1f2a38] hover:border-[#2b394b] rounded-lg p-5 flex flex-col justify-between gap-4 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-sm font-semibold text-slate-100 leading-snug">{product.name}</h2>
                    <StatusBadge
                      label={labelForReadiness(product.readiness)}
                      tone={readinessTone(product.readiness)}
                    />
                  </div>
                  <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5 flex-wrap">
                    <span>{labelForProductType(product.type)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{product.category}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-3 line-clamp-2 leading-relaxed">
                    {product.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#1f2a38] flex items-center justify-between gap-2 text-xs">
                  <div className="text-slate-400 tabular-nums">
                    {formatMoney(product.unitPrice)} · {campCount} کمپین
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'products', selectedProductId: product.id })}
                    className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                  >
                    مشاهده جزئیات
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
                  <th className="py-2.5 px-4 font-medium">نام محصول</th>
                  <th className="py-2.5 px-4 font-medium">نوع</th>
                  <th className="py-2.5 px-4 font-medium">وضعیت آمادگی</th>
                  <th className="py-2.5 px-4 font-medium">قیمت واحد پایه</th>
                  <th className="py-2.5 px-4 font-medium">کمپین‌ها</th>
                  <th className="py-2.5 px-4 font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f2a38]">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-[#151c27]">
                    <td className="py-3 px-4 font-medium text-slate-100">{p.name}</td>
                    <td className="py-3 px-4 text-slate-400">{labelForProductType(p.type)}</td>
                    <td className="py-3 px-4">
                      <StatusBadge label={labelForReadiness(p.readiness)} tone={readinessTone(p.readiness)} />
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-200">{formatMoney(p.unitPrice)}</td>
                    <td className="py-3 px-4 tabular-nums text-slate-300">
                      {state.campaigns.filter((c) => c.productId === p.id).length}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => navigate({ page: 'products', selectedProductId: p.id })}
                        className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                      >
                        جزئیات
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Surface>
      )}

      <ProductFormModal
        open={createOpen}
        initial={null}
        onClose={() => setCreateOpen(false)}
        onSave={(prod) => {
          saveProduct(prod);
          setCreateOpen(false);
        }}
      />
    </div>
  );
}

function ProductFormModal({
  open,
  initial,
  onClose,
  onSave,
}: {
  open: boolean;
  initial: Product | null;
  onClose: () => void;
  onSave: (p: Product) => void;
}) {
  const { state } = useSalesEngine();
  const defaultWorkspaceId = state.workspaces[0]?.id ?? 'ws-jeyhani';
  const defaultBuId = state.businessUnits[0]?.id ?? 'bu-software';

  const [name, setName] = useState(initial?.name ?? '');
  const [brand, setBrand] = useState(initial?.brand ?? '');
  const [businessUnitId, setBusinessUnitId] = useState(initial?.businessUnitId ?? defaultBuId);
  const [category, setCategory] = useState(initial?.category ?? '');
  const [type, setType] = useState<ProductType>(initial?.type ?? 'software');
  const [readiness, setReadiness] = useState<ProductReadiness>(initial?.readiness ?? 'draft');
  const [unitPriceAmount, setUnitPriceAmount] = useState(String(initial?.unitPrice.amount ?? 15000000));
  const [currency, setCurrency] = useState(initial?.unitPrice.currency ?? DEFAULT_CURRENCY);
  const [description, setDescription] = useState(initial?.description ?? '');
  const [featuresText, setFeaturesText] = useState(initial?.features.join('\n') ?? '');
  const [benefitsText, setBenefitsText] = useState(initial?.benefits.join('\n') ?? '');
  const [paymentTerms, setPaymentTerms] = useState(initial?.paymentTerms ?? 'پرداخت نقدی یا سالانه');
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (open) {
      setName(initial?.name ?? '');
      setBrand(initial?.brand ?? '');
      setBusinessUnitId(initial?.businessUnitId ?? defaultBuId);
      setCategory(initial?.category ?? '');
      setType(initial?.type ?? 'software');
      setReadiness(initial?.readiness ?? 'draft');
      setUnitPriceAmount(String(initial?.unitPrice.amount ?? 15000000));
      setCurrency(initial?.unitPrice.currency ?? DEFAULT_CURRENCY);
      setDescription(initial?.description ?? '');
      setFeaturesText(initial?.features.join('\n') ?? '');
      setBenefitsText(initial?.benefits.join('\n') ?? '');
      setPaymentTerms(initial?.paymentTerms ?? 'پرداخت نقدی یا سالانه');
      setError('');
    }
  }, [open, initial, defaultBuId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('نام محصول الزامی است.');
      return;
    }
    if (!description.trim()) {
      setError('توضیحات محصول الزامی است.');
      return;
    }
    const priceNum = Number(unitPriceAmount) || 0;
    const selectedBu = state.businessUnits.find((b) => b.id === businessUnitId);
    const now = new Date().toISOString();
    const money = { amount: priceNum, currency };
    const product: Product = {
      id: initial?.id ?? `prod-${Date.now().toString(36)}`,
      workspaceId: initial?.workspaceId ?? selectedBu?.workspaceId ?? defaultWorkspaceId,
      businessUnitId,
      name: name.trim(),
      brand: brand.trim() || selectedBu?.name || 'برند دمو',
      category: category.trim() || 'عمومی',
      type,
      readiness,
      description: description.trim(),
      features: featuresText.split('\n').map((s) => s.trim()).filter(Boolean),
      benefits: benefitsText.split('\n').map((s) => s.trim()).filter(Boolean),
      useCases: initial?.useCases ?? [],
      priceRangeLabel: initial?.priceRangeLabel ?? formatMoney(money),
      unitPrice: money,
      paymentTerms: paymentTerms.trim(),
      minOrder: initial?.minOrder ?? '۱ واحد',
      allowedDiscounts: initial?.allowedDiscounts ?? 'تا ۱۰٪ با تأیید مدیر فروش',
      targetIndustries: initial?.targetIndustries ?? ['عمومی'],
      targetCountries: initial?.targetCountries ?? ['ایران'],
      idealBuyers: initial?.idealBuyers ?? [],
      excludedBuyers: initial?.excludedBuyers ?? [],
      competitiveAdvantage: initial?.competitiveAdvantage ?? 'پشتیبانی تخصصی و پاسخگویی سریع',
      differentiators: initial?.differentiators ?? [],
      forbiddenClaims: initial?.forbiddenClaims ?? [],
      limitations: initial?.limitations ?? [],
      faqs: initial?.faqs ?? [],
      objections: initial?.objections ?? [],
      assets: initial?.assets ?? [],
      createdAt: initial?.createdAt ?? now,
      updatedAt: now,
    };
    onSave(product);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? 'ویرایش محصول' : 'ثبت محصول جدید'}
      subtitle="اطلاعات تأییدشده محصول مبنای پیام‌رسانی و ارزیابی AI Agents خواهد بود."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-xs text-rose-400 bg-rose-950/30 border border-rose-500/35 rounded p-2.5">{error}</div>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField label="نام محصول" required htmlFor="prod-name">
            <input id="prod-name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: نرم‌افزار CRM ابری" />
          </FormField>
          <FormField label="برند" htmlFor="prod-brand">
            <input id="prod-brand" className={inputClass} value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="نام برند" />
          </FormField>
          <FormField label="نوع محصول" htmlFor="prod-type">
            <select id="prod-type" className={selectClass} value={type} onChange={(e) => setType(e.target.value as ProductType)}>
              <option value="software">نرم‌افزار</option>
              <option value="physical">فیزیکی</option>
              <option value="digital">دیجیتال</option>
              <option value="service">خدمت</option>
            </select>
          </FormField>
          <FormField label="وضعیت آمادگی" htmlFor="prod-ready">
            <select id="prod-ready" className={selectClass} value={readiness} onChange={(e) => setReadiness(e.target.value as ProductReadiness)}>
              <option value="draft">پیش‌نویس</option>
              <option value="needs_review">نیاز به بررسی</option>
              <option value="ready">آماده کمپین</option>
              <option value="archived">آرشیوشده</option>
            </select>
          </FormField>
          <FormField label="واحد کسب‌وکار (Business Unit)" htmlFor="prod-bu">
            <select id="prod-bu" className={selectClass} value={businessUnitId} onChange={(e) => setBusinessUnitId(e.target.value)}>
              {state.businessUnits.map((bu) => (
                <option key={bu.id} value={bu.id}>
                  {bu.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="دسته‌بندی" htmlFor="prod-cat">
            <input id="prod-cat" className={inputClass} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="مثال: صنایع‌دستی / SaaS" />
          </FormField>
          <FormField label="قیمت پایه" htmlFor="prod-price">
            <input id="prod-price" type="number" className={`${inputClass} ltr text-right`} value={unitPriceAmount} onChange={(e) => setUnitPriceAmount(e.target.value)} />
          </FormField>
          <FormField label="ارز (ISO 4217)" htmlFor="prod-currency">
            <select id="prod-currency" className={selectClass} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {SUPPORTED_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {labelForCurrency(code)}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        <FormField label="توضیحات محصول" required htmlFor="prod-desc">
          <textarea id="prod-desc" rows={3} className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="شرح کوتاه کاربرد و مخاطبان محصول..." />
        </FormField>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField label="ویژگی‌ها (هر خط یک مورد)" htmlFor="prod-feat">
            <textarea id="prod-feat" rows={3} className={inputClass} value={featuresText} onChange={(e) => setFeaturesText(e.target.value)} />
          </FormField>
          <FormField label="مزایای کلیدی (هر خط یک مورد)" htmlFor="prod-ben">
            <textarea id="prod-ben" rows={3} className={inputClass} value={benefitsText} onChange={(e) => setBenefitsText(e.target.value)} />
          </FormField>
        </div>

        <FormField label="شرایط پرداخت" htmlFor="prod-pay">
          <input id="prod-pay" className={inputClass} value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} />
        </FormField>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#1f2a38]">
          <Button variant="ghost" onClick={onClose}>انصراف</Button>
          <Button type="submit" variant="primary">{initial ? 'ذخیره تغییرات' : 'ثبت محصول'}</Button>
        </div>
      </form>
    </Modal>
  );
}
