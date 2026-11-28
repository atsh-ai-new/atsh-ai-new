// Never forward raw browser URLs, query strings or customer identifiers to GPT.
export const routeClasses=["home","catalog","system","system_pricing","packages","stores","store_pricing","configure","start","account","login","register","services","other"] as const;
export type AssistantContext={page:typeof routeClasses[number];systemSlug?:string};
export type AssistantSystem={slug:string;name:string};
export type NextStep={href:string;label:string;instruction:string};
const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const normal=(s:string)=>s.toLowerCase().replace(/[أإآ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").trim();
const localizedPath=(pathname:string)=>pathname.split(/[?#]/,1)[0].replace(/^\/(?:ar|en)(?=\/|$)/,"").replace(/\/$/,"")||"/";
export function assistantContext(pathname:string,systems:AssistantSystem[]):AssistantContext{
 const path=localizedPath(pathname);
 const system=/^\/catalog\/([^/]+)(\/pricing)?$/.exec(path);
 if(system){
  const slug=system[1];
  return slug.length<=100&&slugPattern.test(slug)&&systems.some(s=>s.slug===slug)?{page:system[2]?"system_pricing":"system",systemSlug:slug}:{page:"catalog"};
 }
 if(path==="/")return {page:"home"};
 if(path==="/account/login")return {page:"login"};
 if(path==="/account/register")return {page:"register"};
 if(path==="/stores/pricing")return {page:"store_pricing"};
 for(const [key,page] of [["catalog","catalog"],["packages","packages"],["stores","stores"],["configure","configure"],["start","start"],["account","account"],["customer-portal","account"],["services","services"]] as const){
  if(path==="/"+key||path.startsWith("/"+key+"/"))return {page};
 }
 return {page:"other"};
}
export function guideNextStep(message:string,context:AssistantContext,systems:AssistantSystem[],english:boolean,signedIn:boolean):NextStep{
 const q=normal(message), t=(ar:string,en:string)=>english?en:ar;
 const target=(path:string,label:string,instruction:string)=>({href:(english?"/en":"")+path,label,instruction});
 const catalog=()=>target("/catalog",t("افتح المعرض","Browse systems"),t("اختار نشاطك من المعرض وجرّب النظام قبل التسعير.","Choose your industry and try an interactive demo before pricing."));
 const configure=()=>target("/configure",t("كوّن طلبك","Configure your project"),t("اختار الباقة والإضافات والدومين عشان تشوف تقدير السعر حسب اختياراتك.","Choose your package, add-ons and domain to see the estimate."));
 const account=()=>target(signedIn?"/account/dashboard":"/account/login",signedIn?t("افتح حسابك","Open your dashboard"):t("سجّل دخول","Sign in"),t("من حسابك راجع طلبك والفاتورة، وابعته للإدارة لما يكون جاهز.","Review your request and invoice in your account, then submit when ready."));
 if(/سجل حساب|انشاء حساب|حساب جديد|register|sign up|create account/.test(q)&&!signedIn)return target("/account/register",t("أنشئ حساب","Create an account"),t("أنشئ حساب عشان تحفظ طلبك وتتابعه من لوحة العميل.","Create an account to save and follow your request."));
 if(/دخول|حسابي|فاتور|متابع|ارسال.*ادار|invoice|my account|sign in|log in|track|submit/.test(q))return account();
 if(/دومين|نطاق|استضاف|domain|hosting/.test(q))return configure();
 if(/فيديو|اعلان|video|promotional ad/.test(q))return target("/start",t("ابدأ طلب فيديو أو إعلان","Start a video or ad request"),t("اكتب فكرة الفيديو والجمهور والمدة واللغة المطلوبة عشان الفريق يراجع نطاق العمل والسعر.","Share the idea, audience, length and language for a reviewed production quote."));
 const valid=systems.filter(s=>s.slug.length<=100&&slugPattern.test(s.slug));
 const current=valid.find(s=>s.slug===context.systemSlug);
 const exact=q.length>=3?valid.find(s=>[normal(s.name),s.slug].some(n=>n.length>=3&&q.includes(n))):undefined;
 const aliases:Record<string,RegExp>={eyadaty:/عياد|دكتور|طبيب|clinic|doctor/,agzakhana:/صيدلي|صيدله|pharmacy/,supermarket:/سوبر|supermarket/,avocato:/محامي|محاماه|lawyer/};
 const picked=exact||valid.find(s=>aliases[s.slug]?.test(q))||current;
 const wantsPrice=/سعر|تكلف|كام|باق|اضاف|اضيف|price|pricing|cost|quote|package|add.?on|add features/.test(q);
 if(picked){
  const path="/catalog/"+picked.slug, same=picked.slug===current?.slug;
  if(wantsPrice||(same&&context.page==="system"))return target(path+"/pricing",t("شوف سعر النظام","Configure this system"),t("راجع أسعار النظام والإضافات المتاحة قبل ما تكمل الطلب.","Review available prices and add-ons before continuing."));
  if(same&&context.page==="system_pricing")return account();
  return target(path,t("افتح معاينة النظام","Open system preview"),t("جرّب النظام وشوف التفاصيل قبل اختيار الإضافات.","Try the system before choosing your configuration."));
 }
 if(context.page==="store_pricing")return account();
 if(/متجر|متاجر|e-commerce|online store/.test(q)||context.page==="stores"){
  return target("/stores",t("شوف تصاميم المتاجر","Explore store designs"),t("اختار تصميم متجر وجرّبه، ثم افتح تسعيره من المعاينة لما يكون العرض متاح.","Choose and preview a store design, then open pricing from its preview when the offer is available."));
 }
 if(wantsPrice||context.page==="packages")return configure();
 if(context.page==="configure"||context.page==="start"||context.page==="account"||context.page==="login"||context.page==="register")return account();
 if(context.page==="services")return configure();
 return catalog();
}
