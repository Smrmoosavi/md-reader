# MD Reader for VS Code

پیش‌نمایش مارک‌داون با پشتیبانی درست از فارسی و راست‌به‌چپ، به‌همراه دستوری برای باز کردن فایل در برنامهٔ دسکتاپ MD Reader.

## امکانات

- **پیش‌نمایش RTL‑آگاه**: جهت صفحه از خود سند تشخیص داده می‌شود (`Auto`)، و با چیپ گوشهٔ صفحه یا دستور `MD Reader: Cycle Preview Direction` بین `Auto`/`RTL`/`LTR` می‌چرخد.
- رنگ‌ها، قلم تک‌عرض کد و پس‌زمینه از تم فعال VS Code می‌آیند، پس در تم روشن و تیره یکسان خوانا است.
- رندر با موتور Markdown خود VS Code انجام می‌شود (همان GFM، جدول، لینک و بلوک کد)، بدون هیچ وابستگی اضافه.
- صفحه با تایپ زنده به‌روز می‌شود و جای اسکرول حفظ می‌ماند.
- تصاویر با مسیر نسبی (کنار فایل یا در پوشهٔ کاری) در پیش‌نمایش نمایش داده می‌شوند.
- **Open in MD Reader**: فایل جاری را در برنامهٔ دسکتاپ باز می‌کند.

## دستورها

| دستور | میان‌بر | کار |
|---|---|---|
| `MD Reader: Open Preview` | `Ctrl + Alt + M` | پیش‌نمایش فایل Markdown فعال |
| `MD Reader: Open in MD Reader` | — | باز کردن فایل در اپ دسکتاپ |
| `MD Reader: Cycle Preview Direction` | — | چرخش جهت پیش‌نمایش |

## تنظیمات

| کلید | پیش‌فرض | توضیح |
|---|---|---|
| `mdreader.direction` | `auto` | جهت پیش‌فرض پیش‌نمایش |
| `mdreader.fontFamily` | `Vazirmatn, "Segoe UI", Tahoma, …` | قلم متن پیش‌نمایش |
| `mdreader.executablePath` | خالی | مسیر برنامه برای دستور «Open in MD Reader»؛ اگر خالی باشد، مسیر پیش‌فرض نصب پیدا می‌شود |

## نصب

```bash
code --install-extension mdreader-0.1.1.vsix
```

یا در VS Code: پنل Extensions → منوی `…` → **Install from VSIX…**

اگر `mdreader.executablePath` خالی باشد، افزونه این مسیرها را به ترتیب امتحان می‌کند:

- ویندوز: `%LOCALAPPDATA%\Programs\MdReader\MdReader.exe`، سپس `%ProgramFiles%\MdReader\MdReader.exe`
- مک: `/Applications/MdReader.app` و `~/Applications/MdReader.app`
- لینوکس: `/opt/mdreader/MdReader`، `/usr/bin/mdreader`، `~/.local/bin/MdReader`
