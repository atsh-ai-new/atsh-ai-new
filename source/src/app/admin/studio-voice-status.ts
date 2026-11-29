export type VoiceAvailability={id:string;available:boolean;verified?:boolean;provisional?:boolean};
export type VoiceAvailabilityState="unverified"|"unavailable"|"available";
export function voiceStatus(voices:readonly VoiceAvailability[]|null,id:string):VoiceAvailabilityState{
 const voice=voices?.find(v=>v.id===id);
 return !voice||voice.verified===false?"unverified":voice.available?"available":"unavailable";
}
export const voiceStatusText:Record<VoiceAvailabilityState,string>={unverified:"غير متحقق منه",unavailable:"غير متاح",available:"متاح"};
