import { useState } from 'react';
import { Play, Power } from 'lucide-react';
import type { Agent } from '../../domain/models';
import {
  formatDateTimeFa,
  formatJsonSchema,
  formatMoney,
  formatNumber,
} from '../../domain/formatters';
import { useSalesEngine } from '../../state/store';
import {
  Button,
  SideDrawer,
  StatusBadge,
  Surface,
} from '../ui/Primitives';

export function AgentsView() {
  const { state, appMode, toggleAgentEnabled, triggerAgentDemoRun } = useSalesEngine();
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);

  const activeAgent = selectedAgent
    ? state.agents.find((a) => a.id === selectedAgent.id) ?? selectedAgent
    : null;
  const agentRuns = activeAgent
    ? state.agentRuns.filter((r) => r.agentId === activeAgent.id)
    : [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-100">AI Agents و ارکستراسیون</h1>
        <p className="text-xs text-slate-400 mt-1">
          هر Agent فقط به ابزارها و داده‌های مجاز خود دسترسی دارد و عملیات حساس نیازمند تأیید انسانی هستند.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {state.agents.map((ag) => (
          <div
            key={ag.id}
            className="bg-[#121821] border border-[#1f2a38] hover:border-[#2b394b] rounded-lg p-4 flex flex-col justify-between gap-4 transition-colors"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100 ltr text-right">{ag.name}</h2>
                  <div className="text-xs text-slate-400 mt-0.5">{ag.roleTitle}</div>
                </div>
                <StatusBadge
                  label={
                    !ag.enabled
                      ? 'غیرفعال'
                      : ag.status === 'running'
                        ? 'در حال اجرا'
                        : ag.status === 'waiting_approval'
                          ? 'منتظر تأیید'
                          : ag.status === 'failed'
                            ? 'خطا'
                            : 'آماده'
                  }
                  tone={
                    !ag.enabled
                      ? 'neutral'
                      : ag.status === 'running'
                        ? 'info'
                        : ag.status === 'waiting_approval'
                          ? 'warning'
                          : ag.status === 'failed'
                            ? 'error'
                            : 'success'
                  }
                />
              </div>
              <p className="text-xs text-slate-400 mt-3 leading-relaxed">{ag.description}</p>
            </div>

            <div className="space-y-2.5 pt-3 border-t border-[#1f2a38]">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>سقف مصرف روزانه</span>
                <span className="tabular-nums text-slate-200">{ag.usedToday} / {ag.dailyLimit}</span>
              </div>
              <div className="h-1.5 bg-[#0b0f14] rounded overflow-hidden">
                <div
                  className="h-full bg-blue-500"
                  style={{
                    width: `${ag.dailyLimit > 0 ? Math.min(100, (ag.usedToday / ag.dailyLimit) * 100) : 0}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedAgent(ag)}
                  className="text-xs text-blue-400 hover:underline font-medium cursor-pointer"
                >
                  جزئیات و تاریخچه
                </button>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={!ag.enabled || appMode !== 'demo'}
                    icon={<Play className="w-3 h-3" />}
                    onClick={() => triggerAgentDemoRun(ag.id)}
                  >
                    تست
                  </Button>
                  <Button
                    size="sm"
                    variant={ag.enabled ? 'secondary' : 'success'}
                    icon={<Power className="w-3 h-3" />}
                    onClick={() => toggleAgentEnabled(ag.id)}
                  >
                    {ag.enabled ? 'توقف' : 'فعال'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Recent Runs table */}
      <Surface title="آخرین اجراهای ثبت‌شده (Agent Runs)" noPadding>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead>
              <tr className="border-b border-[#1f2a38] text-slate-400 bg-[#0e131a]">
                <th className="py-2.5 px-4 font-medium">Agent</th>
                <th className="py-2.5 px-4 font-medium">وظیفه</th>
                <th className="py-2.5 px-4 font-medium">وضعیت</th>
                <th className="py-2.5 px-4 font-medium">هزینه تخمینی</th>
                <th className="py-2.5 px-4 font-medium">زمان</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f2a38]">
              {state.agentRuns.map((run) => {
                const ag = state.agents.find((a) => a.id === run.agentId);
                return (
                  <tr key={run.id} className="hover:bg-[#151c27]">
                    <td className="py-3 px-4 ltr text-right font-mono text-slate-300">{ag?.name ?? run.agentId}</td>
                    <td className="py-3 px-4">
                      <div className="text-slate-100 font-medium">{run.taskTitle}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{run.outputSummary}</div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge
                        label={run.status === 'waiting_approval' ? 'منتظر تأیید' : run.status === 'failed' ? 'خطا' : 'تکمیل'}
                        tone={run.status === 'waiting_approval' ? 'warning' : run.status === 'failed' ? 'error' : 'success'}
                      />
                    </td>
                    <td className="py-3 px-4 tabular-nums text-slate-300">{formatMoney(run.estimatedCost)}</td>
                    <td className="py-3 px-4 tabular-nums text-slate-500">{formatDateTimeFa(run.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Surface>

      <SideDrawer
        open={Boolean(activeAgent)}
        onClose={() => setSelectedAgent(null)}
        title={activeAgent?.name ?? ''}
        subtitle={activeAgent?.roleTitle}
      >
        {activeAgent && (
          <div className="space-y-5 text-xs">
            <div>
              <h3 className="text-slate-400 font-medium mb-1">دستورالعمل سیستمی</h3>
              <p className="p-3 bg-[#121821] border border-[#1f2a38] rounded text-slate-200 leading-relaxed">
                {activeAgent.instructions}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <h3 className="text-slate-400 font-medium mb-1">محدودیت‌های اجرا</h3>
                <div className="p-3 bg-[#121821] border border-[#1f2a38] rounded space-y-1 text-[11px] text-slate-300">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Timeout</span>
                    <span className="ltr font-mono tabular-nums">{formatNumber(activeAgent.timeoutMs)} ms</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">حداکثر تلاش</span>
                    <span className="tabular-nums">{formatNumber(activeAgent.maxAttempts)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">سقف توکن</span>
                    <span className="tabular-nums">{formatNumber(activeAgent.maxTokens)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">سقف هزینه</span>
                    <span className="tabular-nums text-slate-100">{formatMoney(activeAgent.maxCost)}</span>
                  </div>
                </div>
              </div>
              <div>
                <h3 className="text-slate-400 font-medium mb-1">سطح مجوز</h3>
                <div className="p-3 bg-[#121821] border border-[#1f2a38] rounded text-slate-200">
                  {activeAgent.permissionLevel === 'read_only'
                    ? 'فقط خواندنی'
                    : activeAgent.permissionLevel === 'draft_only'
                      ? 'تولید پیش‌نویس (نیازمند تأیید)'
                      : 'اجرای تحت نظارت'}
                </div>
              </div>
            </div>
            <div>
              <h3 className="text-slate-400 font-medium mb-1">ابزارهای مجاز (Tool Definitions)</h3>
              {activeAgent.toolDefinitions && activeAgent.toolDefinitions.length > 0 ? (
                <div className="space-y-1.5">
                  {activeAgent.toolDefinitions.map((tool) => (
                    <div
                      key={tool.id}
                      className="p-2.5 bg-[#121821] border border-[#1f2a38] rounded flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="ltr text-right font-mono text-[11px] text-sky-300">{tool.name}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{tool.description}</div>
                      </div>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                        {tool.permission}
                        {tool.requiresApproval ? ' · تأیید' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 bg-[#121821] border border-[#1f2a38] rounded ltr font-mono text-[11px] text-sky-300">
                  {activeAgent.allowedTools.join(', ')}
                </div>
              )}
            </div>
            <div>
              <h3 className="text-slate-400 font-medium mb-1">Input Schema</h3>
              <pre className="p-3 bg-[#0b0f14] border border-[#1f2a38] rounded ltr font-mono text-[11px] text-slate-300 overflow-x-auto">
                {formatJsonSchema(activeAgent.inputSchema)}
              </pre>
            </div>
            <div>
              <h3 className="text-slate-400 font-medium mb-1">Output Schema</h3>
              <pre className="p-3 bg-[#0b0f14] border border-[#1f2a38] rounded ltr font-mono text-[11px] text-emerald-300 overflow-x-auto">
                {formatJsonSchema(activeAgent.outputSchema)}
              </pre>
            </div>
            <div>
              <h3 className="text-slate-400 font-medium mb-2">تاریخچه اجراها ({agentRuns.length})</h3>
              {agentRuns.length === 0 ? (
                <p className="text-slate-500">اجرایی برای این Agent ثبت نشده است.</p>
              ) : (
                <div className="space-y-2">
                  {agentRuns.map((r) => (
                    <div key={r.id} className="p-3 bg-[#121821] border border-[#1f2a38] rounded">
                      <div className="font-semibold text-slate-200">{r.taskTitle}</div>
                      <div className="text-slate-400 mt-1">{r.outputSummary}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </SideDrawer>
    </div>
  );
}
