const identities: Record<string, readonly [string,string,string,string]> = {
  "perfume-nightshift": [
    "أثر",
    "ATHAR",
    "عطور تفضل في الذاكرة",
    "Fragrance that lingers in memory"
  ],
  "shoes-folio": [
    "خطوة",
    "KHOTWA",
    "لكل يوم خطوته",
    "A different step for every day"
  ],
  "gifts-pulse": [
    "هدية",
    "HEDIYA",
    "هدية تقول اللي في بالك",
    "Gifts that say what you mean"
  ],
  "food-grove": [
    "حصاد",
    "HASAD",
    "من الحقل لسفرتك",
    "From the harvest to your table"
  ],
  "electronics-gridline": [
    "مدار",
    "MADAR",
    "تقنية تخلي يومك أسهل",
    "Tech that makes your day easier"
  ],
  "fitness-nightshift": [
    "تحدي",
    "TAHADDI",
    "جاهز للتمرين اللي جاي",
    "Ready for your next session"
  ],
  "pets-grove": [
    "أليف",
    "ALEEF",
    "راحة ولعب لأصحابك الصغيرين",
    "Comfort and play for your little companions"
  ],
  "glasses-canvas": [
    "لمحة",
    "LAMHA",
    "إطار يغير النظرة",
    "Frames that change the view"
  ],
  "furniture-folio": [
    "دار",
    "DAR",
    "أثاث يدي البيت طابعك",
    "Furniture that makes the space yours"
  ],
  "beauty-atelier": [
    "رواء",
    "RAWAA",
    "عناية على قد احتياج بشرتك",
    "Skincare that fits your routine"
  ],
  "tools-swift": [
    "عدة",
    "ODDA",
    "عدة يعتمد عليها من أول يوم",
    "Tools you can count on from day one"
  ],
  "kids-gridline": [
    "صغار",
    "SOGHAR",
    "أساسيات لأيامهم الأولى",
    "Little essentials for their first days"
  ],
  "auto-gridline": [
    "محور",
    "MEHWAR",
    "كل اللي تحتاجه عربيتك",
    "Everyday essentials for your car"
  ],
  "home-folio": [
    "ركن",
    "ROKN",
    "تفاصيل صغيرة تفرق في بيتك",
    "Little details that make a home"
  ],
  "books-folio": [
    "صفحة",
    "SAFHA",
    "كتاب جديد وحكاية تستاهل",
    "A new book worth getting lost in"
  ],
  "fashion-atelier": [
    "خيط",
    "KHAYT",
    "قصات هادية وخامات ليها حضور",
    "Sharp cuts and fabrics with presence"
  ],
  "furniture-atelier": [
    "سكن",
    "SAKAN",
    "مساحة تتعاش مش بس تتشاف",
    "Spaces to live in, not just look at"
  ],
  "electronics-nightshift": [
    "نبضة",
    "NABDA",
    "تقنية أذكى من غير تعقيد",
    "Smarter tech without the fuss"
  ],
  "beauty-canvas": [
    "لون",
    "LAWN",
    "ألوان تحكي مزاجك النهارده",
    "Colors that match your mood today"
  ],
  "food-gridline": [
    "مونة",
    "MOUNA",
    "أساسيات المطبخ بطعم البيت",
    "Pantry favorites that taste like home"
  ],
  "perfume-atelier": [
    "عبير",
    "ABEER",
    "تركيبات دافية تسيب حضورها",
    "Warm blends with a lasting presence"
  ],
  "home-grove": [
    "نسمة",
    "NESMA",
    "بيت أخف بتفاصيل طبيعية",
    "A lighter home with natural details"
  ],
  "general-swift": [
    "كل يوم",
    "EVERYDAY",
    "الحاجات اللي تحتاجها كل يوم",
    "Things you reach for every day"
  ],
  "kids-grove": [
    "مهد",
    "MAHD",
    "لمسات ناعمة لأول أيامهم",
    "Gentle touches for their earliest days"
  ],
  "toys-pulse": [
    "يلا نلعب",
    "YALLA PLAY",
    "ألوان ومغامرات لخيال أكبر",
    "Color and adventure for bigger imaginations"
  ],
  "jewelry-atelier": [
    "لمعة",
    "LAMAA",
    "قطع صغيرة بتفاصيل تفضل",
    "Small pieces with lasting detail"
  ],
  "garden-grove": [
    "غرسة",
    "GHARSA",
    "ازرع ركنك الأخضر",
    "Grow your own green corner"
  ],
  "pets-canvas": [
    "رفيق",
    "RAFEEQ",
    "اختيارات متفصلة على يوم حيوانك",
    "Thoughtful picks for your pet's day"
  ],
  "digital-nightshift": [
    "نقرة",
    "NAQRA",
    "أدوات رقمية تنجز بيها أكتر",
    "Digital tools for getting more done"
  ],
  "fashion-pulse": [
    "شارع",
    "SHAREAA",
    "ستايل جريء يبان من بعيد",
    "Bold style you can spot from afar"
  ]
};
// Distinct brand directions across every activity. Existing commissioned identities keep
// their original names and photographs; other directions have their own photographic scene.
const sectorVoices:Record<string,readonly [string,string,string,string]>={
 fashion:["نسيج","NASEEJ","ستايل يعبر عنك","Style that speaks for you"],
 furniture:["رواق","RIWAQ","مساحات تعيش فيها براحتك","Spaces that feel like home"],
 electronics:["وصل","WASL","تقنية في تفاصيل يومك","Technology for everyday life"],
 kids:["نونو","NOUNOU","بدايات صغيرة وذكريات كبيرة","Little beginnings, big memories"],
 toys:["خيال","KHAYAL","عالم من اللعب والاكتشاف","A world of play and discovery"],
 shoes:["مسار","MASAR","امشِ بطريقتك","Walk your own way"],
 jewelry:["بريق","BAREEQ","لمسة تليق بلحظاتك","A touch for your moments"],
 fitness:["نبض","NABD","حركة تناسب أسلوب حياتك","Movement that fits your life"],
 beauty:["نضرة","NADRA","روتينك اليومي يبدأ هنا","Your everyday ritual starts here"],
 glasses:["نظرة","NAZRA","تفاصيل تغير إطلالتك","Details that change your look"],
 gifts:["بهجة","BAHGA","لحظات تستحق هدية","Moments worth celebrating"],
 garden:["شتلة","SHATLA","خضرة تملأ مساحتك","Bring nature into your space"],
 perfume:["نفحات","NAFAHAT","اكتشف بصمتك العطرية","Discover your signature scent"],
 food:["مذاق","MAZAQ","طازج ومختار لكل يوم","Fresh favorites for every day"],
 books:["صفحة","SAFHA","اكتشف حكايتك القادمة","Discover your next story"],
 pets:["رفيق","RAFEEQ","اهتمام بكل فرد في العيلة","Care for every little companion"],
 digital:["إبداع","IBDAA","أدوات لأفكارك ومشروعاتك","Tools for ideas and projects"],
 auto:["طريق","TAREEQ","كل ما تحتاجه في مشوارك","Everything for the road ahead"],
 home:["بيت","BEIT","تفاصيل تجعل البيت أجمل","Details for a better home"],
 general:["اختيار","EKHTIYAR","اختيارات عملية لحياتك اليومية","Practical finds for daily life"],
 tools:["صنعة","SANAA","أدوات تساعدك تنجز بثقة","Tools to get the job done"],
};
const directions:Record<string,readonly [string,string]>={
 canvas:["كلاسيك","CLASSIC"],pulse:["حيوية","VIVID"],atelier:["مختار","SELECT"],gridline:["برو","PRO"],
 nightshift:["ليل","NOIR"],grove:["طبيعة","NATURAL"],folio:["استوديو","STUDIO"],swift:["يومي","DAILY"]
};
export function storeVisualIdentity(id:string,en:boolean){
 if(Object.hasOwn(identities,id)){
  const [ar,english,arHeadline,enHeadline]=identities[id];
  return {name:en?english:ar,headline:en?enHeadline:arHeadline,photo:`/store-identities/${id}.webp`,atlas:false};
 }
 const [sector,direction]=id.split("-");
 const [ar,english,arHeadline,enHeadline]=sectorVoices[sector]??["متجر","STORE","اكتشف المجموعة","Discover the collection"];
 const [arDirection,enDirection]=directions[direction]??["مختار","SELECT"];
 return {name:en?english+" "+enDirection:ar+" "+arDirection,headline:en?enHeadline:arHeadline,photo:`/store-cover-scenes/${sector}.webp`,atlas:true};
}
