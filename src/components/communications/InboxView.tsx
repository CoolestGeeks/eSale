import { useState } from 'react';
import { MessageSquare, Send, ShieldBan } from 'lucide-react';
import type { ReplyIntent } from '../../domain/models';
import {
  formatDateTimeFa,
  labelForChannel,
  labelForReplyIntent,
} from '../../domain/formatters';
import { useSalesEngine } from '../../state/store';
import {
  Button,
  EmptyState,
  StatusBadge,
  inputClass,
} from '../ui/Primitives';

export function InboxView() {
  const { state, appMode, sendMessage, simulateInboundReply, navigate } = useSalesEngine();
  const [selectedId, setSelectedId] = useState(state.conversations[0]?.id ?? '');
  const [draft, setDraft] = useState('');

  const selected = state.conversations.find((c) => c.id === selectedId) ?? state.conversations[0];
  const company = selected?.companyId
    ? state.companies.find((co) => co.id === selected.companyId)
    : undefined;
  const contact = state.contacts.find((ct) => ct.id === selected?.contactId);
  const campaign = state.campaigns.find((c) => c.id === selected?.campaignId);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">صندوق پیام یکپارچه</h1>
        <p className="text-xs text-slate-400 mt-1">
          مدیریت مکالمات چندکاناله (WhatsApp, Telegram, Email, SMS) با کنترل خودکار Opt-out و دسته‌بندی پاسخ‌ها
        </p>
      </div>

      {state.conversations.length === 0 ? (
        <EmptyState icon={<MessageSquare className="w-8 h-8" />} title="مکالمه‌ای وجود ندارد" description="با شروع کمپین‌ها، گفتگوها در این بخش نمایش داده می‌شوند." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 bg-[#121821] border border-[#1f2a38] rounded-lg overflow-hidden min-h-[540px]">
          {/* Conversations list */}
          <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-l border-[#1f2a38] divide-y divide-[#1f2a38] overflow-y-auto max-h-[600px]">
            {state.conversations.map((cv) => {
              const co = cv.companyId ? state.companies.find((c) => c.id === cv.companyId) : undefined;
              const ct = state.contacts.find((c) => c.id === cv.contactId);
              const last = cv.messages[cv.messages.length - 1];
              const active = cv.id === selected?.id;
              return (
                <button
                  key={cv.id}
                  type="button"
                  onClick={() => setSelectedId(cv.id)}
                  className={`w-full text-right p-4 transition-colors cursor-pointer ${
                    active ? 'bg-[#18202c]' : 'hover:bg-[#151c27]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100 truncate">
                      {co?.name ?? ct?.name ?? 'مخاطب'}
                    </span>
                    <span className="text-[11px] text-slate-500">{labelForChannel(cv.channel)}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{ct?.name}</div>
                  {last && (
                    <p className="text-[11px] text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">
                      {last.text}
                    </p>
                  )}
                  <div className="mt-2 flex items-center justify-between text-[11px]">
                    {cv.lastIntent ? (
                      <StatusBadge
                        label={labelForReplyIntent(cv.lastIntent)}
                        tone={
                          cv.lastIntent === 'opt_out'
                            ? 'error'
                            : cv.lastIntent === 'requesting_demo' || cv.lastIntent === 'interested'
                              ? 'success'
                              : 'warning'
                        }
                      />
                    ) : (
                      <span className="text-slate-500">در انتظار پاسخ</span>
                    )}
                    {cv.unreadCount > 0 && (
                      <span className="text-blue-400 font-semibold tabular-nums">{cv.unreadCount} جدید</span>
                    )}
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Active conversation thread */}
          <div className="lg:col-span-8 flex flex-col max-h-[600px]">
            {selected && (
              <>
                <header className="px-5 py-3.5 border-b border-[#1f2a38] bg-[#0e131a] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <button
                      type="button"
                      onClick={() => company && navigate({ page: 'prospects', selectedCompanyId: company.id })}
                      className="text-sm font-semibold text-slate-100 hover:text-blue-400 cursor-pointer"
                    >
                      {company?.name ?? contact?.name ?? 'مخاطب'}
                    </button>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {company ? `${contact?.name ?? ''} · ` : 'B2C فردی · '}
                      {campaign?.name}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { intent: 'requesting_demo', label: 'تست پاسخ: درخواست دمو', text: 'سلام، لطفاً برای هفته آینده یک جلسه دموی اختصاصی تنظیم کنید.' },
                        { intent: 'requesting_price', label: 'استعلام قیمت', text: 'ممنون، لطفاً لیست قیمت و شرایط پرداخت را بفرستید.' },
                        { intent: 'opt_out', label: 'انصراف (Opt-out)', text: 'لطفاً دیگر پیام ارسال نکنید، انصراف می‌دهم.' },
                      ] as { intent: ReplyIntent; label: string; text: string }[]
                    ).map((sim) => (
                      <Button
                        key={sim.intent}
                        size="sm"
                        disabled={appMode !== 'demo'}
                        variant={sim.intent === 'opt_out' ? 'danger' : 'ghost'}
                        onClick={() => simulateInboundReply(selected.id, sim.intent, sim.text)}
                      >
                        {sim.label}
                      </Button>
                    ))}
                  </div>
                </header>

                <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-[#0b0f14]">
                  {selected.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`max-w-[82%] rounded-lg p-3.5 text-xs leading-relaxed border ${
                        msg.direction === 'outbound'
                          ? 'mr-auto bg-[#152236] border-blue-500/30 text-slate-100'
                          : 'ml-auto bg-[#121821] border-[#243142] text-slate-200'
                      }`}
                    >
                      <p>{msg.text}</p>
                      <div className="flex items-center justify-between gap-4 mt-2 text-[10px] text-slate-400">
                        <span className="tabular-nums">{formatDateTimeFa(msg.sentAt)}</span>
                        {msg.replyIntent && (
                          <span className="text-amber-300">تشخیص قصد: {labelForReplyIntent(msg.replyIntent)}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <footer className="p-4 border-t border-[#1f2a38] bg-[#121821]">
                  {contact?.doNotContact ? (
                    <div className="flex items-center gap-2 text-xs text-rose-400">
                      <ShieldBan className="w-4 h-4" />
                      <span>قانون منع تماس (Do Not Contact) برای این مخاطب فعال است؛ ارسال پیام مسدود شده است.</span>
                    </div>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        sendMessage(selected.id, draft, selected.channel);
                        setDraft('');
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        className={inputClass}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder={`نوشتن پیام در ${labelForChannel(selected.channel)} (شبیه‌سازی)...`}
                      />
                      <Button type="submit" variant="primary" icon={<Send className="w-3.5 h-3.5" />}>
                        ارسال
                      </Button>
                    </form>
                  )}
                </footer>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
