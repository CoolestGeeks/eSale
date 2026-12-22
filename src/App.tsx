import React, { useState } from 'react';
import { SalesEngineProvider, useSalesEngine } from './state/store';
import { AppShell } from './components/layout/AppShell';
import { DashboardView } from './components/dashboard/DashboardView';
import { ProductsView } from './components/products/ProductsView';
import { CampaignsView } from './components/campaigns/CampaignsView';
import { ProspectsView } from './components/prospects/ProspectsView';
import { AudiencesView } from './components/prospects/AudiencesView';
import { InboxView } from './components/communications/InboxView';
import { CallsView } from './components/communications/CallsView';
import { SalesPipelineView } from './components/sales/SalesPipelineView';
import { TasksView } from './components/sales/TasksView';
import { AgentsView } from './components/intelligence/AgentsView';
import { AnalyticsView } from './components/intelligence/AnalyticsView';
import { ApprovalsView } from './components/admin/ApprovalsView';
import { IntegrationsView } from './components/admin/IntegrationsView';
import { SettingsView } from './components/admin/SettingsView';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string;
  onGoDashboard?: () => void;
  onResetDemo?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'خطای غیرمنتظره رخ داد.' };
  }

  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary caught:', error);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        dir="rtl"
        className="min-h-[320px] flex items-center justify-center p-6 bg-[#0b0f14] text-slate-100"
      >
        <div className="w-full max-w-md bg-[#121821] border border-[#1f2a38] rounded-xl p-6 space-y-4 text-right">
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-rose-400">
              خطایی در نمایش این بخش رخ داد
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              برای جلوگیری از سفید شدن صفحه، این بخش موقتاً متوقف شد. می‌توانید دوباره تلاش کنید یا به داشبورد برگردید.
            </p>
            {this.state.message && (
              <p className="text-[11px] font-mono ltr text-left text-slate-500 bg-[#0b0f14] border border-[#1f2a38] rounded px-3 py-2 break-words">
                {this.state.message}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-3.5 py-2 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
            >
              تلاش مجدد
            </button>
            {this.props.onGoDashboard && (
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  this.props.onGoDashboard?.();
                }}
                className="px-3.5 py-2 text-xs font-medium rounded-md bg-[#18202c] hover:bg-[#1f2a38] border border-[#2b394b] text-slate-200 cursor-pointer"
              >
                بازگشت به داشبورد
              </button>
            )}
            {this.props.onResetDemo && (
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  this.props.onResetDemo?.();
                }}
                className="px-3.5 py-2 text-xs font-medium rounded-md bg-rose-950/40 hover:bg-rose-950/70 border border-rose-500/40 text-rose-300 cursor-pointer"
              >
                بازنشانی داده‌های دمو
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}

function PageRouter() {
  const { nav } = useSalesEngine();

  switch (nav.page) {
    case 'dashboard':
      return <DashboardView />;
    case 'products':
      return <ProductsView />;
    case 'campaigns':
      return <CampaignsView />;
    case 'prospects':
      return <ProspectsView />;
    case 'audiences':
      return <AudiencesView />;
    case 'inbox':
      return <InboxView />;
    case 'calls':
      return <CallsView />;
    case 'pipeline':
      return <SalesPipelineView />;
    case 'tasks':
      return <TasksView />;
    case 'agents':
      return <AgentsView />;
    case 'analytics':
      return <AnalyticsView />;
    case 'approvals':
      return <ApprovalsView />;
    case 'integrations':
      return <IntegrationsView />;
    case 'settings':
      return <SettingsView />;
    default:
      return <DashboardView />;
  }
}

function PageErrorBoundaryHost() {
  const { nav, navigate, resetDemoData } = useSalesEngine();
  const resetKey = `${nav.page}:${nav.selectedProductId ?? ''}:${nav.selectedCampaignId ?? ''}:${nav.selectedCompanyId ?? ''}`;

  return (
    <AppErrorBoundary
      resetKey={resetKey}
      onGoDashboard={() => navigate({ page: 'dashboard' })}
      onResetDemo={resetDemoData}
    >
      <PageRouter />
    </AppErrorBoundary>
  );
}

export default function App() {
  const [mountKey, setMountKey] = useState(0);

  const handleHardReset = () => {
    try {
      localStorage.removeItem('sales_engine_state_v1');
      sessionStorage.removeItem('sales_engine_nav_v1');
    } catch {
      // ignore storage errors
    }
    setMountKey((k) => k + 1);
  };

  return (
    <AppErrorBoundary onResetDemo={handleHardReset}>
      <SalesEngineProvider key={mountKey}>
        <AppShell>
          <PageErrorBoundaryHost />
        </AppShell>
      </SalesEngineProvider>
    </AppErrorBoundary>
  );
}
