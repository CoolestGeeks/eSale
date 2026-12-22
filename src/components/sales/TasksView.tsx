import React, { useMemo, useState } from 'react';
import { CheckSquare, Plus, Trash2 } from 'lucide-react';
import type { TaskItem } from '../../domain/models';
import { useSalesEngine } from '../../state/store';
import {
  Button,
  EmptyState,
  FormField,
  IconButton,
  Modal,
  SegmentedControl,
  StatusBadge,
  Surface,
  inputClass,
  selectClass,
} from '../ui/Primitives';

export function TasksView() {
  const { state, createTask, updateTaskStatus, deleteTask, navigate } = useSalesEngine();
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('open');
  const [createOpen, setCreateOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskItem['priority']>('medium');
  const [type, setType] = useState<TaskItem['type']>('follow_up');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));

  const filtered = useMemo(() => {
    return state.tasks.filter((t) => {
      if (filter === 'open') return t.status !== 'done';
      if (filter === 'done') return t.status === 'done';
      return true;
    });
  }, [state.tasks, filter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    createTask({
      title: title.trim(),
      description: description.trim(),
      type,
      priority,
      dueDate,
      status: 'todo',
      assignedUser: state.settings.ownerName,
    });
    setTitle('');
    setDescription('');
    setCreateOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">وظایف و پیگیری‌ها</h1>
          <p className="text-xs text-slate-400 mt-1">
            تماس‌های ازدست‌رفته و پاسخ‌های نیازمند پیگیری به‌صورت خودکار در این صف ایجاد می‌شوند.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <SegmentedControl
            options={[
              { id: 'open', label: 'باز' },
              { id: 'done', label: 'انجام‌شده' },
              { id: 'all', label: 'همه' },
            ]}
            value={filter}
            onChange={(v) => setFilter(v as typeof filter)}
          />
          <Button variant="primary" icon={<Plus className="w-4 h-4" />} onClick={() => setCreateOpen(true)}>
            وظیفه جدید
          </Button>
        </div>
      </div>

      <Surface noPadding>
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<CheckSquare className="w-8 h-8" />}
              title="وظیفه‌ای در این بخش نیست"
              description="تمام پیگیری‌ها تکمیل شده‌اند یا می‌توانید وظیفه جدید بسازید."
            />
          </div>
        ) : (
          <ul className="divide-y divide-[#1f2a38]">
            {filtered.map((task) => {
              const comp = state.companies.find((c) => c.id === task.companyId);
              const done = task.status === 'done';
              return (
                <li key={task.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#151c27]">
                  <div className="flex items-start gap-3 min-w-0">
                    <input
                      type="checkbox"
                      aria-label={`تکمیل ${task.title}`}
                      checked={done}
                      onChange={() => updateTaskStatus(task.id, done ? 'todo' : 'done')}
                      className="mt-1 accent-emerald-500 cursor-pointer"
                    />
                    <div className="min-w-0">
                      <div className={`text-xs font-semibold ${done ? 'line-through text-slate-500' : 'text-slate-100'}`}>
                        {task.title}
                      </div>
                      {task.description && (
                        <div className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{task.description}</div>
                      )}
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-1 flex-wrap">
                        <span>مسئول: {task.assignedUser}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums ltr">{task.dueDate}</span>
                        {comp && (
                          <>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => navigate({ page: 'prospects', selectedCompanyId: comp.id })}
                              className="text-blue-400 hover:underline cursor-pointer"
                            >
                              {comp.name}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <StatusBadge
                      label={task.type === 'missed_call' ? 'تماس ازدست‌رفته' : task.priority === 'high' ? 'اولویت بالا' : task.priority === 'medium' ? 'متوسط' : 'عادی'}
                      tone={task.type === 'missed_call' || task.priority === 'high' ? 'error' : task.priority === 'medium' ? 'warning' : 'neutral'}
                    />
                    <IconButton label={`حذف ${task.title}`} tone="danger" onClick={() => deleteTask(task.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Surface>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="ثبت وظیفه پیگیری جدید">
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField label="عنوان وظیفه" required>
            <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: ارسال پیش‌فاکتور اصلاح‌شده" />
          </FormField>
          <FormField label="توضیحات">
            <textarea rows={2} className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} />
          </FormField>
          <div className="grid grid-cols-3 gap-3">
            <FormField label="نوع">
              <select className={selectClass} value={type} onChange={(e) => setType(e.target.value as TaskItem['type'])}>
                <option value="follow_up">پیگیری</option>
                <option value="call">تماس</option>
                <option value="demo">دمو</option>
                <option value="catalog">ارسال کاتالوگ</option>
                <option value="quote">پیش‌فاکتور</option>
              </select>
            </FormField>
            <FormField label="اولویت">
              <select className={selectClass} value={priority} onChange={(e) => setPriority(e.target.value as TaskItem['priority'])}>
                <option value="high">بالا</option>
                <option value="medium">متوسط</option>
                <option value="low">عادی</option>
              </select>
            </FormField>
            <FormField label="سررسید">
              <input type="date" className={`${inputClass} ltr`} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[#1f2a38]">
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>انصراف</Button>
            <Button type="submit" variant="primary">ثبت وظیفه</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
