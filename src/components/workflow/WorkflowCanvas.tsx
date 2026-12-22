import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addEdge,
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Compass,
  Flag,
  GitBranch,
  Handshake,
  History,
  Lock,
  MessageSquare,
  Pause,
  Play,
  Plus,
  Redo2,
  Save,
  Search,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  Undo2,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  ConditionOperator,
  ExecutionStatus,
  JsonSchemaObject,
  NodeExecution,
  WorkflowConditionRule,
  WorkflowDefinition,
  WorkflowEdgeModel,
  WorkflowExecution,
  WorkflowNodeModel,
  WorkflowNodeType,
  WorkflowVersion,
} from '../../domain/models';
import {
  createDefaultNodeConfig,
  evaluateWorkflowCondition,
  getPrimaryCampaignDid,
  getWorkflowVersionForEditing,
  getWorkflowVersionHistory,
  validateWorkflow,
  type WorkflowValidationIssue,
} from '../../domain/logic';
import { validateJsonSchemaObject } from '../../domain/validation';
import {
  findInvalidVariables,
  VARIABLE_GROUP_LABELS,
  VARIABLE_REGISTRY,
} from '../../domain/variables';
import {
  formatConditionGroupSummary,
  formatDateTimeFa,
  formatJsonSchema,
  labelForNodeType,
} from '../../domain/formatters';
import { useSalesEngine } from '../../state/store';
import {
  Button,
  FormField,
  StatusBadge,
  inputClass,
  selectClass,
} from '../ui/Primitives';

const NODE_LIBRARY: {
  type: WorkflowNodeType;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}[] = [
  { type: 'start', label: 'شروع', desc: 'نقطه ورود کمپین', icon: Play, accent: 'text-emerald-400' },
  { type: 'discovery', label: 'Discovery', desc: 'کشف شرکت‌های جدید', icon: Compass, accent: 'text-sky-400' },
  { type: 'research', label: 'Research', desc: 'تحقیق و گردآوری شواهد', icon: Search, accent: 'text-sky-400' },
  { type: 'qualification', label: 'صلاحیت‌سنجی', desc: 'امتیازدهی تناسب محصول', icon: CheckCircle2, accent: 'text-blue-400' },
  { type: 'human_review', label: 'تأیید انسانی', desc: 'توقف و بررسی دستی', icon: UserCheck, accent: 'text-amber-400' },
  { type: 'ai_agent', label: 'AI Agent', desc: 'اجرای عامل تخصصی', icon: Bot, accent: 'text-blue-400' },
  { type: 'communication', label: 'ارتباط چندکاناله', desc: 'WhatsApp / Email / SMS', icon: MessageSquare, accent: 'text-emerald-400' },
  { type: 'wait', label: 'انتظار', desc: 'مکث زمانی بین مراحل', icon: Clock, accent: 'text-slate-300' },
  { type: 'condition', label: 'شرط / انشعاب', desc: 'تصمیم دو شاخه‌ای', icon: GitBranch, accent: 'text-amber-400' },
  { type: 'sales_handoff', label: 'انتقال به فروش', desc: 'ساخت فرصت در Pipeline', icon: Handshake, accent: 'text-emerald-400' },
  { type: 'end', label: 'پایان', desc: 'اتمام مسیر مخاطب', icon: Flag, accent: 'text-slate-400' },
];

type CustomNodeData = {
  model: WorkflowNodeModel;
  execStatus?: ExecutionStatus;
  hasError?: boolean;
};

function WorkflowCustomNode({ data, selected }: NodeProps<Node<CustomNodeData>>) {
  const { model, execStatus, hasError } = data;
  const meta = NODE_LIBRARY.find((n) => n.type === model.type) ?? NODE_LIBRARY[0];
  const Icon = meta.icon;

  const borderClass = hasError
    ? 'border-rose-500'
    : selected
      ? 'border-blue-500'
      : execStatus === 'running'
        ? 'border-sky-400'
        : execStatus === 'completed'
          ? 'border-emerald-500/80'
          : execStatus === 'needs_approval'
            ? 'border-amber-500'
            : execStatus === 'failed'
              ? 'border-rose-500'
              : 'border-[#2b394b]';

  const statusText: Record<ExecutionStatus, { label: string; color: string }> = {
    waiting: { label: 'در انتظار', color: 'text-slate-400' },
    running: { label: 'در حال اجرا', color: 'text-sky-400' },
    completed: { label: 'تکمیل شد', color: 'text-emerald-400' },
    failed: { label: 'خطا', color: 'text-rose-400' },
    needs_approval: { label: 'نیازمند تأیید', color: 'text-amber-400' },
    skipped: { label: 'رد شد', color: 'text-slate-500' },
  };

  return (
    <div
      dir="rtl"
      className={`w-[192px] bg-[#121821] border ${borderClass} rounded-lg px-3 py-2.5 text-right select-none`}
    >
      {model.type !== 'start' && (
        <Handle type="target" position={Position.Left} className="!bg-blue-500" />
      )}

      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon className={`w-3.5 h-3.5 shrink-0 ${meta.accent}`} />
          <span className="text-[11px] text-slate-400 truncate">{labelForNodeType(model.type)}</span>
        </div>
        {hasError && <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
      </div>

      <div className="text-xs font-semibold text-slate-100 mt-1.5 truncate">{model.label}</div>
      {model.subtitle && (
        <div className="text-[10px] text-slate-500 mt-0.5 truncate">{model.subtitle}</div>
      )}

      {execStatus && (
        <div className={`text-[10px] font-medium mt-2 pt-1.5 border-t border-[#1f2a38] ${statusText[execStatus].color}`}>
          {statusText[execStatus].label}
        </div>
      )}

      {model.type === 'condition' ? (
        <>
          <Handle
            type="source"
            position={Position.Right}
            id="true"
            style={{ top: '35%' }}
            className="!bg-emerald-500"
          />
          <Handle
            type="source"
            position={Position.Right}
            id="false"
            style={{ top: '70%' }}
            className="!bg-rose-500"
          />
        </>
      ) : model.type !== 'end' ? (
        <Handle type="source" position={Position.Right} className="!bg-blue-500" />
      ) : null}
    </div>
  );
}

const nodeTypes = { workflowNode: WorkflowCustomNode };

function toFlowNodes(
  models: WorkflowNodeModel[],
  execMap: Record<string, ExecutionStatus>,
  errorNodeIds: Set<string>
): Node<CustomNodeData>[] {
  return models.map((m) => ({
    id: m.id,
    type: 'workflowNode',
    position: m.position,
    data: { model: m, execStatus: execMap[m.id], hasError: errorNodeIds.has(m.id) },
  }));
}

function toFlowEdges(edges: WorkflowEdgeModel[]): Edge[] {
  return edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? undefined,
    label: e.label,
    style: { stroke: e.sourceHandle === 'true' ? '#10b981' : e.sourceHandle === 'false' ? '#ef4444' : '#4b607a' },
    labelStyle: { fill: '#cbd5e1', fontSize: 10 },
    labelBgStyle: { fill: '#0b0f14', fillOpacity: 0.9 },
  }));
}

export function WorkflowCanvas({ definition }: { definition: WorkflowDefinition }) {
  const {
    state,
    appMode,
    saveWorkflowDraft,
    publishWorkflowVersion,
    updateWorkflowStatus,
    recordWorkflowExecution,
    updateCampaignStatus,
    pushToast,
  } = useSalesEngine();

  const versionHistory = useMemo(
    () => getWorkflowVersionHistory(state.workflowVersions, definition.id),
    [state.workflowVersions, definition.id]
  );

  const editableVersion = useMemo(
    () =>
      getWorkflowVersionForEditing(definition, state.workflowVersions) ??
      versionHistory[0],
    [definition, state.workflowVersions, versionHistory]
  );

  const [viewingVersionId, setViewingVersionId] = useState<string>(
    editableVersion?.id ?? ''
  );

  const viewingVersion: WorkflowVersion | undefined = useMemo(
    () => versionHistory.find((v) => v.id === viewingVersionId) ?? editableVersion,
    [versionHistory, viewingVersionId, editableVersion]
  );

  const isReadOnlySnapshot =
    viewingVersion?.status === 'published' || viewingVersion?.status === 'archived';

  const makeInitialDraft = (ver: WorkflowVersion | undefined) => ({
    nodes: ver ? structuredClone(ver.nodes) : [],
    edges: ver ? structuredClone(ver.edges) : [],
  });

  const [historyState, setHistoryState] = useState<{
    entries: { nodes: WorkflowNodeModel[]; edges: WorkflowEdgeModel[] }[];
    index: number;
  }>(() => ({
    entries: [makeInitialDraft(viewingVersion)],
    index: 0,
  }));

  const currentGraph = historyState.entries[historyState.index] ?? {
    nodes: viewingVersion?.nodes ?? [],
    edges: viewingVersion?.edges ?? [],
  };
  const simTimersRef = useRef<number[]>([]);

  const clearSimTimers = useCallback(() => {
    simTimersRef.current.forEach((id) => window.clearTimeout(id));
    simTimersRef.current = [];
  }, []);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    viewingVersion?.nodes[0]?.id ?? null
  );
  const [configOpen, setConfigOpen] = useState(false);
  const [configTab, setConfigTab] = useState('general');
  const [schemaDraft, setSchemaDraft] = useState('');
  const [schemaError, setSchemaError] = useState('');
  const [validationIssues, setValidationIssues] = useState<WorkflowValidationIssue[] | null>(null);
  const [simCompanyId, setSimCompanyId] = useState(state.companies[0]?.id ?? '');
  const [simRunning, setSimRunning] = useState(false);
  const [activeExecution, setActiveExecution] = useState<WorkflowExecution | null>(
    () => state.executions.find((e) => e.workflowDefinitionId === definition.id) ?? null
  );
  const [execStatusMap, setExecStatusMap] = useState<Record<string, ExecutionStatus>>({});

  const errorNodeIds = useMemo(() => {
    const s = new Set<string>();
    (validationIssues ?? []).forEach((i) => {
      if (i.severity === 'error' && i.nodeId) s.add(i.nodeId);
    });
    return s;
  }, [validationIssues]);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node<CustomNodeData>>(
    toFlowNodes(currentGraph.nodes, execStatusMap, errorNodeIds)
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState(toFlowEdges(currentGraph.edges));

  useEffect(() => {
    return () => {
      clearSimTimers();
    };
  }, [clearSimTimers]);

  useEffect(() => {
    const target = getWorkflowVersionForEditing(definition, state.workflowVersions);
    clearSimTimers();
    setSimRunning(false);
    setViewingVersionId(target?.id ?? '');
    setHistoryState({ entries: [makeInitialDraft(target ?? undefined)], index: 0 });
    setSelectedNodeId(target?.nodes[0]?.id ?? null);
    setValidationIssues(null);
    setExecStatusMap({});
    setActiveExecution(
      state.executions.find((e) => e.workflowDefinitionId === definition.id) ?? null
    );
  }, [definition.id, clearSimTimers]);

  useEffect(() => {
    if (!viewingVersion) return;
    setHistoryState({ entries: [makeInitialDraft(viewingVersion)], index: 0 });
    setSelectedNodeId((prev) =>
      viewingVersion.nodes.some((n) => n.id === prev) ? prev : (viewingVersion.nodes[0]?.id ?? null)
    );
    setValidationIssues(null);
  }, [viewingVersion?.id]);

  useEffect(() => {
    setNodes(toFlowNodes(currentGraph.nodes, execStatusMap, errorNodeIds));
    setEdges(toFlowEdges(currentGraph.edges));
  }, [currentGraph, execStatusMap, errorNodeIds, setNodes, setEdges]);

  const commitGraph = useCallback(
    (next: { nodes: WorkflowNodeModel[]; edges: WorkflowEdgeModel[] }) => {
      setHistoryState((prev) => {
        const merged = [...prev.entries.slice(0, prev.index + 1), next];
        const capped = merged.length > 50 ? merged.slice(merged.length - 50) : merged;
        return { entries: capped, index: capped.length - 1 };
      });
    },
    []
  );

  const selectedNode = useMemo(
    () => currentGraph.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [currentGraph.nodes, selectedNodeId]
  );

  useEffect(() => {
    if (selectedNode) {
      setSchemaDraft(formatJsonSchema(selectedNode.config.outputs.expectedSchema));
      setSchemaError('');
    }
  }, [selectedNode?.id]);

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      const newEdge: WorkflowEdgeModel = {
        id: `edge-${Date.now().toString(36)}`,
        source: connection.source,
        target: connection.target,
        sourceHandle: connection.sourceHandle,
        label:
          connection.sourceHandle === 'true'
            ? 'بله / علاقه‌مند'
            : connection.sourceHandle === 'false'
              ? 'خیر / عدم پاسخ'
              : undefined,
      };
      setEdges((eds) => addEdge(connection, eds));
      commitGraph({ ...currentGraph, edges: [...currentGraph.edges, newEdge] });
    },
    [commitGraph, currentGraph, setEdges]
  );

  const handleAddNode = (type: WorkflowNodeType) => {
    const meta = NODE_LIBRARY.find((n) => n.type === type) ?? NODE_LIBRARY[0];
    const maxX = currentGraph.nodes.reduce((m, n) => Math.max(m, n.position.x), 40);
    const id = `n-${Date.now().toString(36)}`;
    const newNode: WorkflowNodeModel = {
      id,
      type,
      label: meta.label,
      subtitle: meta.desc,
      position: { x: Math.min(maxX + 60, 1200), y: 80 + (currentGraph.nodes.length % 4) * 90 },
      config: createDefaultNodeConfig(type),
    };
    commitGraph({ ...currentGraph, nodes: [...currentGraph.nodes, newNode] });
    setSelectedNodeId(id);
    setConfigOpen(true);
    pushToast({ title: `گره «${meta.label}» به Canvas اضافه شد`, tone: 'info' });
  };

  const handleDeleteSelectedNode = () => {
    if (!selectedNodeId) return;
    commitGraph({
      nodes: currentGraph.nodes.filter((n) => n.id !== selectedNodeId),
      edges: currentGraph.edges.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId),
    });
    setSelectedNodeId(null);
  };

  const updateSelectedNode = (patch: Partial<WorkflowNodeModel>) => {
    if (!selectedNodeId) return;
    commitGraph({
      ...currentGraph,
      nodes: currentGraph.nodes.map((n) => (n.id === selectedNodeId ? { ...n, ...patch } : n)),
    });
  };

  const handleValidate = () => {
    const issues = validateWorkflow(currentGraph);
    setValidationIssues(issues);
    const errs = issues.filter((i) => i.severity === 'error').length;
    pushToast({
      title: errs === 0 ? 'Workflow معتبر است و خطای ساختاری ندارد' : `${errs} خطای اعتبارسنجی یافت شد`,
      tone: errs === 0 ? 'success' : 'error',
    });
  };

  const handleSaveDraft = () => {
    const saved = saveWorkflowDraft(
      definition.id,
      currentGraph.nodes,
      currentGraph.edges,
      isReadOnlySnapshot ? `پیش‌نویس جدید از روی نسخه ${viewingVersion?.versionNumber ?? 1}` : undefined
    );
    if (saved) {
      setViewingVersionId(saved.id);
    }
  };

  const handlePublish = () => {
    const draft = saveWorkflowDraft(definition.id, currentGraph.nodes, currentGraph.edges);
    if (!draft) return;
    const published = publishWorkflowVersion(definition.id, draft.id);
    if (published) {
      setViewingVersionId(published.id);
    }
  };

  const handleNodeDragStop = useCallback(
    (_: unknown, dragged: Node) => {
      commitGraph({
        ...currentGraph,
        nodes: currentGraph.nodes.map((n) =>
          n.id === dragged.id ? { ...n, position: dragged.position } : n
        ),
      });
    },
    [commitGraph, currentGraph]
  );

  // Interactive Execution Simulator traversing edges using structured condition rules (NO eval)
  const runSimulation = () => {
    if (appMode !== 'demo') {
      pushToast({
        title: 'اجرای شبیه‌سازی در حالت Production مجاز نیست',
        tone: 'error',
      });
      return;
    }
    const startNode = currentGraph.nodes.find((n) => n.type === 'start');
    if (!startNode) {
      pushToast({ title: 'گره شروع (Start) برای اجرا یافت نشد', tone: 'error' });
      return;
    }
    const company = state.companies.find((c) => c.id === simCompanyId) ?? state.companies[0];
    const contact = company
      ? state.contacts.find((ct) => ct.companyId === company.id) ?? null
      : null;
    const campaign = state.campaigns.find((c) => c.id === definition.campaignId);
    const match = state.productMatches.find(
      (m) => m.targetType === 'company' && m.companyId === company?.id && m.productId === campaign?.productId
    );
    const fitScore = match?.fitScore ?? 82;
    const simContext = {
      prospect: {
        fit_score: fitScore,
        reply_received: fitScore >= 70,
      },
      company: {
        name: company?.name ?? '',
      },
    };
    const activeVersionId = viewingVersion?.id ?? definition.publishedVersionId ?? definition.draftVersionId ?? `${definition.id}-v1`;
    const primaryDid = campaign ? getPrimaryCampaignDid(state, campaign.id) : 'N/A';

    clearSimTimers();
    setSimRunning(true);
    setExecStatusMap({});

    const ordered: WorkflowNodeModel[] = [];
    const visited = new Set<string>();
    let curr: WorkflowNodeModel | undefined = startNode;
    while (curr && !visited.has(curr.id)) {
      const currentNode: WorkflowNodeModel = curr;
      visited.add(currentNode.id);
      ordered.push(currentNode);
      const outEdges: WorkflowEdgeModel[] = currentGraph.edges.filter((e) => e.source === currentNode.id);
      const conditionPass =
        currentNode.type === 'condition'
          ? currentNode.config.conditions.logic.rules.length > 0
            ? evaluateWorkflowCondition(currentNode.config.conditions.logic, simContext)
            : fitScore >= 70
          : true;
      const chosenEdge: WorkflowEdgeModel | undefined =
        currentNode.type === 'condition'
          ? outEdges.find((e) => e.sourceHandle === (conditionPass ? 'true' : 'false')) ?? outEdges[0]
          : outEdges[0];
      curr = chosenEdge ? currentGraph.nodes.find((n) => n.id === chosenEdge.target) : undefined;
    }

    const steps: NodeExecution[] = [];
    const nextMap: Record<string, ExecutionStatus> = {};

    ordered.forEach((node, idx) => {
      const outerId = window.setTimeout(() => {
        const isApproval = node.type === 'human_review';
        const status: ExecutionStatus =
          idx === ordered.length - 1 ? 'completed' : isApproval ? 'needs_approval' : 'completed';
        nextMap[node.id] = 'running';
        setExecStatusMap({ ...nextMap });

        const innerId = window.setTimeout(() => {
          const now = new Date().toISOString();
          const conditionPass =
            node.type === 'condition' && node.config.conditions.logic.rules.length > 0
              ? evaluateWorkflowCondition(node.config.conditions.logic, simContext)
              : fitScore >= 70;
          const step: NodeExecution = {
            nodeId: node.id,
            nodeLabel: node.label,
            nodeType: node.type,
            status,
            inputSnapshot: `company=${company?.name ?? '—'} · contact=${contact?.name ?? '—'} · fit_score=${fitScore} · version=${viewingVersion?.versionNumber ?? 1}`,
            reasoningSummary:
              node.type === 'qualification'
                ? `امتیاز تناسب ${fitScore}/100 محاسبه شد — ${fitScore >= 70 ? 'واجد شرایط ورود به کمپین' : 'نیاز به بررسی دستی'}.`
                : node.type === 'condition'
                  ? `ارزیابی شرط ساختاریافته (${formatConditionGroupSummary(node.config.conditions.logic)}) → شاخه «${conditionPass ? 'بله / علاقه‌مند' : 'عدم پاسخ'}».`
                  : node.type === 'human_review'
                    ? 'شبیه‌سازی پس از بررسی اولیه شواهد و تأیید موقت ادامه یافت.'
                    : node.type === 'sales_handoff'
                      ? 'آماده انتقال به Sales Pipeline و ایجاد فرصت فروش.'
                      : `اجرای شبیه‌سازی‌شده گره «${node.label}» انجام شد.`,
            outputJson: JSON.stringify(
              node.type === 'qualification'
                ? { fit_score: fitScore, status: fitScore >= 70 ? 'qualified' : 'review_required' }
                : node.type === 'sales_handoff'
                  ? { handoff: true, campaign_did: primaryDid }
                  : { status: 'ok', node: node.type },
              null,
              2
            ),
            decisionResult:
              node.type === 'qualification'
                ? fitScore >= 70
                  ? 'Qualified'
                  : 'Review Required'
                : undefined,
            selectedBranch:
              node.type === 'condition'
                ? conditionPass
                  ? 'بله / علاقه‌مند'
                  : 'عدم پاسخ'
                : undefined,
            startedAt: now,
            finishedAt: now,
          };
          steps.push(step);
          nextMap[node.id] = status;
          setExecStatusMap({ ...nextMap });

          const exec: WorkflowExecution = {
            id: `exec-sim-${Date.now().toString(36)}`,
            workflowDefinitionId: definition.id,
            workflowVersionId: activeVersionId,
            campaignId: definition.campaignId,
            targetType: 'company',
            companyId: company?.id ?? null,
            contactId: contact?.id ?? null,
            status: idx === ordered.length - 1 ? 'completed' : 'running',
            currentNodeId: node.id,
            steps: [...steps],
            startedAt: steps[0]?.startedAt ?? now,
            updatedAt: now,
          };
          setActiveExecution(exec);

          if (idx === ordered.length - 1) {
            setSimRunning(false);
            recordWorkflowExecution(exec);
            pushToast({
              title: 'اجرای آزمایشی Workflow تکمیل شد',
              description: `${ordered.length} مرحله روی نسخه ${viewingVersion?.versionNumber ?? 1} برای «${company?.name ?? 'مخاطب'}» شبیه‌سازی شد.`,
              tone: 'success',
            });
          }
        }, 180);
        simTimersRef.current.push(innerId);
      }, idx * 380);
      simTimersRef.current.push(outerId);
    });
  };

  const invalidVarsInSelected = selectedNode
    ? findInvalidVariables(selectedNode.config.instructions.prompt || '')
    : [];

  return (
    <div className="space-y-3">
      {/* Top Workflow Toolbar */}
      <div className="bg-[#121821] border border-[#1f2a38] rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-100 truncate">{definition.name}</div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              نسخه {viewingVersion?.versionNumber ?? 1} · {currentGraph.nodes.length} گره · {currentGraph.edges.length} اتصال
            </div>
          </div>
          <StatusBadge
            label={definition.status === 'active' ? 'فعال' : definition.status === 'paused' ? 'متوقف' : 'پیش‌نویس'}
            tone={definition.status === 'active' ? 'success' : definition.status === 'paused' ? 'warning' : 'neutral'}
          />
          {versionHistory.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs">
              <History className="w-3.5 h-3.5 text-slate-400" />
              <select
                aria-label="تاریخچه نسخه‌های Workflow"
                value={viewingVersion?.id ?? ''}
                onChange={(e) => setViewingVersionId(e.target.value)}
                className={`${selectClass} !w-auto !py-1 text-xs`}
              >
                {versionHistory.map((ver) => (
                  <option key={ver.id} value={ver.id}>
                    v{ver.versionNumber} — {ver.status === 'published' ? 'منتشرشده' : ver.status === 'draft' ? 'پیش‌نویس' : 'آرشیو'}
                  </option>
                ))}
              </select>
            </div>
          )}
          {isReadOnlySnapshot && (
            <span className="inline-flex items-center gap-1 text-[11px] text-amber-300">
              <Lock className="w-3 h-3" />
              تغییرناپذیر (ذخیره یک پیش‌نویس جدید می‌سازد)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            aria-label="بازگشت (Undo)"
            disabled={historyState.index <= 0}
            icon={<Undo2 className="w-3.5 h-3.5" />}
            onClick={() =>
              setHistoryState((prev) => ({ ...prev, index: Math.max(0, prev.index - 1) }))
            }
          >
            Undo
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label="جلو (Redo)"
            disabled={historyState.index >= historyState.entries.length - 1}
            icon={<Redo2 className="w-3.5 h-3.5" />}
            onClick={() =>
              setHistoryState((prev) => ({
                ...prev,
                index: Math.min(prev.entries.length - 1, prev.index + 1),
              }))
            }
          >
            Redo
          </Button>
          <Button size="sm" variant="secondary" icon={<ShieldAlert className="w-3.5 h-3.5" />} onClick={handleValidate}>
            اعتبارسنجی
          </Button>
          <select
            aria-label="مخاطب نمونه برای شبیه‌سازی"
            value={simCompanyId}
            onChange={(e) => setSimCompanyId(e.target.value)}
            className={`${selectClass} !w-auto !py-1.5 text-xs max-w-[180px]`}
          >
            {state.companies.map((co) => (
              <option key={co.id} value={co.id}>
                {co.name}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="success"
            disabled={simRunning || appMode !== 'demo'}
            icon={<Play className="w-3.5 h-3.5" />}
            onClick={runSimulation}
          >
            {simRunning ? 'در حال اجرا...' : 'اجرای آزمایشی'}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={<Save className="w-3.5 h-3.5" />}
            onClick={handleSaveDraft}
          >
            ذخیره پیش‌نویس
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<Send className="w-3.5 h-3.5" />}
            onClick={handlePublish}
          >
            انتشار نسخه
          </Button>
          <Button
            size="sm"
            variant={configOpen ? 'primary' : 'secondary'}
            icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
            onClick={() => setConfigOpen((v) => !v)}
          >
            {configOpen ? 'بستن تنظیمات' : 'تنظیمات گره'}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={definition.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            onClick={() => {
              const nextStatus = definition.status === 'active' ? 'paused' : 'active';
              updateWorkflowStatus(definition.id, nextStatus);
              updateCampaignStatus(definition.campaignId, nextStatus === 'active' ? 'active' : 'paused');
            }}
          >
            {definition.status === 'active' ? 'توقف' : 'فعال‌سازی'}
          </Button>
        </div>
      </div>

      {/* Validation issues banner */}
      {validationIssues && (
        <div className="bg-[#121821] border border-[#2b394b] rounded-lg p-3 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">
              نتیجه اعتبارسنجی ({validationIssues.length} مورد)
            </span>
            <button
              type="button"
              onClick={() => setValidationIssues(null)}
              className="text-xs text-slate-500 hover:text-slate-300 cursor-pointer"
            >
              بستن
            </button>
          </div>
          {validationIssues.length === 0 ? (
            <p className="text-xs text-emerald-400">تمام گره‌ها، اتصالات و متغیرهای قالب معتبر هستند.</p>
          ) : (
            <ul className="space-y-1">
              {validationIssues.map((issue) => (
                <li key={issue.id}>
                  <button
                    type="button"
                    onClick={() => issue.nodeId && setSelectedNodeId(issue.nodeId)}
                    className={`text-xs text-right hover:underline cursor-pointer ${
                      issue.severity === 'error' ? 'text-rose-400' : 'text-amber-400'
                    }`}
                  >
                    {issue.severity === 'error' ? 'خطا: ' : 'هشدار: '}
                    {issue.message}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 3-Column Editor Workspace (RTL layout: Right = Config, Center = Canvas, Left = Node Library) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 min-h-[540px]">
        {/* Node Library */}
        <aside className="xl:col-span-2 bg-[#121821] border border-[#1f2a38] rounded-lg p-3 overflow-y-auto max-h-[580px]">
          <h3 className="text-xs font-semibold text-slate-200 pb-2 mb-2 border-b border-[#1f2a38]">
            کتابخانه گره‌ها
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-1 gap-1.5">
            {NODE_LIBRARY.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => handleAddNode(item.type)}
                  className="text-right p-2 rounded-md border border-[#1f2a38] bg-[#0e131a] hover:border-blue-500/50 hover:bg-[#151c27] transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${item.accent}`} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-medium text-slate-200 truncate">{item.label}</div>
                    <div className="text-[10px] text-slate-500 truncate">{item.desc}</div>
                  </div>
                  <Plus className="w-3 h-3 text-slate-600 shrink-0 hidden xl:block" />
                </button>
              );
            })}
          </div>
        </aside>

        {/* Center Interactive React Flow Canvas */}
        <div
          data-testid="workflow-canvas"
          className={`${configOpen ? 'xl:col-span-6' : 'xl:col-span-10'} h-[480px] xl:h-[580px] rounded-lg border border-[#1f2a38] overflow-hidden bg-[#0b0f14]`}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeDragStop={handleNodeDragStop}
            onNodeClick={(_, node) => {
              setSelectedNodeId(node.id);
              setConfigOpen(true);
            }}
            fitView
            minZoom={0.25}
            fitViewOptions={{ padding: 0.16 }}
          >
            <Background color="#1f2a38" gap={18} size={1} />
            <Controls />
            <MiniMap
              nodeColor="#2563eb"
              maskColor="rgba(11,15,20,0.75)"
            />
          </ReactFlow>
        </div>

        {/* Selected Node Config Panel (collapsible, 8 required tabs wrapped cleanly) */}
        {configOpen && (
          <aside className="xl:col-span-4 bg-[#121821] border border-[#1f2a38] rounded-lg flex flex-col max-h-[580px]">
            {!selectedNode ? (
              <div className="p-6 text-center text-xs text-slate-500 my-auto">
                یک گره را روی Canvas انتخاب کنید تا تنظیمات آن نمایش داده شود.
              </div>
            ) : (
              <>
                <div className="px-4 py-3 border-b border-[#1f2a38] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500">{labelForNodeType(selectedNode.type)}</div>
                    <div className="text-sm font-semibold text-slate-100 truncate">{selectedNode.label}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      variant="danger"
                      aria-label="حذف گره انتخاب‌شده"
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                      onClick={handleDeleteSelectedNode}
                    >
                      حذف
                    </Button>
                    <button
                      type="button"
                      aria-label="بستن پنل تنظیمات گره"
                      onClick={() => setConfigOpen(false)}
                      className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-[#18202c] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div
                  role="tablist"
                  className="flex flex-wrap gap-1 px-2.5 py-2 border-b border-[#1f2a38] bg-[#0e131a]"
                >
                  {[
                    { id: 'general', label: 'عمومی' },
                    { id: 'instructions', label: 'دستورات' },
                    { id: 'inputs', label: 'ورودی‌ها' },
                    { id: 'tools', label: 'ابزارها' },
                    { id: 'conditions', label: 'شروط' },
                    { id: 'outputs', label: 'خروجی' },
                    { id: 'scheduling', label: 'زمان‌بندی' },
                    { id: 'errors', label: 'خطا' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={configTab === tab.id}
                      onClick={() => setConfigTab(tab.id)}
                      className={`px-2 py-1 text-[11px] font-medium rounded whitespace-nowrap cursor-pointer transition-colors ${
                        configTab === tab.id
                          ? 'bg-[#1f2a38] text-blue-400'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-[#151c27]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="p-4 overflow-y-auto flex-1 space-y-4 text-xs">
                {configTab === 'general' && (
                  <>
                    <FormField label="عنوان گره">
                      <input
                        className={inputClass}
                        value={selectedNode.label}
                        onChange={(e) => updateSelectedNode({ label: e.target.value })}
                      />
                    </FormField>
                    <FormField label="زیرعنوان">
                      <input
                        className={inputClass}
                        value={selectedNode.subtitle}
                        onChange={(e) => updateSelectedNode({ subtitle: e.target.value })}
                      />
                    </FormField>
                    <FormField label="توضیحات عملیاتی">
                      <textarea
                        rows={3}
                        className={inputClass}
                        value={selectedNode.config.general.description}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: {
                              ...selectedNode.config,
                              general: { ...selectedNode.config.general, description: e.target.value },
                            },
                          })
                        }
                      />
                    </FormField>
                    <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedNode.config.general.enabled}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: {
                              ...selectedNode.config,
                              general: { ...selectedNode.config.general, enabled: e.target.checked },
                            },
                          })
                        }
                        className="accent-blue-500"
                      />
                      <span>گره فعال است</span>
                    </label>
                  </>
                )}

                {configTab === 'instructions' && (
                  <div className="space-y-3">
                    <FormField
                      label="دستورالعمل / متن قالب"
                      error={
                        invalidVarsInSelected.length > 0
                          ? `متغیر نامعتبر: ${invalidVarsInSelected.map((v) => `{{${v}}}`).join('، ')}`
                          : undefined
                      }
                    >
                      <textarea
                        rows={5}
                        className={inputClass}
                        value={selectedNode.config.instructions.prompt}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: {
                              ...selectedNode.config,
                              instructions: { ...selectedNode.config.instructions, prompt: e.target.value },
                            },
                          })
                        }
                        placeholder="از متغیرهای رجیستری زیر استفاده کنید..."
                      />
                    </FormField>

                    <div>
                      <div className="text-[11px] font-medium text-slate-400 mb-2">
                        درج متغیر معتبر از رجیستری:
                      </div>
                      <div className="space-y-2 max-h-48 overflow-y-auto border border-[#1f2a38] rounded p-2 bg-[#0e131a]">
                        {(['company', 'contact', 'product', 'prospect', 'campaign'] as const).map((grp) => (
                          <div key={grp}>
                            <div className="text-[10px] text-slate-500 mb-1">{VARIABLE_GROUP_LABELS[grp]}</div>
                            <div className="flex flex-wrap gap-1.5">
                              {VARIABLE_REGISTRY.filter((v) => v.group === grp).map((v) => (
                                <button
                                  key={v.key}
                                  type="button"
                                  title={v.description}
                                  onClick={() =>
                                    updateSelectedNode({
                                      config: {
                                        ...selectedNode.config,
                                        instructions: {
                                          ...selectedNode.config.instructions,
                                          prompt: `${selectedNode.config.instructions.prompt} ${v.token}`.trim(),
                                          variables: Array.from(
                                            new Set([...selectedNode.config.instructions.variables, v.key])
                                          ),
                                        },
                                      },
                                    })
                                  }
                                  className="px-2 py-1 text-[10px] ltr font-mono bg-[#18202c] hover:bg-blue-600/25 text-blue-300 border border-[#2b394b] rounded cursor-pointer"
                                >
                                  {v.token}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {configTab === 'inputs' && (
                  <div className="space-y-2">
                    <p className="text-slate-400">متغیرهای الزامی برای اجرای این مرحله:</p>
                    <ul className="space-y-1.5">
                      {VARIABLE_REGISTRY.slice(0, 8).map((v) => {
                        const checked = selectedNode.config.inputs.requiredVariables.includes(v.key);
                        return (
                          <li key={v.key}>
                            <label className="flex items-center justify-between gap-2 p-2 rounded bg-[#0e131a] border border-[#1f2a38] cursor-pointer">
                              <span className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    const next = checked
                                      ? selectedNode.config.inputs.requiredVariables.filter((k) => k !== v.key)
                                      : [...selectedNode.config.inputs.requiredVariables, v.key];
                                    updateSelectedNode({
                                      config: {
                                        ...selectedNode.config,
                                        inputs: { requiredVariables: next },
                                      },
                                    });
                                  }}
                                  className="accent-blue-500"
                                />
                                <span className="text-slate-200">{v.label}</span>
                              </span>
                              <span className="ltr font-mono text-[10px] text-slate-500">{v.token}</span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {configTab === 'tools' && (
                  <div className="space-y-3">
                    {selectedNode.type === 'communication' && (
                      <FormField label="کانال ارتباطی">
                        <select
                          className={selectClass}
                          value={selectedNode.config.tools.channel ?? ''}
                          onChange={(e) =>
                            updateSelectedNode({
                              config: {
                                ...selectedNode.config,
                                tools: {
                                  ...selectedNode.config.tools,
                                  channel: (e.target.value || undefined) as 'whatsapp' | 'telegram' | 'email' | 'sms' | undefined,
                                },
                              },
                            })
                          }
                        >
                          <option value="">انتخاب نشده</option>
                          <option value="whatsapp">WhatsApp</option>
                          <option value="telegram">Telegram</option>
                          <option value="email">Email</option>
                          <option value="sms">پیامک</option>
                        </select>
                      </FormField>
                    )}
                    {selectedNode.type === 'ai_agent' && (
                      <FormField label="Agent مسئول">
                        <select
                          className={selectClass}
                          value={selectedNode.config.tools.agentId ?? ''}
                          onChange={(e) =>
                            updateSelectedNode({
                              config: {
                                ...selectedNode.config,
                                tools: { ...selectedNode.config.tools, agentId: e.target.value },
                              },
                            })
                          }
                        >
                          {state.agents.map((ag) => (
                            <option key={ag.id} value={ag.id}>
                              {ag.name} — {ag.roleTitle}
                            </option>
                          ))}
                        </select>
                      </FormField>
                    )}
                    {selectedNode.type === 'wait' && (
                      <FormField label="مدت زمان انتظار">
                        <input
                          className={inputClass}
                          value={selectedNode.config.tools.waitDuration ?? ''}
                          onChange={(e) =>
                            updateSelectedNode({
                              config: {
                                ...selectedNode.config,
                                tools: { ...selectedNode.config.tools, waitDuration: e.target.value },
                              },
                            })
                          }
                        />
                      </FormField>
                    )}
                    <FormField label="ابزارهای مجاز (با کاما جدا شود)">
                      <input
                        className={`${inputClass} ltr text-right font-mono`}
                        value={selectedNode.config.tools.allowedTools.join(', ')}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: {
                              ...selectedNode.config,
                              tools: {
                                ...selectedNode.config.tools,
                                allowedTools: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                              },
                            },
                          })
                        }
                      />
                    </FormField>
                  </div>
                )}

                {configTab === 'conditions' && (
                  <div className="space-y-3">
                    <FormField label="ترکیب شروط (بدون eval)">
                      <select
                        className={selectClass}
                        value={selectedNode.config.conditions.logic.combinator}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: {
                              ...selectedNode.config,
                              conditions: {
                                ...selectedNode.config.conditions,
                                logic: {
                                  ...selectedNode.config.conditions.logic,
                                  combinator: e.target.value as 'all' | 'any',
                                },
                              },
                            },
                          })
                        }
                      >
                        <option value="all">همه شروط برقرار باشد (AND)</option>
                        <option value="any">حداقل یکی برقرار باشد (OR)</option>
                      </select>
                    </FormField>

                    <div className="space-y-2">
                      {selectedNode.config.conditions.logic.rules.map((rule, rIdx) => (
                        <div key={rule.id} className="p-2.5 rounded border border-[#1f2a38] bg-[#0e131a] space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-400">قاعده {rIdx + 1}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedNode({
                                  config: {
                                    ...selectedNode.config,
                                    conditions: {
                                      ...selectedNode.config.conditions,
                                      logic: {
                                        ...selectedNode.config.conditions.logic,
                                        rules: selectedNode.config.conditions.logic.rules.filter(
                                          (r) => r.id !== rule.id
                                        ),
                                      },
                                    },
                                  },
                                })
                              }
                              className="text-[11px] text-rose-400 hover:underline cursor-pointer"
                            >
                              حذف
                            </button>
                          </div>
                          <input
                            aria-label="فیلد شرط"
                            className={`${inputClass} ltr text-right font-mono`}
                            value={rule.field}
                            placeholder="prospect.fit_score"
                            onChange={(e) =>
                              updateSelectedNode({
                                config: {
                                  ...selectedNode.config,
                                  conditions: {
                                    ...selectedNode.config.conditions,
                                    logic: {
                                      ...selectedNode.config.conditions.logic,
                                      rules: selectedNode.config.conditions.logic.rules.map((r) =>
                                        r.id === rule.id ? { ...r, field: e.target.value } : r
                                      ),
                                    },
                                  },
                                },
                              })
                            }
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              aria-label="عملگر شرط"
                              className={`${selectClass} ltr font-mono`}
                              value={rule.operator}
                              onChange={(e) =>
                                updateSelectedNode({
                                  config: {
                                    ...selectedNode.config,
                                    conditions: {
                                      ...selectedNode.config.conditions,
                                      logic: {
                                        ...selectedNode.config.conditions.logic,
                                        rules: selectedNode.config.conditions.logic.rules.map((r) =>
                                          r.id === rule.id
                                            ? { ...r, operator: e.target.value as ConditionOperator }
                                            : r
                                        ),
                                      },
                                    },
                                  },
                                })
                              }
                            >
                              <option value="eq">eq (==)</option>
                              <option value="neq">neq (!=)</option>
                              <option value="gt">gt (&gt;)</option>
                              <option value="gte">gte (&gt;=)</option>
                              <option value="lt">lt (&lt;)</option>
                              <option value="lte">lte (&lt;=)</option>
                              <option value="contains">contains</option>
                              <option value="exists">exists</option>
                              <option value="in">in</option>
                            </select>
                            {rule.operator !== 'exists' && (
                              <input
                                aria-label="مقدار شرط"
                                className={`${inputClass} ltr text-right font-mono`}
                                value={
                                  Array.isArray(rule.value)
                                    ? rule.value.join(',')
                                    : String(rule.value ?? '')
                                }
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  let parsed: WorkflowConditionRule['value'] = raw;
                                  if (rule.operator === 'in') {
                                    parsed = raw.split(',').map((s) => s.trim()).filter(Boolean);
                                  } else if (raw === 'true') {
                                    parsed = true;
                                  } else if (raw === 'false') {
                                    parsed = false;
                                  } else if (raw !== '' && !Number.isNaN(Number(raw))) {
                                    parsed = Number(raw);
                                  }
                                  updateSelectedNode({
                                    config: {
                                      ...selectedNode.config,
                                      conditions: {
                                        ...selectedNode.config.conditions,
                                        logic: {
                                          ...selectedNode.config.conditions.logic,
                                          rules: selectedNode.config.conditions.logic.rules.map((r) =>
                                            r.id === rule.id ? { ...r, value: parsed } : r
                                          ),
                                        },
                                      },
                                    },
                                  });
                                }}
                              />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<Plus className="w-3.5 h-3.5" />}
                      onClick={() => {
                        const newRule: WorkflowConditionRule = {
                          id: `rule-${Date.now().toString(36)}`,
                          field: 'prospect.fit_score',
                          operator: 'gte',
                          value: 75,
                        };
                        updateSelectedNode({
                          config: {
                            ...selectedNode.config,
                            conditions: {
                              ...selectedNode.config.conditions,
                              logic: {
                                ...selectedNode.config.conditions.logic,
                                rules: [...selectedNode.config.conditions.logic.rules, newRule],
                              },
                            },
                          },
                        });
                      }}
                    >
                      افزودن قاعده شرطی
                    </Button>

                    {selectedNode.type === 'qualification' && (
                      <FormField label={`حد نصاب امتیاز: ${selectedNode.config.conditions.threshold ?? 75}`}>
                        <input
                          type="range"
                          min={30}
                          max={95}
                          value={selectedNode.config.conditions.threshold ?? 75}
                          onChange={(e) =>
                            updateSelectedNode({
                              config: {
                                ...selectedNode.config,
                                conditions: {
                                  ...selectedNode.config.conditions,
                                  threshold: Number(e.target.value),
                                },
                              },
                            })
                          }
                          className="w-full accent-blue-500"
                        />
                      </FormField>
                    )}
                  </div>
                )}

                {configTab === 'outputs' && (
                  <FormField
                    label="ساختار خروجی مورد انتظار (JSON Schema)"
                    error={schemaError || undefined}
                  >
                    <textarea
                      rows={8}
                      className={`${inputClass} ltr text-right font-mono`}
                      value={schemaDraft}
                      onChange={(e) => {
                        const text = e.target.value;
                        setSchemaDraft(text);
                        try {
                          const parsed: unknown = JSON.parse(text);
                          const check = validateJsonSchemaObject(parsed);
                          if (!check.valid) {
                            setSchemaError(check.errors.join(' '));
                            return;
                          }
                          setSchemaError('');
                          updateSelectedNode({
                            config: {
                              ...selectedNode.config,
                              outputs: {
                                ...selectedNode.config.outputs,
                                expectedSchema: parsed as JsonSchemaObject,
                              },
                            },
                          });
                        } catch {
                          setSchemaError('فرمت JSON معتبر نیست.');
                        }
                      }}
                    />
                  </FormField>
                )}

                {configTab === 'scheduling' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <FormField label="شروع بازه">
                        <input
                          className={`${inputClass} ltr text-right font-mono`}
                          value={selectedNode.config.scheduling.windowStart}
                          onChange={(e) =>
                            updateSelectedNode({
                              config: {
                                ...selectedNode.config,
                                scheduling: { ...selectedNode.config.scheduling, windowStart: e.target.value },
                              },
                            })
                          }
                        />
                      </FormField>
                      <FormField label="پایان بازه">
                        <input
                          className={`${inputClass} ltr text-right font-mono`}
                          value={selectedNode.config.scheduling.windowEnd}
                          onChange={(e) =>
                            updateSelectedNode({
                              config: {
                                ...selectedNode.config,
                                scheduling: { ...selectedNode.config.scheduling, windowEnd: e.target.value },
                              },
                            })
                          }
                        />
                      </FormField>
                    </div>
                    <FormField label="حداکثر اجرا در روز">
                      <input
                        type="number"
                        className={`${inputClass} ltr text-right`}
                        value={selectedNode.config.scheduling.maxPerDay}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: {
                              ...selectedNode.config,
                              scheduling: { ...selectedNode.config.scheduling, maxPerDay: Number(e.target.value) },
                            },
                          })
                        }
                      />
                    </FormField>
                    <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedNode.config.scheduling.requireApproval}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: {
                              ...selectedNode.config,
                              scheduling: { ...selectedNode.config.scheduling, requireApproval: e.target.checked },
                            },
                          })
                        }
                        className="accent-blue-500"
                      />
                      <span>نیاز به تأیید انسانی قبل از اجرا</span>
                    </label>
                  </div>
                )}

                {configTab === 'errors' && (
                  <div className="space-y-3">
                    <FormField label="رفتار هنگام خطا">
                      <select
                        className={selectClass}
                        value={selectedNode.config.errorHandling.onFailure}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: {
                              ...selectedNode.config,
                              errorHandling: {
                                ...selectedNode.config.errorHandling,
                                onFailure: e.target.value as 'retry' | 'pause_for_review' | 'skip' | 'route_error',
                              },
                            },
                          })
                        }
                      >
                        <option value="pause_for_review">توقف و ارجاع به بررسی انسانی</option>
                        <option value="retry">تلاش مجدد خودکار</option>
                        <option value="skip">عبور از گره (Skip)</option>
                        <option value="route_error">هدایت به مسیر خطا</option>
                      </select>
                    </FormField>
                    <FormField label="توضیح مسیر مدیریت خطا">
                      <textarea
                        rows={3}
                        className={inputClass}
                        value={selectedNode.config.errorHandling.fallbackNotes}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: {
                              ...selectedNode.config,
                              errorHandling: {
                                ...selectedNode.config.errorHandling,
                                fallbackNotes: e.target.value,
                              },
                            },
                          })
                        }
                      />
                    </FormField>
                  </div>
                )}
              </div>
            </>
          )}
          </aside>
        )}
      </div>

      {/* Simulated Execution Trace Log */}
      {activeExecution && (
        <section className="bg-[#121821] border border-[#1f2a38] rounded-lg overflow-hidden">
          <header className="px-4 py-3 border-b border-[#1f2a38] flex flex-wrap items-center justify-between gap-2 bg-[#0e131a]">
            <div className="text-xs font-semibold text-slate-100">
              گزارش اجرای شبیه‌سازی‌شده — مخاطب:{' '}
              {activeExecution.companyId
                ? state.companies.find((c) => c.id === activeExecution.companyId)?.name ?? 'نامشخص'
                : activeExecution.contactId
                  ? state.contacts.find((ct) => ct.id === activeExecution.contactId)?.name ?? 'نامشخص'
                  : 'نامشخص'}
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-400 tabular-nums">
              <span className="ltr font-mono text-slate-500">{activeExecution.workflowVersionId}</span>
              <span>{activeExecution.steps.length} مرحله</span>
              <StatusBadge
                label={activeExecution.status === 'completed' ? 'تکمیل شده' : 'در حال اجرا'}
                tone={activeExecution.status === 'completed' ? 'success' : 'info'}
              />
            </div>
          </header>
          <div className="divide-y divide-[#1f2a38] max-h-72 overflow-y-auto">
            {activeExecution.steps.map((step, i) => (
              <div key={`${step.nodeId}-${i}`} className="p-3.5 text-xs grid grid-cols-1 lg:grid-cols-12 gap-3">
                <div className="lg:col-span-3">
                  <div className="font-semibold text-slate-100">{i + 1}. {step.nodeLabel}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">{formatDateTimeFa(step.startedAt)}</div>
                  <div className="mt-1">
                    <StatusBadge
                      label={step.status === 'needs_approval' ? 'نیازمند تأیید' : 'تکمیل'}
                      tone={step.status === 'needs_approval' ? 'warning' : 'success'}
                    />
                  </div>
                </div>
                <div className="lg:col-span-5 space-y-1">
                  <div className="text-slate-300 leading-relaxed">{step.reasoningSummary}</div>
                  <div className="text-[11px] text-slate-500 ltr text-right font-mono">{step.inputSnapshot}</div>
                  {step.selectedBranch && (
                    <div className="text-[11px] text-emerald-400">شاخه انتخاب‌شده: {step.selectedBranch}</div>
                  )}
                </div>
                <pre className="lg:col-span-4 bg-[#0b0f14] border border-[#1f2a38] rounded p-2 text-[10px] ltr font-mono text-sky-300 overflow-x-auto">
                  {step.outputJson}
                </pre>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
