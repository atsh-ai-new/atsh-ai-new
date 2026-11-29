import type {ArtPose,VoiceId} from "./cartoon-plan";
export const locations={restaurant:"مطعم / كافيه",school:"مدرسة / فصل",clinic:"عيادة",shop:"متجر / معرض",office:"مكتب / شركة",home:"منزل",street:"شارع / مدينة",workshop:"ورشة / مصنع",hospital:"مستشفى",other:"موقع آخر"} as const;
export type LocationType=keyof typeof locations;
type ArtFile={pose:ArtPose;file:string};
type Starter={kind:"background"|"hero"|"prop";category:string;name:string;locationType?:LocationType;files:ArtFile[];voiceId?:VoiceId;outfits?:{name:string;files:ArtFile[]}[]};
// Paired, independently composed source plates. IDs identify snapshots embedded in plans.
export const cinematicSets={
 studio:{
   name:"استوديو ATSH AI — إطلالة القاهرة",
   type:"office",
   frames:{
     "9:16":{id:"f96d60ef-9ef7-5d27-981f-e0bd757d2883",file:"atsh-studio-cairo-portrait.webp"},
     "16:9":{id:"ced141a6-498d-5a89-aa60-31885a483a9f",file:"brand-location-0.webp"},
   },
 },
 pharmacy:{name:"صيدلية مصرية · أجزخانة",type:"clinic",frames:{
   "9:16":{id:"a894ae65-4c17-5fa7-9238-17b9546cffd2",file:"cin-pharmacy-tall-v1.webp"},
   "16:9":{id:"5ef9bced-86ea-5d70-a679-3f5762a173d2",file:"cin-pharmacy-wide-v1.webp"},
 }},
 legal:{name:"مكتب محاماة · أفوكاتو",type:"office",frames:{
   "9:16":{id:"e4bf9c86-534a-5db2-8729-224fc64fd822",file:"cin-legal-tall-v1.webp"},
   "16:9":{id:"a39d7d51-3019-5971-a653-cf2845165b8a",file:"cin-legal-wide-v1.webp"},
 }},
 workshop:{name:"ورشة القاهرة وقت الغروب",type:"workshop",frames:{
   "9:16":{id:"e137cedd-0f84-4369-b275-260d69148fd8",file:"cairo-workshop-dusk.webp"},
   "16:9":{id:"94090b4f-e7fa-4e71-85f8-0ae76861c763",file:"cairo-workshop-dusk-wide.webp"},
 }},
 clinic:{name:"استقبال عيادة القاهرة",type:"clinic",frames:{
   "9:16":{id:"72a4dca4-dc6a-5a3c-8359-a2107a13bab9",file:"visual-07-clinic-portrait.webp"},
   "16:9":{id:"ed7f2fc9-2ff7-5fa2-9277-b70fce353816",file:"visual-07-clinic-wide.webp"},
 }},
 shop:{name:"متجر الحي",type:"shop",frames:{
   "9:16":{id:"560630ba-9beb-56a5-96fd-bbf9384645b8",file:"visual-07-shop-portrait.webp"},
   "16:9":{id:"cb095e10-ac10-5e2f-b693-5c6f968568e9",file:"visual-07-shop-wide.webp"},
 }},
 classroom:{name:"فصل مدرسة مصرية",type:"school",frames:{
   "9:16":{id:"b178f933-01a3-57e8-acb0-653ec33687e1",file:"visual-07-classroom-portrait.webp"},
   "16:9":{id:"88d897e6-7b00-55fe-9118-d04b07970191",file:"visual-07-classroom-wide.webp"},
 }},
 street:{name:"شارع قاهري وقت العصر",type:"street",frames:{
   "9:16":{id:"93b35494-3f35-56a2-b046-3620f6bc8c57",file:"visual-07-street-portrait.webp"},
   "16:9":{id:"01bdaf68-8fc1-505b-9528-9974dda45b4f",file:"visual-07-street-wide.webp"},
 }},
} as const;
export type CinematicSet=keyof typeof cinematicSets;
export const setKeys=Object.keys(cinematicSets) as CinematicSet[];
export const cinematicSetChoices=Object.fromEntries(setKeys.map(key=>[key,cinematicSets[key].name])) as Record<CinematicSet,string>;
export function cinematicSetForSnapshot(id:string|undefined):CinematicSet|undefined {
 return setKeys.find(key=>Object.values(cinematicSets[key].frames).some(frame=>frame.id===id));
}
// The existing office-wide library row below keeps its original name so imports remain idempotent.
const cinematicBackgrounds:Starter[]=setKeys.filter(key=>key!=="workshop").flatMap(key=>
 (["9:16","16:9"] as const).filter(format=>key!=="studio"||format==="9:16").map(format=>({kind:"background",category:"background",locationType:cinematicSets[key].type,
 name:cinematicSets[key].name+(format==="9:16"?" (رأسي)":" (أفقي)"),
 files:[{pose:"stand",file:cinematicSets[key].frames[format].file}]}))
);
const catalog:Starter[]= [
  ...cinematicBackgrounds,
  {kind:"background",category:"background",locationType:"street",name:"محطة ركوب وتوصيل · وصلني (أفقي)",files:[{pose:"stand",file:"cin-pickup-wide-v1.webp"}]},
  {kind:"background",category:"background",locationType:"workshop",name:"موقع إنشاءات · المقاول (أفقي)",files:[{pose:"stand",file:"cin-construction-wide-v1.webp"}]},
  {kind:"hero",category:"animal",name:"حصان عربي",files:[{pose:"stand",file:"cin-horse-v1.webp"}]},
  {kind:"hero",category:"animal",name:"حمار مصري",files:[{pose:"stand",file:"cin-donkey-v1.webp"}]},
  {kind:"hero",category:"animal",name:"بقرة بلدي",files:[{pose:"stand",file:"cin-cow-v1.webp"}]},
  {kind:"hero",category:"animal",name:"بغبغان أخضر",files:[{pose:"stand",file:"cin-parrot-v1.webp"}]},
  {kind:"prop",category:"vehicle",name:"موتوسيكل توصيل",files:[{pose:"stand",file:"cin-motorcycle-v1.webp"}]},
  {kind:"prop",category:"vehicle",name:"مركب نيلي بموتور",files:[{pose:"stand",file:"cin-boat-v1.webp"}]},

  {kind:"hero",category:"human",name:"نور | قوالب الوضعيات الثابتة",
   files:(["stand","sit","explain","point","wave"] as const).map(pose=>({pose,file:"visual-07-nour-"+pose+".webp"}))},
  {
    "kind": "background",
    "category": "background",
    "locationType": "office",
    "name": "استوديو ATSH AI — إطلالة القاهرة",
    "files": [
      {
        "pose": "stand",
        "file": "brand-location-0.webp"
      }
    ]
  },
  {
    "kind": "background",
    "category": "background",
    "locationType": "restaurant",
    "name": "مطعم سينمائي",
    "files": [
      {
        "pose": "stand",
        "file": "brand-places-0.webp"
      }
    ]
  },
  {
    "kind": "background",
    "category": "background",
    "locationType": "school",
    "name": "فصل مدرسي سينمائي",
    "files": [
      {
        "pose": "stand",
        "file": "brand-places-1.webp"
      }
    ]
  },
  {
    "kind": "background",
    "category": "background",
    "locationType": "clinic",
    "name": "عيادة سينمائية",
    "files": [
      {
        "pose": "stand",
        "file": "brand-places-2.webp"
      }
    ]
  },
  {
    "kind": "background",
    "category": "background",
    "locationType": "shop",
    "name": "متجر سينمائي",
    "files": [
      {
        "pose": "stand",
        "file": "brand-places-3.webp"
      }
    ]
  },
  {
    "kind": "background",
    "category": "background",
    "locationType": "home",
    "name": "منزل مصري سينمائي",
    "files": [
      {
        "pose": "stand",
        "file": "places-animated-0.webp"
      }
    ]
  },
  {
    "kind": "background",
    "category": "background",
    "locationType": "street",
    "name": "شارع القاهرة السينمائي",
    "files": [
      {
        "pose": "stand",
        "file": "places-animated-1.webp"
      }
    ]
  },
  {
    "kind": "background",
    "category": "background",
    "locationType": "workshop",
    "name": "ورشة سيارات سينمائية",
    "files": [
      {
        "pose": "stand",
        "file": "places-animated-2.webp"
      }
    ]
  },
  {
    "kind": "background",
    "category": "background",
    "locationType": "hospital",
    "name": "مستشفى سينمائي",
    "files": [
      {
        "pose": "stand",
        "file": "places-animated-3.webp"
      }
    ]
  },
  {
    "kind": "hero",
    "category": "human",
    "name": "ATSH AI — مقدم الإعلان",
    "files": [
      {
        "pose": "stand",
        "file": "host-man-stand.webp"
      },
      {
        "pose": "talk-open",
        "file": "host-man-talk-open.webp"
      },
      {
        "pose": "point",
        "file": "host-man-point.webp"
      },
      {
        "pose": "wave",
        "file": "host-man-wave.webp"
      },
      {
        "pose": "walk-a",
        "file": "host-man-walk-a.webp"
      },
      {
        "pose": "walk-b",
        "file": "host-man-walk-b.webp"
      },
      {
        "pose": "sit",
        "file": "host-man-sit.webp"
      },
      {
        "pose": "think",
        "file": "host-man-think.webp"
      },
      {
        "pose": "explain",
        "file": "host-man-talk-open.webp"
      }
    ],
    "voiceId": "egyptian-male",
    "outfits": [
      {
        "name": "ملابس كاجوال",
        "files": [
          {
            "pose": "stand",
            "file": "man-casual-stand.webp"
          },
          {
            "pose": "talk-open",
            "file": "man-casual-talk-open.webp"
          },
          {
            "pose": "wave",
            "file": "man-casual-wave.webp"
          },
          {
            "pose": "sit",
            "file": "man-casual-sit.webp"
          }
        ]
      }
    ]
  },
  {
    "kind": "hero",
    "category": "human",
    "name": "ATSH AI — مقدمة الإعلان",
    "files": [
      {
        "pose": "stand",
        "file": "host-woman-stand.webp"
      },
      {
        "pose": "talk-open",
        "file": "host-woman-talk-open.webp"
      },
      {
        "pose": "tablet",
        "file": "host-woman-tablet.webp"
      },
      {
        "pose": "wave",
        "file": "host-woman-wave.webp"
      },
      {
        "pose": "walk-a",
        "file": "host-woman-walk-a.webp"
      },
      {
        "pose": "walk-b",
        "file": "host-woman-walk-b.webp"
      },
      {
        "pose": "sit",
        "file": "host-woman-sit.webp"
      },
      {
        "pose": "think",
        "file": "host-woman-think.webp"
      },
      {
        "pose": "explain",
        "file": "host-woman-talk-open.webp"
      }
    ],
    "voiceId": "egyptian-female",
    "outfits": [
      {
        "name": "ملابس كاجوال",
        "files": [
          {
            "pose": "stand",
            "file": "woman-casual-stand.webp"
          },
          {
            "pose": "talk-open",
            "file": "woman-casual-talk-open.webp"
          },
          {
            "pose": "wave",
            "file": "woman-casual-wave.webp"
          },
          {
            "pose": "sit",
            "file": "woman-casual-sit.webp"
          }
        ]
      }
    ]
  },
  {
    "kind": "hero",
    "category": "human",
    "name": "آدم — شاب مصري",
    "files": [
      {
        "pose": "stand",
        "file": "boy-animated-stand.webp"
      },
      {
        "pose": "talk-open",
        "file": "boy-animated-talk-open.webp"
      },
      {
        "pose": "wave",
        "file": "boy-animated-wave.webp"
      },
      {
        "pose": "sit",
        "file": "boy-animated-sit.webp"
      },
      {
        "pose": "explain",
        "file": "boy-animated-talk-open.webp"
      }
    ],
    "voiceId": "egyptian-teen-male"
  },
  {
    "kind": "hero",
    "category": "human",
    "name": "ليلى — شابة مصرية",
    "files": [
      {
        "pose": "stand",
        "file": "girl-animated-stand.webp"
      },
      {
        "pose": "talk-open",
        "file": "girl-animated-talk-open.webp"
      },
      {
        "pose": "wave",
        "file": "girl-animated-wave.webp"
      },
      {
        "pose": "sit",
        "file": "girl-animated-sit.webp"
      },
      {
        "pose": "explain",
        "file": "girl-animated-talk-open.webp"
      }
    ],
    "voiceId": "egyptian-teen-female"
  },
  {
    "kind": "hero",
    "category": "human",
    "name": "عمر — طفل مصري",
    "files": [
      {
        "pose": "stand",
        "file": "childboy-animated-stand.webp"
      },
      {
        "pose": "talk-open",
        "file": "childboy-animated-talk-open.webp"
      },
      {
        "pose": "wave",
        "file": "childboy-animated-wave.webp"
      },
      {
        "pose": "sit",
        "file": "childboy-animated-sit.webp"
      },
      {
        "pose": "explain",
        "file": "childboy-animated-talk-open.webp"
      }
    ],
    "voiceId": "egyptian-child-male"
  },
  {
    "kind": "hero",
    "category": "human",
    "name": "مريم — طفلة مصرية",
    "files": [
      {
        "pose": "stand",
        "file": "childgirl-animated-stand.webp"
      },
      {
        "pose": "talk-open",
        "file": "childgirl-animated-talk-open.webp"
      },
      {
        "pose": "wave",
        "file": "childgirl-animated-wave.webp"
      },
      {
        "pose": "sit",
        "file": "childgirl-animated-sit.webp"
      },
      {
        "pose": "explain",
        "file": "childgirl-animated-talk-open.webp"
      }
    ],
    "voiceId": "egyptian-child-female"
  },
  {
    "kind": "hero",
    "category": "animal",
    "name": "قطة سينمائية",
    "files": [
      {
        "pose": "stand",
        "file": "cat-stand.webp"
      },
      {
        "pose": "talk-open",
        "file": "cat-talk-open.webp"
      }
    ]
  },
  {
    "kind": "hero",
    "category": "animal",
    "name": "كلب سينمائي",
    "files": [
      {
        "pose": "stand",
        "file": "dog-stand.webp"
      },
      {
        "pose": "talk-open",
        "file": "dog-talk-open.webp"
      }
    ]
  },
  {
    "kind": "prop",
    "category": "vehicle",
    "name": "سيارة زرقاء سينمائية",
    "files": [
      {
        "pose": "stand",
        "file": "car-stand.webp"
      }
    ]
  },
  {
    "kind": "prop",
    "category": "vehicle",
    "name": "سيارة توصيل سينمائية",
    "files": [
      {
        "pose": "stand",
        "file": "van-stand.webp"
      }
    ]
  },
  {
    "kind": "prop",
    "category": "vehicle",
    "name": "توك توك مصري",
    "files": [
      {
        "pose": "stand",
        "file": "tuktuk-stand.webp"
      }
    ]
  },
  {
    "kind": "prop",
    "category": "door",
    "name": "باب خشبي سينمائي",
    "files": [
      {
        "pose": "stand",
        "file": "door-stand.webp"
      },
      {
        "pose": "open",
        "file": "door-open.webp"
      }
    ]
  },
  {
    "kind": "prop",
    "category": "object",
    "name": "مكتب وحاسوب سينمائي",
    "files": [
      {
        "pose": "stand",
        "file": "desk-stand.webp"
      }
    ]
  },
  {
    "kind": "prop",
    "category": "object",
    "name": "طاولة مطعم سينمائية",
    "files": [
      {
        "pose": "stand",
        "file": "table-stand.webp"
      }
    ]
  },
  {
    "kind": "prop",
    "category": "object",
    "name": "مقعد فصل سينمائي",
    "files": [
      {
        "pose": "stand",
        "file": "chair-stand.webp"
      }
    ]
  },
  {
    "kind": "prop",
    "category": "object",
    "name": "نبات ديكور سينمائي",
    "files": [
      {
        "pose": "stand",
        "file": "plant-stand.webp"
      }
    ]
  }
];
export function starterArtwork():Starter[]{return catalog.filter(a=>a.kind!=="hero"||a.category==="animal");}
