const productionCovers:Record<string,{cover:string;replaces?:string;position:string;contain?:boolean}>={
 agzakhana:{cover:"agzakhana-pharmacy.webp",replaces:"/api/site-media/214dd274-1dd9-4513-ac45-39a2d066cf84",position:"center 44%"},
 naghma:{cover:"naghma-headphones.webp",replaces:"/api/site-media/f3285ad7-0c89-40f3-ad95-ecb449393f38",position:"center",contain:true},
 mosla:{cover:"waselni-vehicles.webp",position:"center 52%"},
 nabd:{cover:"nabd-ecg-recording.webp",replaces:"/api/site-media/56f2dfce-9c59-45a2-8f02-5a5982d05402",position:"center"},
 // ECG image: public-domain tracing by MoodyGroove, cropped to remove identifying fields.
 // https://commons.wikimedia.org/wiki/File:12leadECG.jpg
 sofra:{cover:"sofra-fine-dining.webp",replaces:"/api/site-media/e53074a7-efa3-45d6-be99-0c8cd89286c7",position:"center"},
 accounting:{cover:"accounting-advisors.webp",replaces:"/api/site-media/300de143-1c78-49b5-baa1-4e5335acaffd",position:"center"},
 liqaa:{cover:"liqaa-cafe-chat.webp",replaces:"/api/site-media/bde64254-08e8-4eb4-a92b-79e86baa1fee",position:"center 52%"},
 avocato:{cover:"avocato-high-court.webp",replaces:"/api/site-media/557b5f57-e5e8-4d7b-858b-631e4b8d5dbf",position:"center"}
};

/** Only replaces the old production cover or fills a blank; future admin covers win. */
export function catalogCardCover(slug:string,imageUrl?:string){
 if(!Object.hasOwn(productionCovers,slug))return;
 const value=productionCovers[slug];
 if(imageUrl?.trim()&&imageUrl!==value.replaces)return;
 return {src:"/catalog-covers/"+value.cover,position:value.position,contain:value.contain};
}
