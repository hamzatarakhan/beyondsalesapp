// Training Hub demo content. Titles and text come from whoever publishes the material, so they are
// data (English + Arabic), not app labels; only type/category names live in i18n (trainingHub.*).
export interface LocalText { en: string; ar: string }

export const MATERIAL_TYPES = ["eReload", "b2b", "customerCare"] as const;
export type MaterialType = (typeof MATERIAL_TYPES)[number];

export const CONTENT_CATEGORIES = ["eVoucher", "subscription"] as const;
export type ContentCategory = (typeof CONTENT_CATEGORIES)[number];

export const CONTENT_TYPES = ["video", "pdf", "link", "image", "article"] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export interface TrainingSection { title: LocalText; short: LocalText; body: LocalText }

export interface TrainingContent extends TrainingSection {
  id: string;
  type: ContentType;
  category: ContentCategory;
  /** ISO date it was published. */
  date: string;
  isNew?: boolean;
  /** Link and article: the web page to open. */
  url?: string;
  /** PDF: the file name. */
  file?: string;
  /** Article: further sections under the description. */
  sections?: TrainingSection[];
}

export interface TrainingMaterial {
  id: string;
  type: MaterialType;
  title: LocalText;
  desc: LocalText;
  contents: TrainingContent[];
}

const voucher: TrainingSection = {
  title: { en: "How to generate e-voucher", ar: "كيفية إصدار قسيمة إلكترونية" },
  short: { en: "Learn how to sell an e-voucher step by step.", ar: "تعلّم بيع القسيمة الإلكترونية خطوة بخطوة." },
  body: {
    en: "Open E-Voucher from Home and choose the brand and the voucher amount. Check the amount with the customer before you continue, because a generated voucher can't be changed. Confirm with your PIN code, then share the voucher by SMS or print it. The amount is taken from your dealer wallet, and the sale appears in your transactions right away.",
    ar: "افتح القسيمة الإلكترونية من الرئيسية واختر العلامة وقيمة القسيمة. تأكد من القيمة مع العميل قبل المتابعة، لأن القسيمة لا يمكن تعديلها بعد إصدارها. أكّد العملية برمز PIN، ثم أرسل القسيمة برسالة نصية أو اطبعها. يُخصم المبلغ من محفظة الوكيل وتظهر العملية في حركاتك مباشرة.",
  },
};

const report: TrainingSection = {
  title: { en: "How to generate report", ar: "كيفية إنشاء تقرير" },
  short: { en: "Learn how to generate reports step by step.", ar: "تعلّم إنشاء التقارير خطوة بخطوة." },
  body: {
    en: "Open the report you need from Reports & Earnings, then tap the filter button. Choose the period and the services you want to see, and tap Apply. The totals at the top update with your choice, and the list below shows every transaction behind them. Clear the filter to go back to the full report.",
    ar: "افتح التقرير المطلوب من التقارير والأرباح، ثم اضغط على زر التصفية. اختر الفترة والخدمات التي تريد عرضها واضغط تطبيق. تتحدث الإجماليات في الأعلى حسب اختيارك، وتعرض القائمة أدناه كل العمليات المرتبطة بها. امسح التصفية للرجوع إلى التقرير الكامل.",
  },
};

const stock: TrainingSection = {
  title: { en: "How to add stock", ar: "كيفية إضافة المخزون" },
  short: { en: "Learn how to request stock for your location.", ar: "تعلّم طلب المخزون لموقعك." },
  body: {
    en: "Open Request Stock and tap New Order. Choose the products and enter the quantity for each one, then review the order before you send it. Your request stays Pending until it is approved. When the stock arrives, scan the items to add them to your inventory so the count matches what you received.",
    ar: "افتح طلب المخزون واضغط طلب جديد. اختر المنتجات وأدخل الكمية لكل منتج، ثم راجع الطلب قبل إرساله. يبقى طلبك قيد الانتظار حتى تتم الموافقة عليه. عند وصول المخزون، امسح المنتجات ضوئيًا لإضافتها إلى مخزونك حتى يطابق العدد ما استلمته.",
  },
};

const bill: TrainingSection = {
  title: { en: "How to pay a customer bill", ar: "كيفية سداد فاتورة العميل" },
  short: { en: "Learn how to find and pay a postpaid bill.", ar: "تعلّم البحث عن فاتورة مفوترة وسدادها." },
  body: {
    en: "Open Bill Payment and search with the customer's MSISDN. Choose the bills the customer wants to pay and check the total with them. Pick the payment method and confirm the payment. The customer gets a confirmation message, and the line's bill status is updated once the payment goes through.",
    ar: "افتح سداد الفواتير وابحث برقم العميل. اختر الفواتير التي يريد العميل سدادها وتأكد من الإجمالي معه. اختر طريقة الدفع وأكّد العملية. تصل العميل رسالة تأكيد، وتتحدث حالة فاتورة الخط بعد إتمام الدفع.",
  },
};

export const TRAINING_MATERIALS: TrainingMaterial[] = [
  {
    id: "e-reload",
    type: "eReload",
    title: { en: "E-Reload basics", ar: "أساسيات الشحن الإلكتروني" },
    desc: { en: "Sell e-vouchers, request stock and follow your sales.", ar: "بيع القسائم وطلب المخزون ومتابعة مبيعاتك." },
    contents: [
      { id: "1", type: "pdf", category: "eVoucher", date: "2026-12-09", isNew: true, file: "E_Voucher_Guide.pdf", ...voucher },
      { id: "2", type: "video", category: "subscription", date: "2026-12-02", ...report },
      { id: "3", type: "image", category: "eVoucher", date: "2026-11-24", ...stock },
      { id: "4", type: "link", category: "eVoucher", date: "2026-11-17", url: "https://example.com/e-voucher", ...voucher },
      { id: "5", type: "article", category: "eVoucher", date: "2026-11-10", url: "https://example.com/e-voucher", ...voucher, sections: [report] },
    ],
  },
  {
    id: "b2b",
    type: "b2b",
    title: { en: "Selling to businesses", ar: "البيع لقطاع الأعمال" },
    desc: { en: "Prepare stock and reports for your business customers.", ar: "جهّز المخزون والتقارير لعملائك من الشركات." },
    contents: [
      { id: "1", type: "video", category: "subscription", date: "2026-12-06", isNew: true, ...stock },
      { id: "2", type: "pdf", category: "subscription", date: "2026-11-20", file: "Report_Generation_Guide.pdf", ...report },
    ],
  },
  {
    id: "customer-care",
    type: "customerCare",
    title: { en: "Helping your customers", ar: "خدمة عملائك" },
    desc: { en: "Answer bill questions and take payments with confidence.", ar: "أجب عن أسئلة الفواتير واستلم المدفوعات بثقة." },
    contents: [
      { id: "1", type: "article", category: "subscription", date: "2026-12-01", url: "https://example.com/bill-payment", ...bill, sections: [report] },
      { id: "2", type: "image", category: "subscription", date: "2026-11-15", ...bill },
    ],
  },
];
