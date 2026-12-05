// SAMPLE DATA ONLY. Prices are round sample values, organiser brands are placeholders.
import type { Booking, Category, PointsTx, Referral, Region, Resort, Tour } from "@/lib/types";

const L = (ru: string, tr: string, en: string) => ({ ru, tr, en });

export const regions: Region[] = [{ slug: "antalya", name: L("Анталья", "Antalya", "Antalya") }];

export const resorts: Resort[] = [
  { slug: "kemer", region: "antalya", name: L("Кемер", "Kemer", "Kemer"), known: L("Горы Тавра у самого моря, яхты, канатная дорога на Тахталы", "Denize inen Toroslar, tekneler, Tahtalı teleferiği", "Taurus peaks over the sea, boats, the Tahtalı cable car") },
  { slug: "antalya", region: "antalya", name: L("Анталья", "Antalya", "Antalya"), known: L("Старый город Калеичи и водопады Дюден", "Kaleiçi ve Düden şelaleleri", "The Kaleiçi old town and the Düden waterfalls") },
  { slug: "belek", region: "antalya", name: L("Белек", "Belek", "Belek"), known: L("Широкие пляжи, а рядом античные Перге и Аспендос", "Geniş plajlar, yakınında Perge ve Aspendos", "Wide beaches, with Perge and Aspendos close by") },
  { slug: "side", region: "antalya", name: L("Сиде", "Side", "Side"), known: L("Храм Аполлона у воды и река Манавгат", "Su kenarında Apollon Tapınağı ve Manavgat Irmağı", "The Temple of Apollo by the water and the Manavgat river") },
  { slug: "alanya", region: "antalya", name: L("Алания", "Alanya", "Alanya"), known: L("Крепость на мысе и пещера Дамлаташ", "Burundaki kale ve Damlataş Mağarası", "The castle on the headland and Damlataş cave") },
];

export const categories: Category[] = [
  { slug: "sea", name: L("Море", "Deniz", "Sea") },
  { slug: "nature", name: L("Природа", "Doğa", "Nature") },
  { slug: "history", name: L("История", "Tarih", "History") },
  { slug: "active", name: L("Активные", "Aktif", "Active") },
];

const cancel24 = L("Бесплатно за 24 часа до сбора, позже удерживается 100%.", "Alıştan 24 saat öncesine kadar ücretsiz, sonrası %100 kesinti.", "Free until 24 hours before pickup, 100% charged after that.");
const cancel48 = L("Бесплатно за 48 часов до сбора, позже удерживается 50%.", "Alıştan 48 saat öncesine kadar ücretsiz, sonrası %50 kesinti.", "Free until 48 hours before pickup, 50% charged after that.");
const water = L("Вода", "Su", "Water");
const hat = L("Головной убор", "Şapka", "A hat");
const swim = L("Купальник и полотенце", "Mayo ve havlu", "Swimwear and a towel");
const passport = L("Паспорт или его фото", "Pasaport veya fotoğrafı", "Passport or a photo of it");
const transfer = L("Трансфер от отеля и обратно", "Otelden alış ve dönüş", "Hotel pickup and drop-off");
const lunch = L("Обед", "Öğle yemeği", "Lunch");
const guide = L("Гид", "Rehber", "Guide");
const drinks = L("Напитки", "İçecekler", "Drinks");
const tickets = L("Входные билеты в музеи", "Müze giriş biletleri", "Museum entry tickets");
const photo = L("Фото и видео от организатора", "Organizatörün foto ve videoları", "The organiser's photos and video");

const o = (id: string, brand: string, adult: number, child: number, infant: number, cancellation = cancel24) => ({
  id, brand, currency: "EUR" as const, partnerPrice: { adult, child, infant }, cancellation, priceUpdatedAt: "2026-11-20",
});

export const tours: Tour[] = [
  {
    slug: "tahtali-cable-car", resort: "kemer", category: "nature",
    title: L("Тахталы: канатная дорога на 2365 метров", "Tahtalı: 2365 metreye teleferik", "Tahtalı: the cable car to 2,365 metres"),
    short: L("Подъём над облаками и вид на всё побережье Кемера.", "Bulutların üstüne çıkış ve tüm Kemer kıyısı manzarası.", "A ride above the clouds with the whole Kemer coast below."),
    program: [L("Сбор от отелей и дорога к нижней станции", "Otellerden alış ve alt istasyona yolculuk", "Pickup and the drive to the lower station"), L("Подъём на вершину, около 10 минут", "Zirveye çıkış, yaklaşık 10 dakika", "The ride up, about 10 minutes"), L("Свободное время на смотровой площадке", "Seyir terasında serbest zaman", "Free time on the viewing terrace")],
    includes: [transfer, L("Билет на канатную дорогу", "Teleferik bileti", "Cable car ticket")], excludes: [lunch, drinks], bring: [L("Тёплая кофта: наверху холодно", "Kalın bir üst: zirve soğuktur", "A warm layer: it is cold at the top"), passport],
    limits: L("Не рекомендуется при болезнях сердца.", "Kalp rahatsızlığında önerilmez.", "Not advised with heart conditions."),
    days: [1, 2, 3, 4, 5, 6, 0], pickup: "08:30–09:10", durationHours: 5, languages: ["RU", "EN", "DE"],
    offers: [o("off-tah-a", "Organizer A", 60, 30, 0), o("off-tah-b", "Organizer B", 55, 28, 0, cancel48)],
  },
  {
    slug: "kemer-yacht", resort: "kemer", category: "sea",
    title: L("Яхта вдоль бухт Кемера", "Kemer koylarında tekne turu", "A boat along the Kemer bays"),
    short: L("Три остановки для купания, обед на борту.", "Üç yüzme molası, teknede öğle yemeği.", "Three swim stops and lunch on board."),
    program: [L("Отплытие из гавани Кемера", "Kemer limanından kalkış", "Departure from Kemer harbour"), L("Остановки в бухтах для купания", "Koylarda yüzme molaları", "Swim stops in the bays"), L("Обед на борту и возвращение", "Teknede öğle yemeği ve dönüş", "Lunch on board and the way back")],
    includes: [transfer, lunch, L("Безалкогольные напитки", "Alkolsüz içecekler", "Soft drinks")], excludes: [photo], bring: [swim, hat, L("Солнцезащитный крем", "Güneş kremi", "Sunscreen")],
    limits: L("Младенцы бесплатно, без отдельного места.", "Bebekler ücretsiz, ayrı yer verilmez.", "Infants free, without their own seat."),
    days: [1, 3, 5, 0], pickup: "09:00–09:30", durationHours: 7, languages: ["RU", "EN"],
    offers: [o("off-yac-a", "Organizer C", 35, 18, 0)],
  },
  {
    slug: "taurus-jeep", resort: "kemer", category: "active",
    title: L("Джип-сафари в горах Тавра", "Toros dağlarında jip safari", "Jeep safari in the Taurus mountains"),
    short: L("Горные деревни, река для купания, обед у форели.", "Dağ köyleri, yüzme molası, alabalık öğle yemeği.", "Mountain villages, a river swim, trout for lunch."),
    program: [L("Сбор и колонна джипов в горы", "Alış ve dağlara jip konvoyu", "Pickup and the jeep convoy into the hills"), L("Остановка у горной реки", "Dağ nehrinde mola", "A stop at a mountain river"), L("Обед в деревне", "Köyde öğle yemeği", "Lunch in a village")],
    includes: [transfer, lunch, guide], excludes: [drinks], bring: [L("Одежда, которую не жалко", "Kirlenebilecek kıyafet", "Clothes you do not mind getting dusty"), swim],
    limits: L("Детям с 4 лет. Беременным не рекомендуется.", "4 yaş ve üzeri. Hamilelere önerilmez.", "Ages 4 and up. Not advised during pregnancy."),
    days: [2, 4, 6], pickup: "08:00–08:40", durationHours: 8, languages: ["RU", "EN", "TR"],
    offers: [o("off-jeep-a", "Organizer A", 40, 20, 0)],
  },
  {
    slug: "kaleici-duden", resort: "antalya", category: "history",
    title: L("Калеичи и водопады Дюден", "Kaleiçi ve Düden şelaleleri", "Kaleiçi and the Düden waterfalls"),
    short: L("Старый город, ворота Адриана и водопад, падающий в море.", "Eski şehir, Hadrian Kapısı ve denize dökülen şelale.", "The old town, Hadrian's Gate and a waterfall falling into the sea."),
    program: [L("Ворота Адриана и прогулка по Калеичи", "Hadrian Kapısı ve Kaleiçi yürüyüşü", "Hadrian's Gate and a walk through Kaleiçi"), L("Старая гавань, свободное время", "Eski liman, serbest zaman", "The old harbour, free time"), L("Нижний водопад Дюден", "Aşağı Düden Şelalesi", "The Lower Düden waterfall")],
    includes: [transfer, guide], excludes: [lunch, tickets], bring: [L("Удобная обувь", "Rahat ayakkabı", "Comfortable shoes"), hat],
    limits: L("Без ограничений.", "Kısıtlama yok.", "No restrictions."),
    days: [1, 2, 3, 4, 5, 6], pickup: "09:00–09:40", durationHours: 6, languages: ["RU", "EN", "DE", "TR"],
    offers: [o("off-kal-a", "Organizer B", 30, 15, 0)],
  },
  {
    slug: "pamukkale", resort: "antalya", category: "history",
    title: L("Памуккале и Иераполис за один день", "Bir günde Pamukkale ve Hierapolis", "Pamukkale and Hierapolis in a day"),
    short: L("Белые травертины и античный город. Ранний выезд.", "Beyaz travertenler ve antik kent. Erken çıkış.", "White travertines and the ancient city. An early start."),
    program: [L("Выезд ночью, завтрак в пути", "Gece çıkış, yolda kahvaltı", "Night departure, breakfast on the way"), L("Иераполис и травертины", "Hierapolis ve travertenler", "Hierapolis and the travertines"), L("Обед и дорога обратно", "Öğle yemeği ve dönüş", "Lunch and the drive back")],
    includes: [transfer, L("Завтрак и обед", "Kahvaltı ve öğle yemeği", "Breakfast and lunch"), guide], excludes: [L("Античный бассейн", "Antik havuz", "The antique pool"), tickets], bring: [passport, L("Тапочки для травертинов", "Travertenler için terlik", "Sandals for the travertines")],
    limits: L("Долгая дорога, около 4 часов в одну сторону.", "Uzun yol, tek yön yaklaşık 4 saat.", "A long drive, about 4 hours each way."),
    days: [2, 5], pickup: "04:30–05:15", durationHours: 16, languages: ["RU", "EN"],
    offers: [o("off-pam-a", "Organizer D", 70, 35, 0, cancel48)],
  },
  {
    slug: "perge-aspendos", resort: "belek", category: "history",
    title: L("Перге и театр Аспендос", "Perge ve Aspendos tiyatrosu", "Perge and the Aspendos theatre"),
    short: L("Римский город и театр, где до сих пор дают концерты.", "Roma kenti ve hâlâ konser verilen tiyatro.", "A Roman city and a theatre that still hosts concerts."),
    program: [L("Античный город Перге", "Perge antik kenti", "The ancient city of Perge"), L("Обед в ресторане", "Restoranda öğle yemeği", "Lunch at a restaurant"), L("Театр Аспендос и акведук", "Aspendos tiyatrosu ve su kemeri", "The Aspendos theatre and aqueduct")],
    includes: [transfer, lunch, guide], excludes: [tickets, drinks], bring: [hat, water],
    limits: L("Много ходьбы по камням.", "Taşlık zeminde çok yürüyüş.", "Lots of walking on stone."),
    days: [1, 4, 6], pickup: "08:30–09:15", durationHours: 8, languages: ["RU", "EN", "DE"],
    offers: [o("off-per-a", "Organizer B", 45, 22, 0)],
  },
  {
    slug: "koprulu-rafting", resort: "belek", category: "active",
    title: L("Рафтинг в каньоне Кёпрюлю", "Köprülü Kanyonu'nda rafting", "Rafting in the Köprülü canyon"),
    short: L("14 км по реке с инструктором, обед у воды.", "Eğitmenle 14 km nehir, su kenarında öğle yemeği.", "14 km of river with an instructor, lunch by the water."),
    program: [L("Инструктаж и экипировка", "Eğitim ve ekipman", "Briefing and kit"), L("Сплав по реке", "Nehirde rafting", "The run down the river"), L("Обед и возвращение", "Öğle yemeği ve dönüş", "Lunch and the way back")],
    includes: [transfer, lunch, L("Снаряжение и страховка", "Ekipman ve sigorta", "Kit and insurance")], excludes: [photo, drinks], bring: [swim, L("Обувь, которую можно намочить", "Islanabilecek ayakkabı", "Shoes that can get wet")],
    limits: L("Детям с 6 лет. Нужно уметь держаться на воде.", "6 yaş ve üzeri. Suda durabilmek gerekir.", "Ages 6 and up. Guests must be able to stay afloat."),
    days: [0, 1, 2, 3, 4, 5, 6], pickup: "08:00–08:45", durationHours: 8, languages: ["RU", "EN", "TR"],
    offers: [o("off-raf-a", "Organizer A", 30, 15, 0), o("off-raf-c", "Organizer C", 32, 16, 0, cancel48)],
  },
  {
    slug: "manavgat-river", resort: "side", category: "sea",
    title: L("Манавгат: водопад и речная прогулка", "Manavgat: şelale ve nehir turu", "Manavgat: the waterfall and a river cruise"),
    short: L("Корабль по реке до устья, базар и водопад.", "Nehirde gemiyle denize kadar, pazar ve şelale.", "A river boat to the sea, the market and the waterfall."),
    program: [L("Водопад Манавгат", "Manavgat Şelalesi", "The Manavgat waterfall"), L("Базар по понедельникам", "Pazartesi pazarı", "The Monday market"), L("Прогулка на корабле до устья реки", "Gemiyle nehir ağzına gezi", "A boat trip to the river mouth")],
    includes: [transfer, lunch], excludes: [drinks], bring: [swim, hat],
    limits: L("Без ограничений.", "Kısıtlama yok.", "No restrictions."),
    days: [1, 3, 5], pickup: "09:00–09:45", durationHours: 7, languages: ["RU", "EN", "DE"],
    offers: [o("off-man-a", "Organizer D", 30, 15, 0)],
  },
  {
    slug: "side-evening", resort: "side", category: "history",
    title: L("Вечерний античный Сиде", "Akşam antik Side", "Ancient Side at dusk"),
    short: L("Храм Аполлона на закате и ужин в гавани.", "Gün batımında Apollon Tapınağı ve limanda akşam yemeği.", "The Temple of Apollo at sunset and dinner by the harbour."),
    program: [L("Античный театр", "Antik tiyatro", "The ancient theatre"), L("Храм Аполлона на закате", "Gün batımında Apollon Tapınağı", "The Temple of Apollo at sunset"), L("Свободное время в гавани", "Limanda serbest zaman", "Free time by the harbour")],
    includes: [transfer, guide], excludes: [L("Ужин", "Akşam yemeği", "Dinner"), tickets], bring: [L("Лёгкая кофта", "İnce bir üst", "A light layer")],
    limits: L("Без ограничений.", "Kısıtlama yok.", "No restrictions."),
    days: [2, 4, 6], pickup: "16:30–17:10", durationHours: 5, languages: ["RU", "EN"],
    offers: [o("off-sid-a", "Organizer B", 25, 12, 0)],
  },
  {
    slug: "alanya-castle", resort: "alanya", category: "history",
    title: L("Крепость Алании и пещера Дамлаташ", "Alanya Kalesi ve Damlataş Mağarası", "Alanya castle and Damlataş cave"),
    short: L("Стены на мысе, Красная башня и сталактитовая пещера.", "Burundaki surlar, Kızıl Kule ve damlataş mağarası.", "Walls on the headland, the Red Tower and a stalactite cave."),
    program: [L("Подъём к крепости", "Kaleye çıkış", "Up to the castle"), L("Красная башня и верфь", "Kızıl Kule ve tersane", "The Red Tower and the shipyard"), L("Пещера Дамлаташ", "Damlataş Mağarası", "Damlataş cave")],
    includes: [transfer, guide], excludes: [tickets, lunch], bring: [L("Удобная обувь", "Rahat ayakkabı", "Comfortable shoes"), water],
    limits: L("Много ступеней.", "Çok sayıda basamak.", "Many steps."),
    days: [1, 2, 3, 4, 5], pickup: "09:00–09:30", durationHours: 5, languages: ["RU", "EN", "DE"],
    offers: [o("off-ala-a", "Organizer C", 28, 14, 0)],
  },
  {
    slug: "alanya-boat", resort: "alanya", category: "sea",
    title: L("Морская прогулка вокруг мыса Алании", "Alanya burnu çevresinde tekne turu", "A boat around the Alanya headland"),
    short: L("Пещеры с моря, пляж Клеопатры и купание.", "Denizden mağaralar, Kleopatra plajı ve yüzme.", "The caves from the sea, Cleopatra beach and a swim."),
    program: [L("Отплытие из гавани", "Limandan kalkış", "Departure from the harbour"), L("Пещеры влюблённых и пиратов", "Aşıklar ve Korsanlar mağaraları", "The Lovers' and Pirates' caves"), L("Купание у пляжа Клеопатры", "Kleopatra plajında yüzme", "A swim off Cleopatra beach")],
    includes: [transfer, lunch], excludes: [drinks, photo], bring: [swim, L("Солнцезащитный крем", "Güneş kremi", "Sunscreen")],
    limits: L("Младенцы бесплатно.", "Bebekler ücretsiz.", "Infants free."),
    days: [0, 2, 4, 6], pickup: "09:30–10:00", durationHours: 6, languages: ["RU", "EN"],
    offers: [o("off-alb-a", "Organizer C", 25, 12, 0)],
  },
  {
    slug: "sapadere-canyon", resort: "alanya", category: "nature",
    title: L("Каньон Сападере", "Sapadere Kanyonu", "The Sapadere canyon"),
    short: L("Тропа над ледяной рекой и горная деревня.", "Buz gibi nehrin üstünde patika ve dağ köyü.", "A path above an ice-cold river and a mountain village."),
    program: [L("Дорога в горы", "Dağlara yolculuk", "The drive into the hills"), L("Прогулка по каньону", "Kanyon yürüyüşü", "A walk through the canyon"), L("Обед в деревне", "Köyde öğle yemeği", "Lunch in the village")],
    includes: [transfer, lunch, tickets], excludes: [drinks], bring: [L("Обувь на нескользкой подошве", "Kaymayan ayakkabı", "Non-slip shoes"), water],
    limits: L("Детям с 3 лет.", "3 yaş ve üzeri.", "Ages 3 and up."),
    days: [1, 3, 5], pickup: "08:30–09:00", durationHours: 7, languages: ["RU", "TR"],
    offers: [o("off-sap-a", "Organizer D", 35, 18, 0)],
  },
];

export const getTour = (slug: string) => tours.find((t) => t.slug === slug);
export const findOffer = (offerId: string) => {
  for (const t of tours) { const of = t.offers.find((x) => x.id === offerId); if (of) return { tour: t, offer: of }; }
  return undefined;
};
export const fromPrice = (t: Tour) => Math.min(...t.offers.map((x) => x.partnerPrice.adult));

/** Tomorrow's departures board on the landing: sample rows. */
export const departures = [
  { time: "04:30", tour: "pamukkale", seats: "few" as const },
  { time: "08:00", tour: "koprulu-rafting", seats: "ok" as const },
  { time: "08:30", tour: "tahtali-cable-car", seats: "ok" as const },
  { time: "09:00", tour: "kemer-yacht", seats: "few" as const },
  { time: "09:00", tour: "alanya-castle", seats: "ok" as const },
  { time: "16:30", tour: "side-evening", seats: "none" as const },
];

export const partner = { firstName: "Elena", lastName: "Example", email: "partner@example.com", phone: "+90 500 000 00 00", region: "Kemer", company: "Example Travel", referralCode: "ELENA-24", points: 0 };

export const bookings: Booking[] = [
  { id: "b1", number: "ANT-26-004821", tourSlug: "koprulu-rafting", offerId: "off-raf-a", date: "2026-12-05", pickupTime: "08:20", adults: 2, children: 1, infants: 0, leadName: "Ivan Example", phone: "+7 900 000 00 00", hotel: "Example Resort Kemer", room: "214", touristLanguage: "RU", status: "confirmed", payment: "pay_on_tour", currency: "EUR", partnerTotal: 75, pointsUsed: 0, amountDue: 75, createdAt: "2026-11-28" },
  { id: "b2", number: "ANT-26-004822", tourSlug: "tahtali-cable-car", offerId: "off-tah-a", date: "2026-12-06", pickupTime: "08:45", adults: 2, children: 0, infants: 1, leadName: "Anna Example", phone: "+7 900 000 00 01", hotel: "Example Hotel Beldibi", touristLanguage: "RU", status: "pending_confirmation", payment: "unpaid", currency: "EUR", partnerTotal: 120, pointsUsed: 10, amountDue: 110, createdAt: "2026-12-01" },
  { id: "b3", number: "ANT-26-004810", tourSlug: "kaleici-duden", offerId: "off-kal-a", date: "2026-11-24", pickupTime: "09:10", adults: 4, children: 0, infants: 0, leadName: "Mark Example", phone: "+44 7000 000000", hotel: "Example Palace Lara", touristLanguage: "EN", status: "completed", payment: "paid", currency: "EUR", partnerTotal: 120, pointsUsed: 0, amountDue: 120, createdAt: "2026-11-20" },
  { id: "b4", number: "ANT-26-004799", tourSlug: "kemer-yacht", offerId: "off-yac-a", date: "2026-11-18", pickupTime: "09:15", adults: 2, children: 2, infants: 0, leadName: "Olga Example", phone: "+7 900 000 00 02", hotel: "Example Club Kemer", touristLanguage: "RU", status: "cancelled_by_organizer", payment: "refunded", currency: "EUR", partnerTotal: 106, pointsUsed: 0, amountDue: 106, createdAt: "2026-11-15" },
  { id: "b5", number: "ANT-26-004830", tourSlug: "perge-aspendos", offerId: "off-per-a", date: "2026-12-09", pickupTime: "08:50", adults: 3, children: 0, infants: 0, leadName: "Sergey Example", phone: "+7 900 000 00 03", hotel: "Example Golf Belek", touristLanguage: "RU", status: "confirmed", payment: "paid", currency: "EUR", partnerTotal: 135, pointsUsed: 0, amountDue: 135, createdAt: "2026-12-02" },
];
export const getBooking = (id: string) => bookings.find((b) => b.id === id);

export const pointsLedger: PointsTx[] = [
  { id: "p6", date: "2026-12-01", type: "redeem", amount: -10, status: "used", source: "ANT-26-004822" },
  { id: "p5", date: "2026-11-30", type: "referral_earn", amount: 12, status: "pending", source: "ANT-26-004851" },
  { id: "p4", date: "2026-11-26", type: "referral_earn", amount: 18, status: "active", source: "ANT-26-004812" },
  { id: "p3", date: "2026-11-19", type: "refund_clawback", amount: -6, status: "cancelled", source: "ANT-26-004790" },
  { id: "p2", date: "2026-11-12", type: "referral_earn", amount: 6, status: "cancelled", source: "ANT-26-004790" },
  { id: "p1", date: "2026-11-05", type: "referral_earn", amount: 24, status: "active", source: "ANT-26-004760" },
];

/** Balances derived from the ledger, never stored. */
export const pointsSummary = (ledger: PointsTx[]) => {
  const sum = (f: (t: PointsTx) => boolean) => ledger.filter(f).reduce((a, t) => a + t.amount, 0);
  const earnedActive = sum((t) => t.amount > 0 && t.status === "active");
  const used = -sum((t) => t.type === "redeem");
  return {
    available: earnedActive - used,
    pending: sum((t) => t.amount > 0 && t.status === "pending"),
    used,
    cancelled: sum((t) => t.amount > 0 && (t.status === "cancelled" || t.status === "expired")),
  };
};

export const referrals: Referral[] = [
  { name: "Murat Example", registeredAt: "2026-10-14", status: "active", completed: 6, points: 48 },
  { name: "Daria Example", registeredAt: "2026-11-02", status: "active", completed: 1, points: 12 },
  { name: "Can Example", registeredAt: "2026-11-27", status: "pending", completed: 0, points: 0 },
];
