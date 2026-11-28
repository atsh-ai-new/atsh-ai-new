// Public, reviewed guidance. The live price engines, not these replies, own amounts and availability.
export const publicKnowledgeDefaults={
 overview:"ATSH AI بتصمم وتطور مواقع وتطبيقات ومتاجر وأنظمة أعمال مخصصة، مع معاينات تفاعلية وإضافات للتكاملات والذكاء الاصطناعي والهوية والاستضافة والدومين. طلبات إنتاج الفيديو والإعلانات تُراجع حسب المحتوى؛ أدوات الاستوديو داخلية للفريق.",
 policies:"شوف السعر والإضافات المعتمدة في صفحة تسعير المنتج. النسخة التشغيلية والإيجار الشهري أو السنوي وملكية الكود خيارات مختلفة، وتظهر فقط عند إتاحتها لهذا المنتج. التقدير غير ملزم، والدومين لا يُحجز بمجرد البحث. حفظ الاختيارات لا يرسل الطلب؛ راجع الفاتورة في حسابك وأرسلها للمراجعة لما تكون جاهزة.",
};
export const publicFaq=[
 {ar:["إزاي أجرب نظام؟","افتح معرض الأنظمة المخصصة، اختار مجالك وشغّل المعاينة التفاعلية. لو النظام مناسب، افتح تسعيره عشان تختار طريقة التشغيل والإضافات المتاحة."],en:["How do I try a system?","Open Custom Systems, select your industry and try an interactive preview. If it fits, open its pricing page to choose from the available delivery modes and add-ons."]},
 {ar:["إزاي أختار تصميم متجر؟","افتح مكتبة المتاجر، اختار تصميم حسب نشاطك وجرّبه. افتح «اختر التصميم وأضف المواصفات» من نفس المعاينة لو زر التسعير متاح، عشان تكمل بالقالب اللي اخترته."],en:["How do I choose a store design?","Browse Store Designs, choose your industry and preview a theme. If pricing is available, continue from that preview so your selected theme carries into configuration."]},
 {ar:["إزاي أضيف مميزات؟","افتح تسعير الباقة أو النظام أو المتجر. اختار الإضافات اللي مش مشمولة بالفعل، وحدد الكمية لو مطلوبة، وراجع الملخص قبل الحفظ."],en:["How do I add features?","Open pricing for your package, system or store. Choose add-ons that are not already included, set quantities where needed and review the summary before saving."]},
 {ar:["أعرف السعر منين؟","السعر المعروض بيختلف حسب المنتج وطريقة التشغيل والإضافات. افتح صفحة التسعير الخاصة بالمنتج عشان تشوف السعر المتاح والتقدير بعد اختياراتك. مش هنثبت سعر من الشات."],en:["Where do I find the price?","Open the product’s pricing page to see the currently available delivery modes and the estimate for your add-ons. Chat does not lock in a price."]},
 {ar:["إزاي أتابع الفاتورة أو أرسل الطلب؟","احفظ اختياراتك، سجّل دخول أو اعمل حساب، وافتح «مشروعاتي / فاتورة طلبي». راجع البنود والإجمالي واضغط «إرسال للإدارة» لما تكون جاهز. الحفظ وحده مش إرسال."],en:["How do I review my invoice or submit a request?","Save your selections, sign in or create an account and open My Projects / My Order Invoice. Review the items and total, then submit to management when ready. Saving alone does not submit."]},
 {ar:["إزاي أفحص الدومين؟","استخدم البحث عن الدومين داخل التسعير أو كوّن طلبك. نتيجة البحث مش حجز؛ التوافر وسعر التسجيل يتأكدوا قبل الشراء."],en:["How do I check a domain?","Use domain search in the configurator or pricing screen. The result does not reserve a domain; registration availability and price are confirmed before purchase."]},
 {ar:["هل بتعملوا فيديوهات وإعلانات؟","تقدر تطلب إنتاج فيديو أو إعلان. ابعت فكرة الفيديو والجمهور والمدة واللغة المطلوبة لفريقنا عشان يراجع نطاق العمل ويقدم عرض سعر. الاستوديو أداة داخلية للفريق، مش حساب عميل."],en:["Do you produce promotional videos?","You can request video or ad production. Share the idea, audience, length and language with the team for a scoped quote. The production Studio is an internal team tool, not a customer account."]},
];
export const normalizeFaqQuestion=(value)=>String(value??"").normalize("NFKC").toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]+/g,"").replace(/\s+/g," ").replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").trim().replace(/[?!؟،.]+$/g,"").trim();
export function defaultAssistantFaq(locale="ar"){
 return publicFaq.map(entry=>{const [question,answer]=entry[locale==="en"?"en":"ar"];return {question,answer};});
}
export function publishedAssistantFaq(locale,knowledge){
 const rows=Array.isArray(knowledge?.faq)?knowledge.faq.slice(0,40):[];
 const result=new Map();
 for(const row of [...rows,...defaultAssistantFaq(locale)]){
  if(typeof row?.question!=="string"||typeof row?.answer!=="string"||!row.question.trim()||!row.answer.trim())continue;
  const question=row.question.slice(0,250),answer=row.answer.slice(0,900),key=normalizeFaqQuestion(question);
  if(!result.has(key))result.set(key,{question,answer});
 }
 return [...result.values()];
}
export function savedAssistantAnswer(message,locale,knowledge){
 const key=normalizeFaqQuestion(message);
 return publishedAssistantFaq(locale,knowledge).find(row=>normalizeFaqQuestion(row.question)===key)?.answer;
}
