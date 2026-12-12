"use strict";
/* RAMZ — نظام اللغتين (عربي / إنجليزي)، تنسيق الأرقام والتواريخ،
   وترجمة رسائل محرك الفحص عند العرض. */
(function (G) {
  const KEY = "ramz.lang";
  const D = {
    ar: {
      "meta.title": "RAMZ · رمز — فحص جوازات السفر",
      "brand.aria": "RAMZ — الصفحة الرئيسية",
      "brand.sub": "رمز · فحص جوازات السفر",
      "nav.aria": "التنقل",
      "nav.home": "الرئيسية",
      "nav.scan": "فحص جواز",
      "nav.report": "التقرير",
      "nav.archive": "الأرشيف",
      "lang.switch": "English",
      "lang.aria": "تغيير اللغة إلى الإنجليزية",

      "home.eyebrow": "RAMZ · رمز",
      "home.title": "افحص جواز السفر في ثوانٍ،<br>وقارن البيانات المطبوعة بالـ MRZ.",
      "home.lead": "كشف التلاعب في صفحات الجوازات على جهازك: قراءة سطري الـ MRZ وكل البيانات المطبوعة ومقارنتها حقلًا بحقل، دون رفع الصورة أو حفظها.",
      "home.scan": "بدء فحص جواز",
      "home.archive": "فتح الأرشيف",
      "home.badge1": "يعمل على جهازك",
      "home.badge2": "قراءة ذكية",
      "home.badge3": "تقرير قابل للطباعة",
      "home.note": "النتيجة مؤشر اشتباه وليست حكمًا نهائيًا · الصورة لا تُرفع ولا تُحفظ.",

      "feat.mrz.t": "قراءة الـ MRZ",
      "feat.mrz.d": "موديل مخصص لخط OCR-B يقرأ السطرين ويصحّح أخطاء القراءة المحتملة.",
      "feat.viz.t": "مقارنة بالمطبوع",
      "feat.viz.d": "يقرأ كل البيانات الظاهرة في الصفحة — الاسم، الرقم، التواريخ، الجنس، الجنسية، الرقم الشخصي وغيرها — ويقارنها بالـ MRZ.",
      "feat.score.t": "درجة اشتباه",
      "feat.score.d": "أكثر من 20 فحصًا وفق ICAO Doc 9303، ودرجة من 100 بأوزان حسب الخطورة.",
      "feat.arch.t": "أرشيف على الجهاز",
      "feat.arch.d": "احفظ الفحوصات وارجع إلى أي تقرير في أي وقت — دون صور ودون خادم.",

      "stats.title": "القياس على بيانات مولّدة",
      "stats.desc": "قياس آلي على جوازات مولّدة بأرقام تحقق صحيحة، مع أنواع تلاعب مختلفة.",
      "stats.loading": "جارٍ التحميل…",
      "stats.empty": "لا توجد أرقام متاحة.",
      "stats.error": "تعذّر تحميل الأرقام.",
      "stats.clean": "جواز سليم",
      "stats.fp": "إنذارات كاذبة",
      "stats.samples": "عينة تلاعب لكل نوع",

      "acc.title": "دقة قراءة الصور",
      "acc.desc": "قياس على صور بخط OCR-B وظروف تصوير واقعية.",
      "acc.row1": "دقة قراءة الحروف",
      "acc.row2": "جوازات سليمة لم تُصنَّف «مشبوهة»",
      "acc.row3": "جوازات مزوّرة مصوَّرة تم كشفها",
      "acc.note": "تُعاد قراءة أي اختلاف قبل احتسابه.",

      "scan.eyebrow": "الفحص",
      "scan.title": "فحص جواز جديد",
      "scan.lead": "صوّر صفحة البيانات كاملة، أو اكتب سطري الـ MRZ يدويًا. يعمل الفحص على جهازك بالكامل.",
      "scan.tabImage": "صورة الجواز",
      "scan.tabText": "كتابة السطرين",
      "scan.dropTitle": "صوّر صفحة البيانات أو اختر صورة من جهازك",
      "scan.dropHint": "اجعل الصفحة كاملة وواضحة ومستقيمة — يقرأ النظام السطرين السفليين وكل البيانات المطبوعة أعلاهما. على الحاسوب يمكنك سحب الصورة إلى هنا.",
      "scan.camera": "التصوير بالكاميرا",
      "scan.file": "اختيار صورة",
      "scan.previewAlt": "صورة الجواز",
      "scan.editor": "سطور الـ MRZ",
      "scan.line1": "السطر الأول",
      "scan.line2": "السطر الثاني",
      "scan.placeholder1": "P<EGYHASSAN<<AHMED<<<<<<<<<<<<<<<<<<<<<<<<<<",
      "scan.placeholder2": "A123456784EGY9001014M3001018<<<<<<<<<<<<02",
      "scan.go": "فحص",
      "scan.busy": "جارٍ الفحص…",
      "scan.privacy": "تُقرأ الصورة على جهازك ولا تُرفع ولا تُحفظ.",

      "status.preparing": "جارٍ تجهيز موديل قراءة حروف الجوازات… (المرة الأولى فقط تستغرق ثوانٍ)",
      "status.progress": "جارٍ قراءة الحروف… {p}%",
      "status.noMrz": "لم يُعثر على سطري الـ MRZ في الصورة. قرّب الكاميرا من السطرين السفليين واجعلهما مستقيمين، أو اكتبهما يدويًا أدناه.",
      "status.unclearHint": "الصورة غير واضحة بدرجة كافية — قد تتأثر النتيجة. أعد التصوير بإضاءة أفضل مع استقامة السطرين وقربهما.",
      "status.fallbackHint": "الخط في الصورة ليس خط الجوازات المعتاد (OCR-B)، فقُرئ بطريقة عامة — راجع السطرين.",
      "status.lowHint": "قراءة {n} حرفًا غير مؤكدة — راجع السطرين إن أردت.",
      "status.read": "تمت قراءة السطرين. جارٍ إكمال الفحص…",
      "status.viz": "جارٍ قراءة البيانات المطبوعة من الصفحة ومقارنتها بالـ MRZ…",
      "status.done": "اكتمل الفحص — راجع التقرير.",
      "status.vizFail": "تمت قراءة الـ MRZ، لكن تعذّرت قراءة البيانات المطبوعة من الصورة. النتيجة مبنية على الـ MRZ فقط.",
      "status.readStep": "جارٍ قراءة الحروف… (قراءة {n})",
      "status.findMrz": "جارٍ تحديد مكان السطرين في الصورة…",
      "status.retryMethod": "جارٍ تجربة طريقة قراءة أخرى…",
      "status.vizScan": "جارٍ تحديد عناوين الحقول المطبوعة في الصفحة…",
      "status.vizRetry": "جارٍ تجربة قراءة أوضح للصفحة…",
      "status.vizVerify": "جارٍ تأكيد الاختلاف بقراءة ثانية…",
      "status.vizProgress": "جارٍ قراءة البيانات المطبوعة… {p}%",
      "status.vizDone": "اكتملت قراءة البيانات المطبوعة.",

      "sample.more": "عينات جديدة",
      "sample.icao": "عينة ICAO الرسمية (Doc 9303)",
      "sample.clean": "جواز وهمي سليم",
      "sample.tampered": "متلاعب فيه: {kind}",
      "tamper.dob_digit": "تغيير رقم في تاريخ الميلاد",
      "tamper.expiry_digit": "تغيير رقم في تاريخ الانتهاء (تمديد الصلاحية)",
      "tamper.passport_digit": "تغيير رقم في رقم الجواز",
      "tamper.recompute": "تزوير محترف: تغيير الميلاد وإعادة حساب أرقام التحقق",
      "stat.name_char": "تغيير حرف في الاسم",
      "stat.nationality": "تغيير الجنسية",
      "stat.check_digit": "تغيير رقم تحقق فقط",
      "stat.recompute": "تغيير الميلاد مع إعادة حساب أرقام التحقق",

      "alert.empty": "اكتب السطرين أولًا أو صوّر الجواز.",
      "alert.scanError": "حدثت مشكلة أثناء الفحص: {msg}",
      "alert.saveError": "تعذّر الحفظ في الأرشيف — قد تكون مساحة المتصفح ممتلئة.",
      "alert.samples": "تعذّر إنشاء العينات.",
      "alert.badImage": "الصورة غير قابلة للقراءة — جرّب صورة أخرى.",

      "result.eyebrow": "النتيجة",
      "result.title": "تقرير الفحص",
      "result.emptyTitle": "لا يوجد تقرير بعد",
      "result.emptyText": "ابدأ بفحص صورة جواز أو اكتب سطري الـ MRZ، وسيظهر التقرير هنا.",
      "result.emptyCta": "بدء فحص",
      "report.mrz": "الـ MRZ بعد الفحص",
      "report.imageTitle": "الصفحة المفحوصة",
      "report.imageAlt": "صورة صفحة الجواز المفحوصة",
      "report.imageDiff": "اختلاف يستحق المراجعة",
      "report.imageRead": "احتمال خطأ قراءة",
      "report.imageMrz": "منطقة الـ MRZ",
      "report.imageHelpDiff": "المربّعات تحدّد المواضع التي ظهر فيها اختلاف بين المطبوع والـ MRZ. راجعها يدويًا قبل أي حكم.",
      "report.imageHelpRead": "المربّعات الكهرمانية تُشير إلى احتمال خطأ قراءة، وليست اتهامًا.",
      "report.imageHelpOk": "لم يظهر اختلاف على البيانات المطبوعة في هذه الصورة.",
      "report.fields": "البيانات المقروءة من الـ MRZ",
      "report.checks": "الفحوصات ({n})",
      "report.fail": "فشل",
      "report.read": "غالبًا خطأ قراءة",
      "report.warn": "ملاحظة",
      "report.fixes": "تم تصحيح {n} حرفًا من القراءة تلقائيًا: {list}",
      "report.score": "نسبة الاشتباه {score}٪ · {pass} فحصًا ناجحًا من {total}",
      "report.expected": "المتوقع",
      "report.found": "الموجود",
      "report.save": "حفظ في الأرشيف",
      "report.saved": "محفوظ في الأرشيف",
      "report.pdf": "حفظ التقرير PDF",
      "report.json": "تنزيل JSON",
      "report.new": "فحص جديد",
      "report.archived": "تقرير محفوظ من الأرشيف — {date}",
      "report.disclaimer": "النتيجة مؤشر اشتباه مبني على فحص الـ MRZ والبيانات المطبوعة، وليست حكمًا قانونيًا نهائيًا.",
      "report.savedToast": "تم الحفظ في الأرشيف",
      "report.deletedToast": "تم الحذف من الأرشيف",
      "report.clearedToast": "تم مسح الأرشيف",
      "report.unclearTitle": "الصورة غير واضحة — لا حكم",
      "report.unclearText": "الحروف المقروءة غير منطقية ({n} عناصر أساسية مثل نوع الوثيقة أو كود الدولة أو التواريخ)، وهذا يعني أن القراءة خاطئة وليس أن الجواز مزوّر.",
      "report.unclearTip": "جرّب: صوّر الصفحة كاملة والجواز مفتوح ومستقيم، في إضاءة جيدة ودون انعكاسات. أو اكتب السطرين يدويًا في صفحة الفحص.",
      "report.retry": "إعادة المحاولة",

      "level.clean": "سليم",
      "level.notice": "تنبيه",
      "level.suspicious": "مشبوه",
      "level.high": "عالي الاشتباه",

      "field.passport_no": "رقم الجواز",
      "field.dob": "تاريخ الميلاد",
      "field.expiry": "تاريخ الانتهاء",
      "field.sex": "النوع",
      "field.surname": "الاسم الأخير",
      "field.given_names": "الأسماء",
      "field.nationality": "الجنسية",
      "field.issuer": "الدولة المُصدِرة",
      "field.personal_no": "الرقم الشخصي",
      "field.place_of_birth": "مكان الميلاد",
      "field.date_of_issue": "تاريخ الإصدار",
      "field.authority": "جهة الإصدار",
      "field.country_of_birth": "بلد الميلاد",
      "sex.M": "ذكر",
      "sex.F": "أنثى",
      "sex.X": "غير محدد",

      "summary.allPass": "كل الفحوصات ناجحة.",
      "summary.warns": "توجد {n} ملاحظة بسيطة.",
      "summary.fails": "{n} فحصًا فاشلًا",
      "summary.reads": "{n} قراءة مشكوك فيها (راجع الحروف الملوّنة)",
      "summary.has": "توجد {parts}",
      "summary.join": " و",
      "summary.listSep": "، ",

      "viz.title": "مقارنة البيانات المطبوعة بالـ MRZ",
      "viz.bad": "يوجد {n} اختلاف بين البيانات المطبوعة والـ MRZ — مؤشر قوي على تلاعب في الصفحة.",
      "viz.warn": "يوجد {n} اختلاف محتمل عند حروف ضعيفة القراءة — راجع الحروف الملوّنة قبل أي حكم.",
      "viz.ok": "كل البيانات المطبوعة المقروءة مطابقة للـ MRZ.",
      "viz.overall": "البيانات المطبوعة المقروءة مطابقة للـ MRZ، لكن الـ MRZ نفسه يحتوي فحوصات فاشلة — راجع التقرير أدناه.",
      "viz.skipped": "استُبعد من المقارنة: {list} — لأن قيمة الـ MRZ نفسها غير صالحة، فلا يمكن إجراء مقارنة.",
      "viz.colField": "الحقل",
      "viz.colMrz": "الـ MRZ",
      "viz.colPrinted": "المطبوع في الصفحة",
      "viz.colResult": "النتيجة",
      "viz.match": "مطابق",
      "viz.mismatch": "مختلف",
      "viz.read_error": "ممكن خطأ قراءة",
      "viz.unsure": "غير مؤكد",
      "viz.notfound": "غير مقروء",
      "viz.conf": "ثقة القراءة {n}%",
      "viz.help": "تقرأ المقارنة عناوين الحقول المطبوعة (Surname / Date of birth / Passport No. …) وتأخذ القيمة المجاورة، ويُعاد تأكيد أي اختلاف بقراءة ثانية للمكان نفسه قبل احتسابه. إذا ظهر حقل «غير مقروء» فمعناه أن الصورة غير واضحة بدرجة كافية — وليس دليل تلاعب.",
      "viz.raw": "نص الصفحة المقروء ({n} سطر)",
      "viz.extraTitle": "بيانات مطبوعة إضافية",
      "viz.extraHelp": "حقول ظاهرة في الصفحة وليست جزءًا من الـ MRZ. تُفحص منطقيًا (صحة التاريخ، ترتيب الإصدار والانتهاء، تكرار القيم) وتُعرض للمراجعة دون حكم نهائي.",
      "viz.noteCdFail": "رقم تحقق الـ MRZ للحقل نفسه فاشل — قد يكون الاختلاف خطأ قراءة",
      "viz.noteCorrected": "القراءة الأولى كانت خاطئة، والتأكيد طابق الـ MRZ",
      "viz.noteElsewhere": "القيمة الصحيحة ظهرت في مكان آخر في الصفحة",
      "viz.noteConflict": "القيمتان المقروءتان متطابقتان بعد التأكيد",
      "viz.checkMismatch": "البيانات المطبوعة مختلفة عن الـ MRZ — {field}",
      "viz.checkRead": "اختلاف بين المطبوع والـ MRZ في {field} — قد يكون خطأ في قراءة الـ MRZ؛ راجع الحرف",
      "viz.suggest": "راجع الصفحة: اختلاف المطبوع عن الـ MRZ مؤشر قوي على تلاعب — لكن تأكد أولًا من وضوح الصورة.",
      "viz.conflictMsg": "قيمتان مختلفتان للحقل نفسه في الصفحة — {field}",
      "viz.conflictSugg": "تكرار الحقل بقيمتين مختلفتين قد يكون تعديلًا فوق الطباعة الأصلية — راجع الصفحة بالعين.",
      "viz.issueInvalid": "تاريخ الإصدار المطبوع غير صالح — {value}",
      "viz.issueFuture": "تاريخ الإصدار المطبوع في المستقبل — {value}",
      "viz.issueAfterExpiry": "تاريخ الإصدار المطبوع لاحق لتاريخ الانتهاء — {value}",
      "viz.issueCheckSugg": "راجع تاريخ الإصدار في الصفحة؛ تاريخ غير منطقي قد يكون تعديلًا.",
      "viz.issueWarn": "توجد ملاحظات على بيانات مطبوعة إضافية — راجع الفحوصات أدناه.",
      "viz.statusValid": "سليم",
      "viz.statusInvalid": "غير صالح",
      "viz.statusInfo": "للعلم",

      "archive.eyebrow": "الأرشيف",
      "archive.title": "الجوازات المفحوصة",
      "archive.lead": "محفوظة على جهازك فقط — بيانات الفحص دون صور.",
      "archive.clear": "مسح الكل",
      "archive.search": "ابحث بالاسم أو رقم الجواز…",
      "archive.count": "{n} فحص محفوظ",
      "archive.emptyTitle": "الأرشيف فارغ",
      "archive.emptyText": "بعد أول فحص، اضغط «حفظ في الأرشيف» وستجد التقرير هنا.",
      "archive.emptyCta": "فحص جواز",
      "archive.noResultsTitle": "لا توجد نتائج",
      "archive.noResultsText": "جرّب البحث باسم آخر أو رقم جواز مختلف.",
      "archive.passport": "جواز",
      "archive.risk": "اشتباه",
      "archive.open": "فتح التقرير",
      "archive.delete": "حذف",
      "archive.noname": "بدون اسم",
      "archive.vizAlert": "{n} اختلاف بين المطبوع والـ MRZ",
      "archive.confirmDelete": "حذف هذا التقرير من الأرشيف؟",
      "archive.confirmClear": "هل أنت متأكد من مسح كل الأرشيف؟ لا يمكن التراجع.",

      "footer.text": "RAMZ · رمز — تُقرأ الصورة على جهازك ولا تُحفظ · النتيجة مؤشر اشتباه وليست حكمًا قانونيًا"
    },
    en: {
      "meta.title": "RAMZ — Passport Inspection",
      "brand.aria": "RAMZ — Home",
      "brand.sub": "Passport inspection",
      "nav.aria": "Navigation",
      "nav.home": "Home",
      "nav.scan": "Scan",
      "nav.report": "Report",
      "nav.archive": "Archive",
      "lang.switch": "العربية",
      "lang.aria": "Switch language to Arabic",

      "home.eyebrow": "RAMZ",
      "home.title": "Inspect a passport in seconds,<br>and compare printed data with the MRZ.",
      "home.lead": "Detect tampering in passport data pages on your device: read both MRZ lines and all printed data, then compare every field — without uploading or storing the image.",
      "home.scan": "Start inspection",
      "home.archive": "Open archive",
      "home.badge1": "Runs on your device",
      "home.badge2": "Smart recognition",
      "home.badge3": "Printable report",
      "home.note": "The result is a risk indicator, not a final verdict · The image is never uploaded or stored.",

      "feat.mrz.t": "MRZ reading",
      "feat.mrz.d": "A dedicated OCR-B model reads both lines and corrects likely recognition errors.",
      "feat.viz.t": "Printed-data comparison",
      "feat.viz.d": "Reads all visible page data — name, number, dates, sex, nationality, personal number and more — and compares it with the MRZ.",
      "feat.score.t": "Risk score",
      "feat.score.d": "More than 20 checks aligned with ICAO Doc 9303, with a 0–100 score weighted by severity.",
      "feat.arch.t": "On-device archive",
      "feat.arch.d": "Save inspections and reopen any report at any time — no images, no server.",

      "stats.title": "Evaluation on generated data",
      "stats.desc": "Automated evaluation on synthetic passports with valid check digits across tamper types.",
      "stats.loading": "Loading…",
      "stats.empty": "No figures available.",
      "stats.error": "Could not load the figures.",
      "stats.clean": "Clean passports",
      "stats.fp": "False positives",
      "stats.samples": "Tampered samples per type",

      "acc.title": "Image recognition accuracy",
      "acc.desc": "Measured on OCR-B images under realistic capture conditions.",
      "acc.row1": "Character recognition accuracy",
      "acc.row2": "Clean passports not flagged",
      "acc.row3": "Photographed forgeries detected",
      "acc.note": "Any difference is re-read before scoring.",

      "scan.eyebrow": "Inspection",
      "scan.title": "Scan a new passport",
      "scan.lead": "Photograph the full data page, or type the two MRZ lines manually. Everything runs on your device.",
      "scan.tabImage": "Passport image",
      "scan.tabText": "Type the lines",
      "scan.dropTitle": "Photograph the data page or choose an image",
      "scan.dropHint": "Keep the whole page clear and straight — the system reads the two bottom lines and all printed data above them. On a computer you can drag the image here.",
      "scan.camera": "Take a photo",
      "scan.file": "Choose an image",
      "scan.previewAlt": "Passport image",
      "scan.editor": "MRZ lines",
      "scan.line1": "Line 1",
      "scan.line2": "Line 2",
      "scan.placeholder1": "P<EGYHASSAN<<AHMED<<<<<<<<<<<<<<<<<<<<<<<<<<",
      "scan.placeholder2": "A123456784EGY9001014M3001018<<<<<<<<<<<<02",
      "scan.go": "Inspect",
      "scan.busy": "Inspecting…",
      "scan.privacy": "The image is read on your device; it is never uploaded or stored.",

      "status.preparing": "Preparing the passport-font model… (first run only takes a few seconds)",
      "status.progress": "Reading characters… {p}%",
      "status.noMrz": "The two MRZ lines were not found. Move the camera closer to the bottom lines and keep them straight, or type them below.",
      "status.unclearHint": "The image is not clear enough — the result may be affected. Retake it with better lighting and the lines straight and close.",
      "status.fallbackHint": "The image font is not the usual passport OCR-B, so it was read generically — review the two lines.",
      "status.lowHint": "The reading of {n} characters is uncertain — review the lines if you wish.",
      "status.read": "Both lines were read. Completing the inspection…",
      "status.viz": "Reading the printed data from the page and comparing it with the MRZ…",
      "status.done": "Inspection complete — review the report.",
      "status.vizFail": "The MRZ was read, but the printed data could not be read from the image. The result is based on the MRZ only.",
      "status.readStep": "Reading characters… (pass {n})",
      "status.findMrz": "Locating the MRZ lines in the image…",
      "status.retryMethod": "Trying another reading method…",
      "status.vizScan": "Locating printed field labels on the page…",
      "status.vizRetry": "Trying a clearer page reading…",
      "status.vizVerify": "Confirming the difference with a second read…",
      "status.vizProgress": "Reading printed data… {p}%",
      "status.vizDone": "Printed-data reading complete.",

      "sample.more": "New samples",
      "sample.icao": "Official ICAO sample (Doc 9303)",
      "sample.clean": "Synthetic clean passport",
      "sample.tampered": "Tampered: {kind}",
      "tamper.dob_digit": "Changed a digit in the date of birth",
      "tamper.expiry_digit": "Changed a digit in the expiry date (validity extension)",
      "tamper.passport_digit": "Changed a digit in the passport number",
      "tamper.recompute": "Professional forgery: changed birth date and recomputed check digits",
      "stat.name_char": "Changed a character in the name",
      "stat.nationality": "Changed the nationality",
      "stat.check_digit": "Changed a check digit only",
      "stat.recompute": "Changed birth date with all check digits recomputed",

      "alert.empty": "Type the two lines first, or photograph the passport.",
      "alert.scanError": "Inspection failed: {msg}",
      "alert.saveError": "Could not save to the archive — browser storage may be full.",
      "alert.samples": "Could not generate the samples.",
      "alert.badImage": "The image cannot be read — try another image.",

      "result.eyebrow": "Result",
      "result.title": "Inspection report",
      "result.emptyTitle": "No report yet",
      "result.emptyText": "Start by scanning a passport image or typing the two MRZ lines, and the report will appear here.",
      "result.emptyCta": "Start inspection",
      "report.mrz": "MRZ after inspection",
      "report.imageTitle": "Inspected page",
      "report.imageAlt": "Inspected passport page image",
      "report.imageDiff": "Difference to review",
      "report.imageRead": "Possible reading error",
      "report.imageMrz": "MRZ area",
      "report.imageHelpDiff": "The boxes mark where the printed data differs from the MRZ. Review them manually before any conclusion.",
      "report.imageHelpRead": "Amber boxes indicate a possible reading error, not an accusation.",
      "report.imageHelpOk": "No printed-data difference was detected in this image.",
      "report.fields": "Data read from the MRZ",
      "report.checks": "Checks ({n})",
      "report.fail": "Failed",
      "report.read": "Likely reading error",
      "report.warn": "Notice",
      "report.fixes": "Automatically corrected {n} characters: {list}",
      "report.score": "Risk score {score}% · {pass} checks passed of {total}",
      "report.expected": "Expected",
      "report.found": "Found",
      "report.save": "Save to archive",
      "report.saved": "Saved to archive",
      "report.pdf": "Save report as PDF",
      "report.json": "Download JSON",
      "report.new": "New inspection",
      "report.archived": "Archived report — {date}",
      "report.disclaimer": "The result is a risk indicator based on the MRZ and printed-data inspection, not a final legal verdict.",
      "report.savedToast": "Saved to the archive",
      "report.deletedToast": "Deleted from the archive",
      "report.clearedToast": "Archive cleared",
      "report.unclearTitle": "Image unclear — no verdict",
      "report.unclearText": "The characters read are implausible ({n} basic elements such as document type, country code or dates), which means the reading is wrong, not that the passport is forged.",
      "report.unclearTip": "Try: photograph the full page with the passport open and straight, in good light and without glare. Or type the two lines manually on the scan page.",
      "report.retry": "Try again",

      "level.clean": "Clean",
      "level.notice": "Notice",
      "level.suspicious": "Suspicious",
      "level.high": "High risk",

      "field.passport_no": "Passport number",
      "field.dob": "Date of birth",
      "field.expiry": "Date of expiry",
      "field.sex": "Sex",
      "field.surname": "Surname",
      "field.given_names": "Given names",
      "field.nationality": "Nationality",
      "field.issuer": "Issuing country",
      "field.personal_no": "Personal number",
      "field.place_of_birth": "Place of birth",
      "field.date_of_issue": "Date of issue",
      "field.authority": "Issuing authority",
      "field.country_of_birth": "Country of birth",
      "sex.M": "Male",
      "sex.F": "Female",
      "sex.X": "Unspecified",

      "summary.allPass": "All checks passed.",
      "summary.warns": "{n} minor notice(s).",
      "summary.fails": "{n} failed check(s)",
      "summary.reads": "{n} uncertain reading(s) (review the highlighted characters)",
      "summary.has": "There are {parts}",
      "summary.join": " and ",
      "summary.listSep": ", ",

      "viz.title": "Printed data vs. MRZ",
      "viz.bad": "{n} difference(s) between printed data and the MRZ — a strong indicator of page tampering.",
      "viz.warn": "{n} possible difference(s) at low-confidence characters — review the highlighted characters before any conclusion.",
      "viz.ok": "All printed data that was read matches the MRZ.",
      "viz.overall": "The printed data that was read matches the MRZ, but the MRZ itself has failed checks — review the report below.",
      "viz.skipped": "Excluded from comparison: {list} — the MRZ value itself is invalid, so no comparison is possible.",
      "viz.colField": "Field",
      "viz.colMrz": "MRZ",
      "viz.colPrinted": "Printed on page",
      "viz.colResult": "Result",
      "viz.match": "Match",
      "viz.mismatch": "Different",
      "viz.read_error": "Possible reading error",
      "viz.unsure": "Uncertain",
      "viz.notfound": "Not read",
      "viz.conf": "Reading confidence {n}%",
      "viz.help": "The comparison locates printed field labels (Surname / Date of birth / Passport No. …) and takes the adjacent value; any difference is re-confirmed with a second read of the same location before being counted. A field shown as “not read” means the image is not clear enough — not evidence of tampering.",
      "viz.raw": "Recognised page text ({n} lines)",
      "viz.extraTitle": "Additional printed data",
      "viz.extraHelp": "Fields visible on the page that are not part of the MRZ. They are checked for logic (date validity, issue/expiry order, duplicated values) and shown for review without a final verdict.",
      "viz.noteCdFail": "The MRZ check digit for this field failed — the difference may be a reading error",
      "viz.noteCorrected": "The first reading was wrong; confirmation matched the MRZ",
      "viz.noteElsewhere": "The correct value appeared elsewhere on the page",
      "viz.noteConflict": "Both readings matched after confirmation",
      "viz.checkMismatch": "Printed data differs from the MRZ — {field}",
      "viz.checkRead": "Difference between printed data and the MRZ in {field} — may be an MRZ reading error; check the character",
      "viz.suggest": "Review the page: printed-vs-MRZ differences are a strong tampering indicator — but first make sure the image is clear.",
      "viz.conflictMsg": "Two different values for the same field on the page — {field}",
      "viz.conflictSugg": "A field repeated with different values may be an overlay edit — inspect the page visually.",
      "viz.issueInvalid": "Printed date of issue is invalid — {value}",
      "viz.issueFuture": "Printed date of issue is in the future — {value}",
      "viz.issueAfterExpiry": "Printed date of issue is after the expiry date — {value}",
      "viz.issueCheckSugg": "Review the date of issue on the page; an implausible date may be an edit.",
      "viz.issueWarn": "There are notes on additional printed data — review the checks below.",
      "viz.statusValid": "Valid",
      "viz.statusInvalid": "Invalid",
      "viz.statusInfo": "Info",

      "archive.eyebrow": "Archive",
      "archive.title": "Inspected passports",
      "archive.lead": "Stored on your device only — inspection data without images.",
      "archive.clear": "Clear all",
      "archive.search": "Search by name or passport number…",
      "archive.count": "{n} saved inspection(s)",
      "archive.emptyTitle": "Archive is empty",
      "archive.emptyText": "After your first inspection, press “Save to archive” and the report will appear here.",
      "archive.emptyCta": "Scan a passport",
      "archive.noResultsTitle": "No results",
      "archive.noResultsText": "Try another name or a different passport number.",
      "archive.passport": "Passport",
      "archive.risk": "Risk",
      "archive.open": "Open report",
      "archive.delete": "Delete",
      "archive.noname": "No name",
      "archive.vizAlert": "{n} difference(s) between printed data and the MRZ",
      "archive.confirmDelete": "Delete this report from the archive?",
      "archive.confirmClear": "Clear the entire archive? This cannot be undone.",

      "footer.text": "RAMZ — the image is read on your device and never stored · The result is a risk indicator, not a legal verdict"
    }
  };
  let lang = "ar";
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "ar" || saved === "en") lang = saved;
  } catch (_) {}

  const has = (k) => Object.prototype.hasOwnProperty.call(D[lang], k);
  function t(key, params) {
    let s = has(key) ? D[lang][key] : (D.ar[key] != null ? D.ar[key] : key);
    if (params) s = String(s).replace(/\{(\w+)\}/g, (m, k) => (params[k] != null ? params[k] : m));
    return s;
  }
  const fmtNum = (n) => Number(n || 0).toLocaleString(lang === "ar" ? "ar-EG" : "en-US");
  /* نسبة الاشتباه: رقم دقيق لأقرب عُشر، وبيظهر العُشر لو موجود
     (مثلاً ٩٫٨٪) عشان أي اشتباه بسيط يبان بنسبته الحقيقية. */
  const fmtScore = (n) => {
    const v = Math.max(0, Math.min(100, Number(n) || 0));
    try {
      return v.toLocaleString(lang === "ar" ? "ar-EG" : "en-US", { maximumFractionDigits: 1 });
    } catch (_) { return String(Math.round(v * 10) / 10); }
  };
  const fmtDate = (ts) => {
    try {
      return new Date(ts).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
    } catch (_) { return String(ts); }
  };

  // ---------- ترجمة رسائل محرك الفحص ----------
  const LABEL_EN = {
    "رقم الجواز": "passport number",
    "تاريخ الميلاد": "date of birth",
    "تاريخ الانتهاء": "date of expiry",
    "الرقم الشخصي": "personal number",
    "الدولة المُصدِرة": "issuing country",
    "الجنسية": "nationality",
  };
  const lab = (s) => LABEL_EN[s] || s;
  const RULES = [
    [/^طول السطر (\d) صحيح \(44 حرف\)$/, "Line $1 length is correct (44 characters)"],
    [/^طول السطر (\d) غلط: لازم 44 حرف$/, "Line $1 length is wrong: must be 44 characters"],
    [/^في السطر (\d) حروف مش مسموحة في الـ MRZ \(المسموح A-Z و0-9 و<\)$/, "Line $1 contains characters not allowed in the MRZ (allowed: A–Z, 0–9 and <)"],
    [/^حروف السطر (\d) كلها مسموحة$/, "All characters in line $1 are allowed"],
    [/^نوع الوثيقة جواز سفر \(P\)$/, "Document type is a passport (P)"],
    [/^السطر الأول لازم يبدأ بـ P \(جواز سفر\)$/, "Line 1 must start with P (passport)"],
    [/^رقم التحقق النهائي \(المجمّع\) صحيح$/, "Composite check digit is correct"],
    [/^رقم التحقق النهائي \(المجمّع\) غلط — في حاجة اتغيّرت في السطر التاني$/, "Composite check digit is incorrect — something changed in line 2"],
    [/^رقم التحقق بتاع (.+) صحيح$/, (m, x) => "Check digit for " + lab(x) + " is correct"],
    [/^رقم التحقق بتاع (.+) غلط$/, (m, x) => "Check digit for " + lab(x) + " is incorrect"],
    [/^«(.)» في الخانة (\d+) يمكن تكون «(.)»$/, "\"$1\" at position $2 may be \"$3\""],
    [/^رقم التحقق «(.)» يمكن يكون «(.)»$/, "Check digit \"$1\" may be \"$2\""],
    [/^تاريخ الميلاد في المستقبل$/, "Date of birth is in the future"],
    [/^تاريخ الميلاد تاريخ صحيح$/, "Date of birth is valid"],
    [/^تاريخ الميلاد مش صحيح: (.+)$/, "Date of birth is invalid: $1"],
    [/^تاريخ الانتهاء تاريخ صحيح$/, "Date of expiry is valid"],
    [/^تاريخ الانتهاء مش صحيح: (.+)$/, "Date of expiry is invalid: $1"],
    [/^تاريخ الانتهاء قبل تاريخ الميلاد$/, "Date of expiry precedes date of birth"],
    [/^تاريخ الانتهاء بعد الميلاد$/, "Date of expiry follows date of birth"],
    [/^الجواز منتهي الصلاحية$/, "Passport is expired"],
    [/^تاريخ الانتهاء بعيد أكتر من 10 سنين — مفيش جواز بالصلاحية دي$/, "Expiry is more than 10 years away — no passport has this validity"],
    [/^الجواز ساري$/, "Passport is valid"],
    [/^العمر مش منطقي \((\d+) سنة\)$/, "Age is implausible ($1 years)"],
    [/^العمر منطقي \((\d+) سنة\)$/, "Age is plausible ($1 years)"],
    [/^خانة النوع صحيحة$/, "Sex field is valid"],
    [/^خانة النوع لازم تبقى M أو F أو <$/, "Sex field must be M, F or <"],
    [/^كود (الدولة المُصدِرة|الجنسية) موجود \((.+)\)$/, (m, x, c) => lab(x) + " code exists (" + c + ")"],
    [/^كود (الدولة المُصدِرة|الجنسية) مش موجود في قايمة الدول$/, (m, x) => lab(x) + " code is not in the country list"],
    [/^الجنسية مختلفة عن الدولة المُصدِرة \(ممكن تبقى طبيعية، بس تستاهل نظرة\)$/, "Nationality differs from issuing country (may be legitimate, but worth a look)"],
    [/^الاسم الأخير فاضي$/, "Surname is empty"],
    [/^خانة الاسم فيها أرقام أو رموز$/, "Name field contains digits or symbols"],
    [/^في فراغ غريب جوه الاسم$/, "Unexpected gap inside the name"],
    [/^صيغة الاسم صحيحة$/, "Name format is valid"],
    [/^رقم الجواز مطابق لشكل جوازات (.+) \((.+)\)$/, "Passport number matches the format for $1 ($2)"],
    [/^رقم الجواز مش مطابق لشكل جوازات (.+) \((.+)\)$/, "Passport number does not match the format for $1 ($2)"],
    [/^التاريخ لازم يبقى 6 أرقام \(سنة شهر يوم\)$/, "Date must be 6 digits (YYMMDD)"],
    [/^الشهر (\d+) مش موجود$/, "Month $1 does not exist"],
    [/^اليوم (\d+) مش موجود في شهر (\d+)$/, "Day $1 does not exist in month $2"],
  ];
  function tt(msg) {
    let s = String(msg == null ? "" : msg);
    if (lang === "ar" || !s) return s;
    s = s.replace(/ — غالباً خطأ في قراءة الصورة، راجع الحرف ده$/g, " — likely an image reading error; check this character");
    s = s.replace(/ — غالباً خطأ في قراءة الصورة؛ راجع الحرف المقترح$/g, " — likely an image reading error; check the suggested character");
    for (const [re, out] of RULES) {
      if (re.test(s)) { s = s.replace(re, out); break; }
    }
    // عبارات متبقية من رسائل المقارنة القديمة
    s = s.replace(/^اختلاف بين المطبوع والـ MRZ في (.+) — ممكن يكون خطأ في قراءة الـ MRZ؛ راجع الحرف$/, (m, x) => "Difference between printed data and the MRZ in " + x + " — may be an MRZ reading error; check the character");
    return s;
  }

  // ---------- التطبيق على الصفحة ----------
  function apply(root) {
    const r = root || document;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.body.classList.toggle("lang-en", lang === "en");
    document.title = t("meta.title");
    r.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.getAttribute("data-i18n")); });
    r.querySelectorAll("[data-i18n-html]").forEach((el) => { el.innerHTML = t(el.getAttribute("data-i18n-html")); });
    ["placeholder", "aria-label", "title", "alt"].forEach((attr) => {
      r.querySelectorAll("[data-i18n-" + attr + "]").forEach((el) => el.setAttribute(attr, t(el.getAttribute("data-i18n-" + attr))));
    });
    const lbl = document.getElementById("langLabel");
    if (lbl) lbl.textContent = t("lang.switch");
    const btn = document.getElementById("langBtn");
    if (btn) btn.setAttribute("aria-label", t("lang.aria"));
  }
  function setLang(next) {
    const v = next === "en" ? "en" : "ar";
    if (v === lang) return;
    lang = v;
    try { localStorage.setItem(KEY, lang); } catch (_) {}
    apply();
    document.dispatchEvent(new CustomEvent("ramz:lang", { detail: { lang } }));
  }

  // ---------- رسائل الحالة القادمة من محرك القراءة ----------
  function statusText(msg) {
    if (lang === "ar" || typeof msg !== "string") return msg;
    let m = msg.match(/^بقرا الحروف…\s*(\d+)%$/);
    if (m) return t("status.progress", { p: m[1] });
    m = msg.match(/^بقرا الحروف… \(قراية (\d+)\)$/);
    if (m) return t("status.readStep", { n: m[1] });
    m = msg.match(/^بقرا البيانات المطبوعة…\s*(\d+)%$/);
    if (m) return t("status.vizProgress", { p: m[1] });
    const MAP = {
      "بدوّر على مكان السطرين في الصورة…": t("status.findMrz"),
      "بجرب طريقة قراءة تانية…": t("status.retryMethod"),
      "بدوّر على عناوين الخانات في الصفحة…": t("status.vizScan"),
      "بجرب قراءة أوضح للصفحة…": t("status.vizRetry"),
      "بتأكد من الاختلاف بقراءة تانية…": t("status.vizVerify"),
      "✓ خلصت قراءة البيانات المطبوعة.": t("status.vizDone"),
      "خلصت قراءة البيانات المطبوعة.": t("status.vizDone"),
    };
    return MAP[msg] || TT(msg);
  }

  G.I18N = {
    t, tt, fmtNum, fmtScore, fmtDate, apply, setLang, status: statusText,
    get lang() { return lang; },
    sexText(v) {
      const ar = { M: "ذكر", F: "أنثى", "<": "غير محدد", "ذكر": "ذكر", "أنثى": "أنثى", "غير محدد": "غير محدد" };
      const en = { M: "Male", F: "Female", "<": "Unspecified", "ذكر": "Male", "أنثى": "Female", "غير محدد": "Unspecified" };
      return (lang === "ar" ? ar : en)[v] || v || "";
    },
  };

  apply();
  document.addEventListener("click", (e) => {
    const b = e.target.closest("#langBtn");
    if (b) setLang(lang === "ar" ? "en" : "ar");
  });
})(window);
