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
  ]
};
export function storeVisualIdentity(id:string,en:boolean){
 if(!Object.hasOwn(identities,id))return undefined;
 const [ar,english,arHeadline,enHeadline]=identities[id];
 return {name:en?english:ar,headline:en?enHeadline:arHeadline,photo:`/store-identities/${id}.webp`};
}
