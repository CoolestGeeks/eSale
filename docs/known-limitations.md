# Known Limitations

- این نسخه یک **پروتوتایپ تعاملی سمت مرورگر (Frontend Only)** است و به هیچ سرور، VoIP، WhatsApp، Telegram، ایمیل یا سرویس استخراج واقعی متصل نیست.
- تمام داده‌ها در `localStorage` مرورگر ذخیره می‌شوند و بین دستگاه‌ها همگام نمی‌گردند.
- اجرای AI Agents و Workflow Execution Simulator بر پایه منطق شبیه‌سازی‌شده قطعی (deterministic) انجام می‌شود.
- برای استقرار عملیاتی، لایه سرویس `src/state/store.tsx` باید به API واقعی سمت سرور و پایگاه داده مرکزی متصل شود.
