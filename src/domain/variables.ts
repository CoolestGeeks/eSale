export interface VariableDefinition {
  key: string;
  token: string;
  label: string;
  group: 'company' | 'contact' | 'product' | 'prospect' | 'campaign';
  example: string;
  description: string;
}

export const VARIABLE_GROUP_LABELS: Record<VariableDefinition['group'], string> = {
  company: 'شرکت',
  contact: 'مخاطب',
  product: 'محصول',
  prospect: 'صلاحیت و تحقیق',
  campaign: 'کمپین',
};

export const VARIABLE_REGISTRY: VariableDefinition[] = [
  {
    key: 'company.name',
    token: '{{company.name}}',
    label: 'نام شرکت',
    group: 'company',
    example: 'فروشگاه اینترنتی دیجی‌گالری',
    description: 'نام رسمی یا تجاری شرکت شناسایی‌شده',
  },
  {
    key: 'company.website',
    token: '{{company.website}}',
    label: 'وب‌سایت شرکت',
    group: 'company',
    example: 'https://digigallery-demo.ir',
    description: 'نشانی دامنه اصلی وب‌سایت',
  },
  {
    key: 'company.industry',
    token: '{{company.industry}}',
    label: 'صنعت شرکت',
    group: 'company',
    example: 'تجارت الکترونیک',
    description: 'دسته‌بندی اصلی فعالیت کسب‌وکار',
  },
  {
    key: 'company.city',
    token: '{{company.city}}',
    label: 'شهر',
    group: 'company',
    example: 'تهران',
    description: 'شهر یا منطقه جغرافیایی فعالیت',
  },
  {
    key: 'contact.name',
    token: '{{contact.name}}',
    label: 'نام مخاطب',
    group: 'contact',
    example: 'آرش کاظمی',
    description: 'نام تصمیم‌گیرنده یا رابط اصلی شرکت',
  },
  {
    key: 'contact.role',
    token: '{{contact.role}}',
    label: 'سمت مخاطب',
    group: 'contact',
    example: 'مدیر عملیات و پشتیبانی',
    description: 'نقش سازمانی مخاطب مرتبط',
  },
  {
    key: 'product.name',
    token: '{{product.name}}',
    label: 'نام محصول',
    group: 'product',
    example: 'نرم‌افزار پشتیبانی مشتری رسانا',
    description: 'نام محصول یا خدمت اصلی کمپین',
  },
  {
    key: 'product.benefits',
    token: '{{product.benefits}}',
    label: 'مزایای کلیدی محصول',
    group: 'product',
    example: 'کاهش ۶۰٪ زمان پاسخگویی و تجمیع کانال‌ها',
    description: 'لیست تأییدشده مزایای اصلی از پایگاه دانش محصول',
  },
  {
    key: 'prospect.fit_score',
    token: '{{prospect.fit_score}}',
    label: 'امتیاز تناسب',
    group: 'prospect',
    example: '86',
    description: 'امتیاز صلاحیت‌سنجی از ۰ تا ۱۰۰',
  },
  {
    key: 'prospect.research_summary',
    token: '{{prospect.research_summary}}',
    label: 'خلاصه تحقیق',
    group: 'prospect',
    example: 'فروشگاه فعال با پشتیبانی چندکاناله در وب و شبکه‌های اجتماعی',
    description: 'جمع‌بندی شواهد تحقیقاتی تأییدشده و تخمینی',
  },
  {
    key: 'campaign.offer',
    token: '{{campaign.offer}}',
    label: 'پیشنهاد فروش کمپین',
    group: 'campaign',
    example: 'دموی اختصاصی و ارزیابی رایگان فرایند پشتیبانی',
    description: 'پیشنهاد اصلی تعریف‌شده در تنظیمات کمپین',
  },
  {
    key: 'campaign.cta',
    token: '{{campaign.cta}}',
    label: 'دعوت به اقدام (CTA)',
    group: 'campaign',
    example: 'تماس با شماره اختصاصی کمپین جهت هماهنگی',
    description: 'اقدام بعدی مورد انتظار از مخاطب',
  },
  {
    key: 'campaign.did',
    token: '{{campaign.did}}',
    label: 'شماره اختصاصی کمپین',
    group: 'campaign',
    example: '021-91094410',
    description: 'شماره تلفن ورودی اختصاصی جهت انتساب دقیق تماس',
  },
];

const VALID_KEYS = new Set(VARIABLE_REGISTRY.map((v) => v.key));

export function extractTemplateVariables(text: string): string[] {
  const matches = text.match(/\{\{([a-zA-Z0-9_.]+)\}\}/g) ?? [];
  return Array.from(new Set(matches.map((m) => m.slice(2, -2).trim())));
}

export function findInvalidVariables(text: string): string[] {
  return extractTemplateVariables(text).filter((key) => !VALID_KEYS.has(key));
}

export function isValidVariableKey(key: string): boolean {
  return VALID_KEYS.has(key);
}
