import React, { useState } from 'react';
import { Plus, Target } from 'lucide-react';
import { useSalesEngine } from '../../state/store';
import {
  Button,
  EmptyState,
  FormField,
  Modal,
  Surface,
  inputClass,
  selectClass,
} from '../ui/Primitives';

export function AudiencesView() {
  const { state, addAudience, navigate } = useSalesEngine();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [productId, setProductId] = useState(state.products[0]?.id ?? '');
  const [description, setDescription] = useState('');
  const [industries, setIndustries] = useState('گالری‌های هنری، بوتیک زیورآلات');
  const [locations, setLocations] = useState('تهران، اصفهان');
  const [positive, setPositive] = useState('وب‌سایت فعال\nعرضه محصولات دست‌ساز');
  const [negative, setNegative] = useState('فعالیت متوقف‌شده');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addAudience({
      id: `aud-${Date.now().toString(36)}`,
      name: name.trim(),
      productId,
      description: description.trim() || 'گروه مخاطبان هدف تعریف‌شده توسط کاربر',
      businessModel: 'B2B',
      industries: industries.split('،').map((s) => s.trim()).filter(Boolean),
      locations: locations.split('،').map((s) => s.trim()).filter(Boolean),
      companySize: '۵ تا ۱۰۰ نفر',
      decisionMakerRoles: ['مدیر خرید', 'مدیرعامل'],
      positiveCriteria: positive.split('\n').map((s) => s.trim()).filter(Boolean),
      negativeCriteria: negative.split('\n').map((s) => s.trim()).filter(Boolean),
      estimatedSize: 420,
      matchedCompanyIds: state.companies.slice(0, 2).map((c) => c.id),
      createdAt: new Date().toISOString(),
    });
    setName('');
    setDescription('');
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">مخاطبان هدف (Audiences)</h1>
          <p className="text-xs text-slate-400 mt-1">
            تعریف معیارهای مثبت و منفی بخش‌های بازار برای استفاده مجدد در کمپین‌ها
          </p>
        </div>
        <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setModalOpen(true)}>
          تعریف Audience جدید
        </Button>
      </div>

      {state.audiences.length === 0 ? (
        <EmptyState
          icon={<Target className="w-8 h-8" />}
          title="گروه مخاطبی تعریف نشده"
          description="یک بخش بازار هدف برای کمپین‌های خود ایجاد کنید."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {state.audiences.map((aud) => {
            const product = state.products.find((p) => p.id === aud.productId);
            return (
              <Surface
                key={aud.id}
                title={aud.name}
                subtitle={`${product?.name ?? '—'} · برآورد بازار: ${aud.estimatedSize.toLocaleString('fa-IR')} کسب‌وکار`}
                action={
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'prospects' })}
                    className="text-xs text-blue-400 hover:underline cursor-pointer"
                  >
                    مشاهده شرکت‌ها
                  </button>
                }
              >
                <div className="space-y-3 text-xs">
                  <p className="text-slate-300 leading-relaxed">{aud.description}</p>
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#1f2a38]">
                    <div>
                      <div className="text-slate-500 mb-1">صنایع هدف</div>
                      <div className="text-slate-200">{aud.industries.join(' · ')}</div>
                    </div>
                    <div>
                      <div className="text-slate-500 mb-1">شهرها</div>
                      <div className="text-slate-200">{aud.locations.join(' · ')}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#1f2a38]">
                    <div>
                      <div className="text-emerald-400 mb-1">معیارهای مثبت</div>
                      <ul className="space-y-1 text-slate-300 list-disc list-inside">
                        {aud.positiveCriteria.map((p, i) => <li key={i}>{p}</li>)}
                      </ul>
                    </div>
                    <div>
                      <div className="text-rose-400 mb-1">معیارهای منفی</div>
                      <ul className="space-y-1 text-slate-400 list-disc list-inside">
                        {aud.negativeCriteria.map((n, i) => <li key={i}>{n}</li>)}
                      </ul>
                    </div>
                  </div>
                </div>
              </Surface>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="تعریف گروه مخاطبان جدید">
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField label="نام Audience" required>
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: گالری‌های شمال تهران" />
          </FormField>
          <FormField label="محصول مرتبط">
            <select className={selectClass} value={productId} onChange={(e) => setProductId(e.target.value)}>
              {state.products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </FormField>
          <FormField label="توضیحات">
            <input className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="صنایع">
              <input className={inputClass} value={industries} onChange={(e) => setIndustries(e.target.value)} />
            </FormField>
            <FormField label="مناطق جغرافیایی">
              <input className={inputClass} value={locations} onChange={(e) => setLocations(e.target.value)} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="معیارهای مثبت (هر خط یک مورد)">
              <textarea rows={3} className={inputClass} value={positive} onChange={(e) => setPositive(e.target.value)} />
            </FormField>
            <FormField label="معیارهای منفی">
              <textarea rows={3} className={inputClass} value={negative} onChange={(e) => setNegative(e.target.value)} />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#1f2a38]">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>انصراف</Button>
            <Button type="submit" variant="primary">ذخیره</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
