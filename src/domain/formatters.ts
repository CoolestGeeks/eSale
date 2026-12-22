import type { JsonSchemaObject, Money, WorkflowConditionGroup } from './models';
import { DEFAULT_CURRENCY } from './money';

const faNumber = new Intl.NumberFormat('fa-IR');

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'N/A';
  }
  return faNumber.format(Math.round(value));
}

export function formatDecimal(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'N/A';
  }
  return new Intl.NumberFormat('fa-IR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

const CURRENCY_LABELS: Record<string, string> = {
  IRR: 'ریال (IRR)',
  USD: 'USD',
  EUR: 'EUR',
  GBP: 'GBP',
  AED: 'AED',
  TRY: 'TRY',
};

export function labelForCurrency(code: string): string {
  const upper = (code || DEFAULT_CURRENCY).toUpperCase();
  return CURRENCY_LABELS[upper] ?? upper;
}

/**
 * Formats a Money object using its exact ISO 4217 currency.
 * Never performs currency conversion.
 */
export function formatMoney(money: Money | null | undefined): string {
  if (!money || typeof money.amount !== 'number' || Number.isNaN(money.amount)) {
    return 'N/A';
  }
  const code = (money.currency || DEFAULT_CURRENCY).toUpperCase();
  const label = labelForCurrency(code);

  if (code === 'IRR') {
    if (Math.abs(money.amount) >= 1_000_000_000) {
      return `${formatDecimal(money.amount / 1_000_000_000, 2)} میلیارد ${label}`;
    }
    if (Math.abs(money.amount) >= 1_000_000) {
      return `${formatDecimal(money.amount / 1_000_000, money.amount % 1_000_000 === 0 ? 0 : 1)} میلیون ${label}`;
    }
    return `${faNumber.format(Math.round(money.amount))} ${label}`;
  }

  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(money.amount)} ${code}`;
}

/**
 * Formats a per-currency totals map without summing across currencies.
 */
export function formatMoneyByCurrency(
  byCurrency: Record<string, number>,
  fallbackCurrency: string = DEFAULT_CURRENCY
): string {
  const entries = Object.entries(byCurrency);
  if (entries.length === 0) {
    return formatMoney({ amount: 0, currency: fallbackCurrency });
  }
  return entries.map(([currency, amount]) => formatMoney({ amount, currency })).join(' + ');
}

/**
 * Legacy numeric formatter kept for chart tooltips/axis ticks where currency is explicit.
 */
export function formatCurrency(amount: number | null | undefined, currency: string = DEFAULT_CURRENCY): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return 'N/A';
  }
  return formatMoney({ amount, currency });
}

export function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '00:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDateFa(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat('fa-IR', {
      month: 'short',
      day: 'numeric',
    }).format(d);
  } catch {
    return iso;
  }
}

export function formatDateTimeFa(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat('fa-IR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return iso;
  }
}

export function formatPercent(value: number | null): string {
  if (value === null || Number.isNaN(value)) {
    return 'N/A';
  }
  return `${formatDecimal(value, 1)}٪`;
}

export function formatConditionGroupSummary(logic: WorkflowConditionGroup): string {
  if (!logic || !Array.isArray(logic.rules) || logic.rules.length === 0) {
    return 'بدون شرط';
  }
  const joiner = logic.combinator === 'any' ? ' OR ' : ' AND ';
  return logic.rules
    .map((r) =>
      r.operator === 'exists'
        ? `${r.field} exists`
        : `${r.field} ${r.operator} ${Array.isArray(r.value) ? JSON.stringify(r.value) : String(r.value ?? '')}`
    )
    .join(joiner);
}

export function formatJsonSchema(schema: JsonSchemaObject): string {
  return JSON.stringify(schema, null, 2);
}

export function labelForProductType(type: string): string {
  const map: Record<string, string> = {
    physical: 'فیزیکی',
    digital: 'دیجیتال',
    software: 'نرم‌افزار',
    service: 'خدمت',
  };
  return map[type] ?? type;
}

export function labelForReadiness(readiness: string): string {
  const map: Record<string, string> = {
    draft: 'پیش‌نویس',
    needs_review: 'نیاز به بررسی',
    ready: 'آماده کمپین',
    archived: 'آرشیوشده',
  };
  return map[readiness] ?? readiness;
}

export function labelForCampaignStatus(status: string): string {
  const map: Record<string, string> = {
    draft: 'پیش‌نویس',
    pending_approval: 'در انتظار تأیید',
    active: 'فعال',
    paused: 'متوقف',
    completed: 'تکمیل‌شده',
  };
  return map[status] ?? status;
}

export function labelForFunnelStage(stage: string): string {
  const map: Record<string, string> = {
    discovered: 'شناسایی‌شده',
    researched: 'تحقیق‌شده',
    qualified: 'واجد شرایط',
    approved: 'تأییدشده',
    entered_campaign: 'ورود به کمپین',
    initial_outreach: 'تماس اولیه',
    follow_up: 'پیگیری',
    responded: 'پاسخ داده',
    interested: 'علاقه‌مند',
    sales_handoff: 'انتقال به فروش',
    disqualified: 'رد شده',
    opted_out: 'انصراف',
  };
  return map[stage] ?? stage;
}

export function labelForOpportunityStage(stage: string): string {
  const map: Record<string, string> = {
    new_opportunity: 'فرصت جدید',
    contacted: 'تماس گرفته‌شده',
    qualified: 'ارزیابی‌شده',
    demo_requested: 'درخواست دمو',
    quote_requested: 'درخواست قیمت',
    negotiation: 'مذاکره',
    won: 'برنده (فروش موفق)',
    lost: 'از دست رفته',
  };
  return map[stage] ?? stage;
}

export function labelForNodeType(type: string): string {
  const map: Record<string, string> = {
    start: 'شروع',
    discovery: 'کشف مخاطب (Discovery)',
    research: 'تحقیق (Research)',
    qualification: 'صلاحیت‌سنجی',
    human_review: 'تأیید انسانی',
    ai_agent: 'AI Agent',
    communication: 'ارتباط چندکاناله',
    wait: 'انتظار',
    condition: 'شرط / انشعاب',
    sales_handoff: 'انتقال به فروش',
    end: 'پایان',
  };
  return map[type] ?? type;
}

export function labelForCallOutcome(outcome?: string): string {
  if (!outcome) return 'ثبت‌نشده';
  const map: Record<string, string> = {
    unqualified: 'غیرمرتبط / فاقد صلاحیت',
    interested: 'علاقه‌مند',
    demo_requested: 'درخواست دمو',
    price_requested: 'درخواست قیمت / کاتالوگ',
    follow_up_required: 'نیاز به پیگیری',
    negotiation: 'در حال مذاکره',
    won: 'فروش موفق',
    lost: 'ناموفق',
  };
  return map[outcome] ?? outcome;
}

export function labelForCallDirection(direction?: string): string {
  return direction === 'outbound' ? 'خروجی' : 'ورودی';
}

export function labelForReplyIntent(intent?: string): string {
  if (!intent) return 'نامشخص';
  const map: Record<string, string> = {
    interested: 'علاقه‌مند',
    asking_details: 'پرسش درباره جزئیات',
    requesting_price: 'درخواست قیمت',
    requesting_demo: 'درخواست دمو',
    not_interested: 'عدم تمایل',
    wrong_contact: 'مخاطب اشتباه',
    referral: 'ارجاع به فرد دیگر',
    opt_out: 'انصراف از دریافت پیام',
    unclear: 'نامشخص',
  };
  return map[intent] ?? intent;
}

export function labelForApprovalType(type: string): string {
  const map: Record<string, string> = {
    campaign_approval: 'تأیید کمپین',
    audience_approval: 'تأیید مخاطبان هدف',
    message_approval: 'تأیید پیام ارسالی',
    agent_decision: 'تصمیم AI Agent',
    budget_approval: 'تأیید سقف بودجه',
    product_review: 'بازبینی اطلاعات محصول',
  };
  return map[type] ?? type;
}

export function labelForChannel(channel: string): string {
  const map: Record<string, string> = {
    sms: 'پیامک',
    whatsapp: 'WhatsApp',
    telegram: 'Telegram',
    email: 'Email',
    call: 'تماس تلفنی',
  };
  return map[channel] ?? channel;
}
