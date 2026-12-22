import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Info,
  MinusCircle,
  Search,
  X,
  XCircle,
} from 'lucide-react';

/* -------------------------------------------------------------------------- */
/* Button & IconButton                                                         */
/* -------------------------------------------------------------------------- */

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer';
  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-blue-600 text-white hover:bg-blue-500 border border-blue-500/40',
    secondary: 'bg-[#18202c] text-slate-100 hover:bg-[#1f2937] border border-[#2b394b]',
    ghost: 'bg-transparent text-slate-300 hover:bg-[#18202c] hover:text-white border border-transparent',
    danger: 'bg-rose-600/15 text-rose-300 hover:bg-rose-600/25 border border-rose-500/35',
    success: 'bg-emerald-600/15 text-emerald-300 hover:bg-emerald-600/25 border border-emerald-500/35',
  };
  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'text-xs px-3 py-1.5 min-h-[32px]',
    md: 'text-sm px-4 py-2 min-h-[38px]',
    lg: 'text-sm px-5 py-2.5 min-h-[42px]',
  };

  return (
    <button
      type={type}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </button>
  );
}

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  tone?: 'default' | 'danger';
}

export function IconButton({
  label,
  active = false,
  tone = 'default',
  className = '',
  children,
  type = 'button',
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center rounded-md p-2 min-w-[36px] min-h-[36px] transition-colors duration-150 cursor-pointer disabled:opacity-40 ${
        tone === 'danger'
          ? 'text-slate-400 hover:text-rose-300 hover:bg-rose-500/10'
          : active
            ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
            : 'text-slate-400 hover:text-slate-100 hover:bg-[#18202c]'
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* SearchInput                                                                 */
/* -------------------------------------------------------------------------- */

export function SearchInput({
  value,
  onChange,
  placeholder = 'جستجو...',
  className = '',
  ariaLabel,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="w-4 h-4 text-slate-500 absolute right-3 pointer-events-none" aria-hidden="true" />
      <input
        type="search"
        value={value}
        aria-label={ariaLabel || placeholder}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-[#0e131a] border border-[#1f2a38] rounded-md pr-9 pl-8 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500/70 focus:outline-none transition-colors"
      />
      {value && (
        <button
          type="button"
          aria-label="پاک کردن جستجو"
          onClick={() => onChange('')}
          className="absolute left-2.5 text-slate-500 hover:text-slate-200 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* StatusLabel (Clean unboxed semantic typography — Zero-Pill Discipline)      */
/* -------------------------------------------------------------------------- */

export type SemanticTone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

export function StatusBadge({
  label,
  tone = 'neutral',
  className = '',
}: {
  label: string;
  tone?: SemanticTone;
  className?: string;
}) {
  const styles: Record<SemanticTone, { text: string; Icon: React.ComponentType<{ className?: string }> }> = {
    success: { text: 'text-emerald-400', Icon: CheckCircle2 },
    warning: { text: 'text-amber-400', Icon: Clock },
    error: { text: 'text-rose-400', Icon: XCircle },
    info: { text: 'text-sky-400', Icon: Info },
    neutral: { text: 'text-slate-400', Icon: MinusCircle },
  };
  const { text, Icon } = styles[tone];

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${text} ${className}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* MetricCard (Flat, single-elevation, tabular numerals)                       */
/* -------------------------------------------------------------------------- */

export function MetricCard({
  label,
  value,
  hint,
  tone = 'neutral',
  onClick,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: SemanticTone;
  onClick?: () => void;
}) {
  const valueTone: Record<SemanticTone, string> = {
    success: 'text-emerald-400',
    warning: 'text-amber-400',
    error: 'text-rose-400',
    info: 'text-sky-400',
    neutral: 'text-slate-100',
  };

  const Comp = onClick ? 'button' : 'div';

  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`text-right bg-[#121821] border border-[#1f2a38] rounded-lg p-4 flex flex-col gap-1.5 ${
        onClick ? 'hover:border-[#2b394b] hover:bg-[#151c27] transition-colors cursor-pointer' : ''
      }`}
    >
      <span className="text-xs text-slate-400 truncate">{label}</span>
      <span
        title={value}
        className={`text-base sm:text-[17px] xl:text-[18px] leading-snug font-semibold tabular-nums tracking-tight whitespace-nowrap ${valueTone[tone]}`}
      >
        {value}
      </span>
      {hint && <span className="text-xs text-slate-500 truncate tabular-nums">{hint}</span>}
    </Comp>
  );
}

/* -------------------------------------------------------------------------- */
/* SectionCard (Single-elevation surface with hairline divider header)         */
/* -------------------------------------------------------------------------- */

export function Surface({
  title,
  subtitle,
  action,
  children,
  className = '',
  noPadding = false,
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  noPadding?: boolean;
}) {
  return (
    <section className={`bg-[#121821] border border-[#1f2a38] rounded-lg ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-[#1f2a38]">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold text-slate-100 truncate">{title}</h2>}
            {subtitle && <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>}
          </div>
          {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
        </header>
      )}
      <div className={noPadding ? '' : 'p-5'}>{children}</div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* EmptyState, LoadingState, ErrorState                                        */
/* -------------------------------------------------------------------------- */

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-[#243142] rounded-lg bg-[#0e131a]">
      {icon && <div className="text-slate-500 mb-3">{icon}</div>}
      <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
      <p className="text-xs text-slate-500 mt-1.5 max-w-md leading-relaxed">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingState({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="در حال بارگذاری">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-10 rounded-md bg-[#18202c] animate-pulse border border-[#1f2a38]"
        />
      ))}
    </div>
  );
}

export function ErrorState({
  title = 'خطا در نمایش اطلاعات',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-lg bg-rose-950/30 border border-rose-500/35"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-semibold text-rose-200">{title}</h3>
          <p className="text-xs text-rose-300/80 mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button size="sm" variant="danger" onClick={onRetry}>
          تلاش مجدد
        </Button>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* FormField                                                                   */
/* -------------------------------------------------------------------------- */

export function FormField({
  label,
  required,
  error,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-medium text-slate-300">
        {label}
        {required && <span className="text-rose-400 mr-1">*</span>}
      </label>
      {children}
      {error && <span className="text-xs text-rose-400">{error}</span>}
      {!error && hint && <span className="text-xs text-slate-500">{hint}</span>}
    </div>
  );
}

export const inputClass =
  'w-full bg-[#0b0f14] border border-[#243142] rounded-md px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none transition-colors';

export const selectClass =
  'w-full bg-[#0b0f14] border border-[#243142] rounded-md pr-3 pl-8 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none transition-colors';

/* -------------------------------------------------------------------------- */
/* Breadcrumb                                                                  */
/* -------------------------------------------------------------------------- */

export function Breadcrumb({
  items,
}: {
  items: { label: string; onClick?: () => void }[];
}) {
  return (
    <nav aria-label="مسیر صفحه" className="flex items-center gap-1.5 text-xs text-slate-400 mb-3 flex-wrap">
      {items.map((item, idx) => (
        <React.Fragment key={item.label + idx}>
          {idx > 0 && <ChevronLeft className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />}
          {item.onClick ? (
            <button
              type="button"
              onClick={item.onClick}
              className="hover:text-slate-100 transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ) : (
            <span className="text-slate-200 font-medium">{item.label}</span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}

/* -------------------------------------------------------------------------- */
/* Tabs                                                                        */
/* -------------------------------------------------------------------------- */

export interface TabOption {
  id: string;
  label: string;
  count?: number;
}

export function Tabs({
  tabs,
  activeId,
  onChange,
  className = '',
}: {
  tabs: TabOption[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`flex items-center gap-1 border-b border-[#1f2a38] overflow-x-auto ${className}`}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`relative px-3.5 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              active
                ? 'text-blue-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span className="mr-1.5 text-[11px] tabular-nums text-slate-500">
                ({tab.count})
              </span>
            )}
            {active && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 right-0 left-0 h-[2px] bg-blue-500"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Segmented Filter Controls                                                   */
/* -------------------------------------------------------------------------- */

export function SegmentedControl({
  options,
  value,
  onChange,
}: {
  options: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="inline-flex items-center gap-0.5 p-1 bg-[#0e131a] border border-[#1f2a38] rounded-md">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            value === opt.id
              ? 'bg-[#1f2a38] text-slate-100'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Modal & ConfirmDialog & SideDrawer                                          */
/* -------------------------------------------------------------------------- */

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} bg-[#121821] border border-[#2b394b] rounded-lg animate-fade-in max-h-[90vh] flex flex-col`}
      >
        <header className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#1f2a38]">
          <div>
            <h2 className="text-base font-semibold text-slate-100">{title}</h2>
            {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
          </div>
          <IconButton label="بستن پنجره" onClick={onClose}>
            <X className="w-4 h-4" />
          </IconButton>
        </header>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'تأیید',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel} maxWidth="max-w-md">
      <p className="text-sm text-slate-300 leading-relaxed">{message}</p>
      <div className="flex items-center justify-end gap-2 mt-6">
        <Button variant="ghost" onClick={onCancel}>
          انصراف
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function SideDrawer({
  open,
  title,
  subtitle,
  onClose,
  children,
  widthClass = 'max-w-2xl',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  widthClass?: string;
}) {
  if (!open) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex justify-end bg-black/60"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${widthClass} bg-[#0e131a] border-r border-[#2b394b] h-full flex flex-col animate-drawer-in`}
      >
        <header className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#1f2a38] bg-[#121821]">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-100 truncate">{title}</h2>
            {subtitle && <p className="text-xs text-slate-400 mt-0.5 truncate">{subtitle}</p>}
          </div>
          <IconButton label="بستن پنل" onClick={onClose}>
            <X className="w-4 h-4" />
          </IconButton>
        </header>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}
