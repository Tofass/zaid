// Pickup zones and their times. Nobody has given them yet: hotels carry pickup_zone = null and this map stays empty,
// so the UI shows a visible slot instead of a made-up time. Fill it when organisers send their pickup schedules,
// e.g. { "alanya-west": { ru: "07:40–08:10", tr: "07:40–08:10", en: "07:40–08:10" } }, and set pickup_zone on hotels.
export const pickupZones: Record<string, { time: string }> = {};
