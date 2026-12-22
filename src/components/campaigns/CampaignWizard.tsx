import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type {
  Campaign,
  TrackingNumber,
  WorkflowDefinition,
  WorkflowVersion,
} from '../../domain/models';
import {
  createDefaultNodeConfig,
  DEFAULT_WEIGHTS,
  normalizePhone,
} from '../../domain/logic';
import { createMoney, DEFAULT_CURRENCY, SUPPORTED_CURRENCIES } from '../../domain/money';
import { labelForCurrency } from '../../domain/formatters';
import { useSalesEngine } from '../../state/store';
import { Button, FormField, inputClass, selectClass } from '../ui/Primitives';

const STEPS = [
  { id: 1, title: 'اطلاعات پایه', desc: 'نام، هدف، نوع و بازه زمانی کمپین' },
  { id: 2, title: 'انتخاب محصول', desc: 'اتصال به یک محصول آماده کمپین' },
  { id: 3, title: 'بازار هدف', desc: 'محدوده جغرافیایی و مدل فروش' },
  { id: 4, title: 'پروفایل مشتری ایده‌آل (ICP)', desc: 'معیارهای مثبت و منفی مخاطب' },
  { id: 5, title: 'استراتژی کشف (Discovery)', desc: 'منابع اطلاعاتی و کلیدواژه‌ها' },
  { id: 6, title: 'قوانین صلاحیت‌سنجی', desc: 'وزن معیارها و حد نصاب امتیاز' },
  { id: 7, title: 'قیف بازاریابی اولیه', desc: 'الگوی شروع برای Workflow Canvas' },
  { id: 8, title: 'پیشنهاد فروش و CTA', desc: 'ارزش پیشنهادی و شماره اختصاصی تماس' },
  { id: 9, title: 'KPI و سقف بودجه', desc: 'اهداف تماس واجد شرایط و محدودیت ارسال' },
  { id: 10, title: 'بازبینی و تأیید', desc: 'بررسی نهایی و ایجاد کمپین' },
];

export function CampaignWizard({
  initialProductId,
  onClose,
  onCreated,
}: {
  initialProductId?: string;
  onClose: () => void;
  onCreated: (campaignId: string, openCanvas: boolean) => void;
}) {
  const { state, createCampaign } = useSalesEngine();
  const readyProducts = state.products.filter((p) => p.readiness === 'ready');

  const [step, setStep] = useState(1);
  const [error, setError] = useState('');

  // Form states
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('افزایش تماس‌های ورودی واجد شرایط و رزرو جلسه فروش');
  const [type, setType] = useState<Campaign['type']>('inbound_calls');
  const [description, setDescription] = useState('');
  const [productId, setProductId] = useState(
    (initialProductId && initialProductId !== 'new' && initialProductId) ||
      readyProducts[0]?.id ||
      state.products[0]?.id ||
      ''
  );
  const [market, setMarket] = useState('ایران — کسب‌وکارهای B2B');
  const [geography, setGeography] = useState('تهران، اصفهان، شیراز');
  const [businessType, setBusinessType] = useState<'B2B' | 'B2C' | 'Both'>('B2B');
  const [industries, setIndustries] = useState('تجارت الکترونیک، گالری‌های هنری');
  const [positiveCriteria, setPositiveCriteria] = useState('وب‌سایت فعال\nکانال پاسخگویی مشخص');
  const [negativeCriteria, setNegativeCriteria] = useState('فعالیت متوقف‌شده\nعدم تناسب با سطح قیمت');
  const [keywords, setKeywords] = useState('فروشگاه تخصصی\nگالری دست ساز');
  const [sources, setSources] = useState({
    search: true,
    maps: true,
    directories: true,
    social: false,
  });
  const [minScore, setMinScore] = useState(72);
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);
  const [funnelTemplate, setFunnelTemplate] = useState<'standard' | 'wholesale' | 'fast_inbound'>('standard');
  const [offerTitle, setOfferTitle] = useState('جلسه ارزیابی رایگان و دموی اختصاصی');
  const [offerCta, setOfferCta] = useState('تماس با شماره اختصاصی کمپین جهت هماهنگی');
  const [dedicatedDid, setDedicatedDid] = useState('021-91097720');
  const [targetQualifiedCalls, setTargetQualifiedCalls] = useState(15);
  const [maxBudget, setMaxBudget] = useState(20_000_000);
  const [budgetCurrency, setBudgetCurrency] = useState(DEFAULT_CURRENCY);
  const [maxContactsPerDay, setMaxContactsPerDay] = useState(25);

  const selectedProduct = state.products.find((p) => p.id === productId);
  const resolvedWorkspaceId =
    selectedProduct?.workspaceId ?? state.workspaces[0]?.id ?? 'ws-jeyhani';
  const resolvedBusinessUnitId =
    selectedProduct?.businessUnitId ?? state.businessUnits[0]?.id ?? 'bu-software';

  const validateStep = (): boolean => {
    setError('');
    if (step === 1 && !name.trim()) {
      setError('نام کمپین الزامی است.');
      return false;
    }
    if (step === 2 && !productId) {
      setError('لطفاً یک محصول انتخاب کنید.');
      return false;
    }
    if (step === 8 && (!offerTitle.trim() || !dedicatedDid.trim())) {
      setError('عنوان پیشنهاد و شماره اختصاصی تماس (DID) الزامی هستند.');
      return false;
    }
    return true;
  };

  const handleFinish = (status: Campaign['status'], openCanvas: boolean) => {
    const suffix = Date.now().toString(36);
    const campId = `camp-${suffix}`;
    const wfId = `wf-${suffix}`;
    const wfVersionId = `wfv-${suffix}-v1`;
    const tnId = `tn-${suffix}`;
    const now = new Date().toISOString();
    const isPublished = status === 'active';
    const currency = selectedProduct?.unitPrice.currency ?? budgetCurrency;

    const nodes = [
      {
        id: `${wfId}-start`,
        type: 'start' as const,
        label: 'شروع کمپین',
        subtitle: 'ورود مخاطب به قیف',
        position: { x: 40, y: 180 },
        config: createDefaultNodeConfig('start'),
      },
      {
        id: `${wfId}-disc`,
        type: 'discovery' as const,
        label: 'کشف مخاطب',
        subtitle: 'منابع انتخاب‌شده در Wizard',
        position: { x: 260, y: 180 },
        config: createDefaultNodeConfig('discovery'),
      },
      {
        id: `${wfId}-res`,
        type: 'research' as const,
        label: 'تحقیق و جمع‌آوری شواهد',
        subtitle: 'تفکیک داده تأییدشده و تخمینی',
        position: { x: 490, y: 180 },
        config: createDefaultNodeConfig('research'),
      },
      {
        id: `${wfId}-qual`,
        type: 'qualification' as const,
        label: 'صلاحیت‌سنجی',
        subtitle: `حداقل امتیاز ${minScore}`,
        position: { x: 720, y: 180 },
        config: {
          ...createDefaultNodeConfig('qualification'),
          conditions: {
            logic: {
              combinator: 'all' as const,
              rules: [
                {
                  id: `${wfId}-rule-score`,
                  field: 'prospect.fit_score',
                  operator: 'gte' as const,
                  value: minScore,
                },
              ],
            },
            threshold: minScore,
          },
        },
      },
      {
        id: `${wfId}-comm`,
        type: 'communication' as const,
        label: funnelTemplate === 'wholesale' ? 'ارسال کاتالوگ عمده' : 'ارسال پیشنهاد و CTA',
        subtitle: 'WhatsApp — نیازمند تأیید',
        position: { x: 960, y: 180 },
        config: createDefaultNodeConfig('communication'),
      },
      {
        id: `${wfId}-cond`,
        type: 'condition' as const,
        label: 'تماس ورودی / پاسخ مثبت؟',
        subtitle: `بررسی خط ${dedicatedDid}`,
        position: { x: 1200, y: 180 },
        config: createDefaultNodeConfig('condition'),
      },
      {
        id: `${wfId}-handoff`,
        type: 'sales_handoff' as const,
        label: 'انتقال به Sales Pipeline',
        subtitle: 'ایجاد فرصت فروش',
        position: { x: 1460, y: 90 },
        config: createDefaultNodeConfig('sales_handoff'),
      },
      {
        id: `${wfId}-end`,
        type: 'end' as const,
        label: 'پایان مسیر',
        subtitle: 'بایگانی یا پیگیری بعدی',
        position: { x: 1460, y: 290 },
        config: createDefaultNodeConfig('end'),
      },
    ];

    const edges = [
      { id: `${wfId}-e1`, source: `${wfId}-start`, target: `${wfId}-disc` },
      { id: `${wfId}-e2`, source: `${wfId}-disc`, target: `${wfId}-res` },
      { id: `${wfId}-e3`, source: `${wfId}-res`, target: `${wfId}-qual` },
      { id: `${wfId}-e4`, source: `${wfId}-qual`, target: `${wfId}-comm` },
      { id: `${wfId}-e5`, source: `${wfId}-comm`, target: `${wfId}-cond` },
      { id: `${wfId}-e6`, source: `${wfId}-cond`, target: `${wfId}-handoff`, sourceHandle: 'true', label: 'علاقه‌مند / تماس' },
      { id: `${wfId}-e7`, source: `${wfId}-cond`, target: `${wfId}-end`, sourceHandle: 'false', label: 'عدم پاسخ' },
    ];

    const definition: WorkflowDefinition = {
      id: wfId,
      campaignId: campId,
      name: `قیف بازاریابی ${name.trim()}`,
      status: isPublished ? 'active' : 'draft',
      draftVersionId: isPublished ? null : wfVersionId,
      publishedVersionId: isPublished ? wfVersionId : null,
      updatedAt: now,
    };

    const initialVersion: WorkflowVersion = {
      id: wfVersionId,
      workflowId: wfId,
      versionNumber: 1,
      nodes,
      edges,
      status: isPublished ? 'published' : 'draft',
      createdAt: now,
      publishedAt: isPublished ? now : null,
      changeSummary: isPublished ? 'نسخه اولیه منتشرشده از Wizard' : 'نسخه پیش‌نویس اولیه از Wizard',
    };

    const trackingNumber: TrackingNumber = {
      id: tnId,
      workspaceId: resolvedWorkspaceId,
      businessUnitId: resolvedBusinessUnitId,
      number: dedicatedDid.trim(),
      normalizedNumber: normalizePhone(dedicatedDid.trim()),
      label: `خط اختصاصی ${name.trim()}`,
      provider: 'demo_voip',
      campaignIds: [campId],
      status: 'active',
      createdAt: now,
    };

    const campaign: Campaign = {
      id: campId,
      workspaceId: resolvedWorkspaceId,
      businessUnitId: resolvedBusinessUnitId,
      name: name.trim(),
      productId,
      description: description.trim() || goal,
      goal,
      type,
      market,
      status,
      trackingNumberIds: [tnId],
      startDate: now.slice(0, 10),
      endDate: '2027-06-01',
      icp: {
        industries: industries.split('،').map((s) => s.trim()).filter(Boolean),
        businessType,
        companySize: '۱۰ تا ۱۰۰ نفر',
        geography: geography.split('،').map((s) => s.trim()).filter(Boolean),
        decisionMakerRoles: ['مدیر فروش', 'مدیرعامل'],
        probableNeeds: ['بهبود جذب مشتری'],
        positiveCriteria: positiveCriteria.split('\n').map((s) => s.trim()).filter(Boolean),
        negativeCriteria: negativeCriteria.split('\n').map((s) => s.trim()).filter(Boolean),
      },
      discovery: {
        sources: [
          { id: 'search', label: 'موتورهای جستجو', enabled: sources.search, costEstimate: createMoney(1_000_000, budgetCurrency) },
          { id: 'maps', label: 'Google Maps / Places', enabled: sources.maps, costEstimate: createMoney(900_000, budgetCurrency) },
          { id: 'directories', label: 'دایرکتوری‌های تجاری', enabled: sources.directories, costEstimate: createMoney(700_000, budgetCurrency) },
          { id: 'social', label: 'پروفایل‌های عمومی اجتماعی', enabled: sources.social, costEstimate: createMoney(800_000, budgetCurrency) },
        ],
        keywords: keywords.split('\n').map((s) => s.trim()).filter(Boolean),
        targetCount: 100,
        schedule: 'روزانه ساعت ۰۹:۰۰',
        costCap: createMoney(5_000_000, budgetCurrency),
      },
      qualificationWeights: weights,
      minQualifiedScore: minScore,
      offer: {
        title: offerTitle.trim(),
        description: offerTitle.trim(),
        valueProposition: selectedProduct?.benefits[0] ?? 'پیشنهاد متناسب با نیاز مشتری',
        customerBenefit: selectedProduct?.competitiveAdvantage ?? 'راه‌اندازی سریع',
        cta: offerCta.trim(),
        contactInfo: dedicatedDid.trim(),
        landingUrl: 'https://demo.sales-engine.example/offer',
      },
      kpi: {
        targetQualifiedProspects: 40,
        targetInboundCalls: Math.round(targetQualifiedCalls * 1.5),
        targetQualifiedInboundCalls: targetQualifiedCalls,
        targetMeetings: Math.round(targetQualifiedCalls * 0.7),
        targetSales: Math.max(2, Math.round(targetQualifiedCalls * 0.3)),
        targetRevenue: createMoney((selectedProduct?.unitPrice.amount ?? 25_000_000) * 3, currency),
        maxBudget: createMoney(maxBudget, budgetCurrency),
        maxContactsPerDay,
        maxAttempts: 3,
      },
      costs: {
        discovery: createMoney(0, budgetCurrency),
        ai: createMoney(0, budgetCurrency),
        communication: createMoney(0, budgetCurrency),
      },
      workflowId: wfId,
      createdAt: now,
      updatedAt: now,
    };

    createCampaign(campaign, { definition, initialVersion }, [trackingNumber]);
    onCreated(campId, openCanvas);
  };

  const currentMeta = STEPS[step - 1];

  return (
    <div className="bg-[#121821] border border-[#2b394b] rounded-lg overflow-hidden">
      <header className="px-5 py-4 border-b border-[#1f2a38] flex items-center justify-between gap-4 bg-[#0e131a]">
        <div>
          <h2 className="text-base font-semibold text-slate-100">ساخت کمپین جدید (Wizard ۱۰ مرحله‌ای)</h2>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            مرحله {step} از {STEPS.length}: {currentMeta.title} — {currentMeta.desc}
          </p>
        </div>
        <Button size="sm" variant="ghost" icon={<X className="w-4 h-4" />} onClick={onClose}>
          بستن
        </Button>
      </header>

      {/* Progress bar */}
      <div className="h-1 bg-[#0b0f14]">
        <div
          className="h-full bg-blue-500 transition-all duration-200"
          style={{ width: `${(step / STEPS.length) * 100}%` }}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[420px]">
        {/* Stepper sidebar */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-l border-[#1f2a38] p-3 bg-[#0e131a]/60 overflow-x-auto">
          <ol className="flex lg:flex-col gap-1 min-w-max lg:min-w-0">
            {STEPS.map((s) => {
              const active = s.id === step;
              const done = s.id < step;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setStep(s.id)}
                    className={`w-full text-right flex items-center gap-2.5 px-3 py-2 rounded-md text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#18202c] text-blue-400 font-medium'
                        : done
                          ? 'text-emerald-400 hover:bg-[#141b25]'
                          : 'text-slate-400 hover:bg-[#141b25]'
                    }`}
                  >
                    <span className="w-5 h-5 rounded border border-current/40 flex items-center justify-center text-[11px] tabular-nums shrink-0">
                      {done ? <Check className="w-3 h-3" /> : s.id}
                    </span>
                    <span className="truncate">{s.title}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>

        {/* Step body */}
        <div className="lg:col-span-9 p-6 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            {error && (
              <div className="text-xs text-rose-400 bg-rose-950/30 border border-rose-500/35 rounded p-2.5">
                {error}
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <FormField label="نام کمپین" required htmlFor="wiz-name">
                  <input id="wiz-name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: جذب فروشگاه‌های لباس آنلاین — پاییز" />
                </FormField>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField label="نوع کمپین" htmlFor="wiz-type">
                    <select id="wiz-type" className={selectClass} value={type} onChange={(e) => setType(e.target.value as Campaign['type'])}>
                      <option value="inbound_calls">جذب تماس ورودی واجد شرایط</option>
                      <option value="demo_booking">رزرو دموی نرم‌افزار</option>
                      <option value="wholesale_outreach">فروش عمده B2B</option>
                      <option value="awareness">معرفی محصول جدید</option>
                    </select>
                  </FormField>
                  <FormField label="هدف اصلی" htmlFor="wiz-goal">
                    <input id="wiz-goal" className={inputClass} value={goal} onChange={(e) => setGoal(e.target.value)} />
                  </FormField>
                </div>
                <FormField label="توضیحات کمپین" htmlFor="wiz-desc">
                  <textarea id="wiz-desc" rows={3} className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} />
                </FormField>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-3">
                <p className="text-xs text-slate-400">
                  تنها محصولاتی که وضعیت «آماده کمپین (Ready)» دارند برای اجرای کامل پیشنهاد می‌شوند.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {state.products.map((p) => {
                    const selected = p.id === productId;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setProductId(p.id)}
                        className={`text-right p-4 rounded-lg border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#18202c] border-blue-500'
                            : 'bg-[#0e131a] border-[#1f2a38] hover:border-[#2b394b]'
                        }`}
                      >
                        <div className="text-sm font-semibold text-slate-100">{p.name}</div>
                        <div className="text-xs text-slate-400 mt-1">{p.category} · {p.readiness === 'ready' ? 'آماده کمپین' : 'نیاز به بررسی'}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField label="عنوان بازار هدف">
                  <input className={inputClass} value={market} onChange={(e) => setMarket(e.target.value)} />
                </FormField>
                <FormField label="مدل کسب‌وکار">
                  <select className={selectClass} value={businessType} onChange={(e) => setBusinessType(e.target.value as 'B2B' | 'B2C' | 'Both')}>
                    <option value="B2B">B2B (شرکت‌ها و گالری‌ها)</option>
                    <option value="B2C">B2C (مشتریان فردی)</option>
                    <option value="Both">ترکیبی</option>
                  </select>
                </FormField>
                <FormField label="شهرها / مناطق جغرافیایی">
                  <input className={inputClass} value={geography} onChange={(e) => setGeography(e.target.value)} />
                </FormField>
                <FormField label="صنایع هدف">
                  <input className={inputClass} value={industries} onChange={(e) => setIndustries(e.target.value)} />
                </FormField>
              </div>
            )}

            {step === 4 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField label="معیارهای مثبت (هر خط یک مورد)">
                  <textarea rows={5} className={inputClass} value={positiveCriteria} onChange={(e) => setPositiveCriteria(e.target.value)} />
                </FormField>
                <FormField label="معیارهای منفی / حذف (هر خط یک مورد)">
                  <textarea rows={5} className={inputClass} value={negativeCriteria} onChange={(e) => setNegativeCriteria(e.target.value)} />
                </FormField>
              </div>
            )}

            {step === 5 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {[
                    { key: 'search', label: 'موتورهای جستجو' },
                    { key: 'maps', label: 'Google Maps / Places' },
                    { key: 'directories', label: 'دایرکتوری‌های تجاری' },
                    { key: 'social', label: 'پروفایل‌های عمومی اجتماعی' },
                  ].map((item) => (
                    <label key={item.key} className="flex items-center gap-2.5 p-3 rounded border border-[#1f2a38] bg-[#0e131a] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sources[item.key as keyof typeof sources]}
                        onChange={(e) =>
                          setSources((prev) => ({ ...prev, [item.key]: e.target.checked }))
                        }
                        className="accent-blue-500"
                      />
                      <span className="text-slate-200">{item.label}</span>
                    </label>
                  ))}
                </div>
                <FormField label="کلیدواژه‌های کشف مخاطب (هر خط یک کلیدواژه)">
                  <textarea rows={4} className={inputClass} value={keywords} onChange={(e) => setKeywords(e.target.value)} />
                </FormField>
              </div>
            )}

            {step === 6 && (
              <div className="space-y-4">
                <FormField label={`حداقل امتیاز برای ورود خودکار (Qualified): ${minScore} از ۱۰۰`}>
                  <input
                    type="range"
                    min={40}
                    max={95}
                    value={minScore}
                    onChange={(e) => setMinScore(Number(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                </FormField>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {(
                    [
                      ['industryFit', 'تناسب صنعت'],
                      ['productRelevance', 'ارتباط با محصول'],
                      ['businessActivity', 'فعالیت کسب‌وکار'],
                      ['buyingSignals', 'سیگنال‌های خرید'],
                      ['contactQuality', 'کیفیت اطلاعات تماس'],
                      ['decisionMakerAvailability', 'دسترسی به تصمیم‌گیرنده'],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key} className="p-3 bg-[#0e131a] border border-[#1f2a38] rounded">
                      <div className="flex justify-between mb-1">
                        <span className="text-slate-300">{label}</span>
                        <span className="tabular-nums text-blue-400">{weights[key]}%</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={40}
                        value={weights[key]}
                        onChange={(e) =>
                          setWeights((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                        }
                        className="w-full accent-blue-500"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {step === 7 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  { id: 'standard', title: 'قیف استاندارد B2B', desc: 'کشف ← تحقیق ← امتیازدهی ← تأیید انسانی ← ارسال پیشنهاد ← تماس' },
                  { id: 'wholesale', title: 'فروش عمده و گالری‌ها', desc: 'کشف ← تحقیق ویترین ← کاتالوگ ← پکیج آزمایشی ← فروش' },
                  { id: 'fast_inbound', title: 'مسیر سریع تماس ورودی', desc: 'شناسایی ← پیشنهاد کوتاه مستقیم به خط اختصاصی DID' },
                ].map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setFunnelTemplate(tpl.id as typeof funnelTemplate)}
                    className={`text-right p-4 rounded-lg border transition-colors cursor-pointer ${
                      funnelTemplate === tpl.id
                        ? 'bg-[#18202c] border-blue-500'
                        : 'bg-[#0e131a] border-[#1f2a38]'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-100">{tpl.title}</div>
                    <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{tpl.desc}</p>
                  </button>
                ))}
              </div>
            )}

            {step === 8 && (
              <div className="space-y-4">
                <FormField label="عنوان پیشنهاد فروش (Offer)" required>
                  <input className={inputClass} value={offerTitle} onChange={(e) => setOfferTitle(e.target.value)} />
                </FormField>
                <FormField label="دعوت به اقدام (CTA)">
                  <input className={inputClass} value={offerCta} onChange={(e) => setOfferCta(e.target.value)} />
                </FormField>
                <FormField label="شماره اختصاصی ورودی کمپین (DID)" required hint="تمام تماس‌های ورودی با این خط به این کمپین منتسب می‌شوند.">
                  <input className={`${inputClass} ltr text-right font-mono`} value={dedicatedDid} onChange={(e) => setDedicatedDid(e.target.value)} />
                </FormField>
              </div>
            )}

            {step === 9 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <FormField label="هدف تماس ورودی واجد شرایط">
                  <input type="number" className={`${inputClass} ltr text-right`} value={targetQualifiedCalls} onChange={(e) => setTargetQualifiedCalls(Number(e.target.value))} />
                </FormField>
                <FormField label="سقف بودجه کمپین">
                  <input type="number" className={`${inputClass} ltr text-right`} value={maxBudget} onChange={(e) => setMaxBudget(Number(e.target.value))} />
                </FormField>
                <FormField label="ارز بودجه (ISO 4217)">
                  <select className={selectClass} value={budgetCurrency} onChange={(e) => setBudgetCurrency(e.target.value)}>
                    {SUPPORTED_CURRENCIES.map((code) => (
                      <option key={code} value={code}>
                        {labelForCurrency(code)}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="حداکثر مخاطب در روز">
                  <input type="number" className={`${inputClass} ltr text-right`} value={maxContactsPerDay} onChange={(e) => setMaxContactsPerDay(Number(e.target.value))} />
                </FormField>
              </div>
            )}

            {step === 10 && (
              <div className="bg-[#0e131a] border border-[#1f2a38] rounded-lg p-5 space-y-3 text-xs">
                <h3 className="text-sm font-semibold text-slate-100">خلاصه کمپین آماده ثبت</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div><span className="text-slate-500">نام کمپین:</span> <span className="text-slate-100 font-medium">{name || 'بدون نام'}</span></div>
                  <div><span className="text-slate-500">محصول:</span> <span className="text-slate-100">{selectedProduct?.name}</span></div>
                  <div><span className="text-slate-500">شماره DID:</span> <span className="ltr font-mono text-slate-200">{dedicatedDid}</span></div>
                  <div><span className="text-slate-500">حداقل امتیاز صلاحیت:</span> <span className="tabular-nums text-emerald-400">{minScore}/100</span></div>
                  <div><span className="text-slate-500">پیشنهاد فروش:</span> <span className="text-slate-200">{offerTitle}</span></div>
                  <div><span className="text-slate-500">هدف تماس واجد شرایط:</span> <span className="tabular-nums text-slate-200">{targetQualifiedCalls}</span></div>
                </div>
                {selectedProduct?.readiness !== 'ready' && (
                  <p className="text-amber-300 pt-2">
                    توجه: محصول انتخاب‌شده هنوز وضعیت «آماده کمپین» ندارد؛ پیشنهاد می‌شود کمپین به‌صورت پیش‌نویس ذخیره شود.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Wizard footer controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#1f2a38]">
            <Button
              variant="ghost"
              disabled={step === 1}
              icon={<ChevronRight className="w-4 h-4" />}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              مرحله قبل
            </Button>

            <div className="flex flex-wrap items-center gap-2">
              {step === STEPS.length ? (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      if (!name.trim()) {
                        setStep(1);
                        setError('نام کمپین الزامی است.');
                        return;
                      }
                      handleFinish('draft', false);
                    }}
                  >
                    ذخیره پیش‌نویس
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => {
                      if (!name.trim()) {
                        setStep(1);
                        setError('نام کمپین الزامی است.');
                        return;
                      }
                      handleFinish('active', true);
                    }}
                  >
                    تأیید، فعال‌سازی و باز کردن Workflow Canvas
                  </Button>
                </>
              ) : (
                <Button
                  variant="primary"
                  icon={<ChevronLeft className="w-4 h-4" />}
                  onClick={() => {
                    if (validateStep()) setStep((s) => Math.min(STEPS.length, s + 1));
                  }}
                >
                  ادامه
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
