// Body-motion reference boards are not auto-applied to saved rigs or voices.
export const nourMotionBoards=[
 {id:"step",title:"خطوة جانبية بطيئة",file:"visual-07-cast-nour-step.webp",note:"٤ لحظات من المحرك نفسه: حمّل الوزن، ارفع القدم، مدّها، ثبّتها. اختار «خطوة بطيئة» من إعدادات اللقطة لشخصية بطبقات تحريك.",active:true},
 {id:"startle",title:"فزع سريع",file:"visual-07-cast-nour-startle.webp",note:"رد فعل قصير: ارتداد بسيط ورفعة إيد ثم ثبات. اختاره من حركة الشخصية في اللقطة السريعة.",active:true},
 {id:"dread",title:"رعب هادي",file:"visual-07-cast-nour-dread.webp",note:"توجس أبطأ، حركة إيد أصغر ووقفة أطول. قالب حركة جسم، مش تغيير في تعبير الوش أو الصوت.",active:true},
 {id:"sit",title:"من الوقوف للقعدة",file:"visual-07-cast-nour-sit.webp",note:"وقفة بجوار الكرسي، الجسم يميل للأمام أثناء النزول، ثم يستقر الوزن على المقعد والقدمين على الأرض.",active:false},
 {id:"gesture",title:"استماع، شرح وتحية",file:"visual-07-cast-nour-gesture.webp",note:"كتف مستقر، كف مفتوح أثناء الشرح، وتحريك المعصم في التحية من غير تحريك الجسم كله.",active:false},
 {id:"reach",title:"مد الإيد ومسك شيء",file:"visual-07-cast-nour-reach.webp",note:"النظر يسبق الإيد، الجسم يتوازن مع الوصول، والقبضة تستقر جنب الصدر.",active:false},
] as const;
