# سيرفر واتساب مجاني (Baileys + Render)

بديل مجاني بالكامل لخدمة UltraMsg، يعمل من خلال رقم واتساب عادي عبر واتساب ويب.

## 1) رفع الكود إلى GitHub
أنشئ مستودع (repo) جديد وارفع فيه محتوى هذا المجلد (`baileys-server`) كاملاً.

## 2) إنشاء خدمة على Render
1. سجّل دخول إلى https://render.com
2. New + → Web Service
3. اربط مستودع GitHub الذي رفعت إليه الكود
4. الإعدادات:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
5. أضف متغير بيئة (Environment Variable):
   - `API_KEY` = أي نص سري تختاره (مثال: `my-secret-key-2026`)
     - استخدم نفس القيمة في ملف `includes/whatsapp.php` بمشروع PHP.

## 3) الربط الأول (QR Code)
بعد نجاح النشر (Deploy)، افتح:

```
https://your-bot.onrender.com/qr
```

امسح الرمز برقم واتساب النظام (الإعدادات ← الأجهزة المرتبطة ← ربط جهاز).
بعدها سيبقى الرقم متصلاً تلقائيًا (الجلسة تُحفظ في مجلد `auth_info`).

> ⚠️ ملاحظة هامة بخصوص Render المجاني: القرص (disk) في الخطة المجانية غير دائم،
> فقد يُطلب منك إعادة مسح QR بعد إعادة تشغيل الخدمة (إذا توقفت لفترة طويلة جدًا
> أو أعاد Render نشرها من الصفر). لحل هذا نهائيًا لاحقًا يمكن إضافة Render Disk
> (مدفوع بسعر رمزي) أو الانتقال إلى VPS.

## 4) صفحة حالة الاتصال
```
https://your-bot.onrender.com/
```
تعرض 🟢 Connected أو 🔴 Disconnected.

## 5) إرسال رسالة (الاستخدام من PHP)
```
POST https://your-bot.onrender.com/send
Content-Type: application/json

{
  "phone": "201021951562",
  "message": "تم تسجيل مقبوض جديد",
  "apiKey": "my-secret-key-2026"
}
```

الرد عند النجاح:
```json
{ "success": true, "to": "201021951562@s.whatsapp.net" }
```

## 6) تنبيه الـ Sleep في الخطة المجانية
خدمات Render المجانية تدخل وضع Sleep بعد فترة من عدم الاستخدام، فتستغرق أول رسالة
بعد التوقف من 20 إلى 40 ثانية حتى يستيقظ الخادم. يمكنك تقليل هذا عبر استخدام خدمة
مجانية مثل UptimeRobot لاستدعاء `/health` كل بضع دقائق.

## التشغيل محليًا (اختياري للتجربة قبل الرفع)
```bash
npm install
npm start
```
