# Workflow Builder

ویرایشگر بصری در `src/components/workflow/WorkflowCanvas.tsx` با `@xyflow/react` پیاده‌سازی شده است:
- **۱۱ نوع گره**: `start`, `discovery`, `research`, `qualification`, `human_review`, `ai_agent`, `communication`, `wait`, `condition`, `sales_handoff`, `end`.
- **۸ تب پیکربندی گره**: عمومی، دستورات (با رجیستری متغیرهای معتبر و اعتبارسنجی لحظه‌ای)، ورودی‌ها، ابزارها، شروط، خروجی، زمان‌بندی، خطا.
- **نوار ابزار**: Undo / Redo، اعتبارسنجی، انتخاب مخاطب نمونه، اجرای آزمایشی مرحله‌به‌مرحله، ذخیره (افزایش نسخه)، فعال‌سازی / توقف.
- **گره شرطی**: دارای دو خروجی مستقل `true` (سبز) و `false` (قرمز).
