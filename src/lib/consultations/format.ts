// Display helpers of the appointment booking. The public booking widget imports them; keep this
// module free of zod and server code (the request schemas live in model.ts).
export const appointmentZone = 'Europe/Berlin';

export type AppointmentSlot = { id:string; start:string; minutes:number; sample?:boolean };

export function appointmentText(slot:AppointmentSlot,language:'de'|'en') {
  return new Intl.DateTimeFormat(language==='de'?'de-DE':'en-GB',{
    timeZone:appointmentZone,weekday:'short',day:'numeric',month:'short',year:'numeric',
    hour:'2-digit',minute:'2-digit',timeZoneName:'short',
  }).format(new Date(slot.start));
}
