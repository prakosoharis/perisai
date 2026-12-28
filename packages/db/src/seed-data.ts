/**
 * Demo seed. EVERY person, phone number, address, price and statistic here is
 * SAMPLE DATA for the demo; none of it describes a real client or crew member.
 *
 * Times are wall-clock times in Kuala Lumpur on the day the seed runs
 * (`day: 0` = today, `day: 1` = tomorrow). Statuses describe the day as the
 * dashboard design shows it, around 14:20.
 */
import { brand, type ServiceKey } from '@perisai/config';

export const DEMO_EMAIL_DOMAIN = 'perisai.example';

export interface SeedUser {
  key: string;
  fullName: string;
  displayName: string;
  phone: string;
}

export interface SeedCrew extends SeedUser {
  code: string;
  roleTitle: string;
  bio: string;
  yearsSecurity: number;
  yearsCompany: number;
  certifications: string[];
  languages: string[];
  gender: 'female' | 'male';
  services: ServiceKey[];
  dressCodes: string[];
  childrenCleared: boolean;
  homeArea: string;
  homeLat: number;
  homeLng: number;
  onDuty: boolean;
  dutySince?: string;
  lastShiftEndHoursAgo: number;
}

export interface SeedClient extends SeedUser {
  accountNote?: string;
}

export interface SeedStop {
  label: string;
  area: string;
  address: string;
  lat: number;
  lng: number;
}

export interface SeedJob {
  code: string;
  client: string;
  service: ServiceKey;
  mode: 'hourly' | 'single_trip' | 'repeat';
  rider: 'me' | 'someone_else' | 'children';
  day: number;
  start: string;
  end: string;
  endDay?: number;
  status: 'needs_crew' | 'scheduled' | 'en_route' | 'handover' | 'in_progress' | 'completed' | 'cancelled';
  crew: string[];
  price: number;
  pickupArea: string;
  stops: SeedStop[];
  dressCode?: string;
  vehicle?: string;
  note?: string;
  tags?: string[];
  clientAlias?: string;
  passengerName?: string;
  passengerPhone?: string;
  children?: { name: string; school: string }[];
  femaleOfficerRequested?: boolean;
  /** Weekdays (1 = Monday) and daily slots; the seed plans four weeks from today. */
  recurrence?: { weekdays: number[]; slots: { start: string; end: string }[] };
  crewNeeded?: number;
  languagesNeeded?: string[];
  /** A finished trip's return report, expenses and whether its invoice is paid. */
  finished?: {
    odometerEndKm: number;
    fuelEnd: 'empty' | 'quarter' | 'half' | 'three_quarters' | 'full';
    keysHanded: string;
    completed: string;
    parking: number[];
    paid: boolean;
  };
  /** What crew recorded at car handover, when the job has started. */
  handover?: { odometerKm: number; fuel: 'empty' | 'quarter' | 'half' | 'three_quarters' | 'full'; marks?: string };
}

export const opsUsers: SeedUser[] = [
  { key: 'aisyah', fullName: 'Aisyah Hamid', displayName: 'Aisyah', phone: '+60 12-610 4471' },
];

export const clients: SeedClient[] = [
  { key: 'sofia', fullName: 'Sofia Aziz', displayName: 'Sofia A.', phone: '+60 12-345 6789' },
  { key: 'lim', fullName: 'Lim Wei Ling', displayName: 'Lim family', phone: '+60 16-221 9034' },
  {
    key: 'tanholdings',
    fullName: 'Jenny Tan (Tan Holdings)',
    displayName: 'Tan Holdings',
    phone: '+60 3-2011 5520',
    accountNote: 'Tan Holdings, corporate account',
  },
  { key: 'daniell', fullName: 'Daniel Lee', displayName: 'Daniel L.', phone: '+60 17-882 1450' },
  { key: 'meiling', fullName: 'Chong Mei Ling', displayName: 'Mei Ling C.', phone: '+60 12-907 3318' },
  { key: 'vip07', fullName: 'Nadia Rahman', displayName: 'Nadia R.', phone: '+60 19-300 7707' },
  {
    key: 'mutiara',
    fullName: 'Mutiara Gold Sdn Bhd',
    displayName: 'Mutiara Gold',
    phone: '+60 3-2142 8812',
    accountNote: 'Jeweller, corporate account',
  },
  {
    key: 'teras',
    fullName: 'Teras Mining Sdn Bhd',
    displayName: 'Teras Mining',
    phone: '+60 3-4252 6610',
    accountNote: 'Mining, corporate account',
  },
];

const KL = { lat: 3.139, lng: 101.6869 };

export const crew: SeedCrew[] = [
  {
    key: 'hafiz',
    fullName: 'Hafiz Rahim',
    displayName: 'Hafiz R.',
    phone: '+60 12-511 0231',
    code: 'P-0231',
    roleTitle: 'Licensed security driver',
    bio: 'Hafiz has driven families and business guests around Kuala Lumpur for five years. He is calm on the road, always early, and keeps what he hears in the car to himself.',
    yearsSecurity: 9,
    yearsCompany: 5,
    certifications: ['KDN vetted', 'First aid certified'],
    languages: ['Malay', 'English'],
    gender: 'male',
    services: ['private_driver', 'secure_escort'],
    dressCodes: ['Smart casual', 'Formal suit'],
    childrenCleared: false,
    homeArea: 'Kelana Jaya',
    homeLat: 3.1035,
    homeLng: 101.5956,
    onDuty: true,
    dutySince: '07:40',
    lastShiftEndHoursAgo: 38,
  },
  {
    key: 'kumar',
    fullName: 'Kumar Subramaniam',
    displayName: 'Kumar S.',
    phone: '+60 12-388 0187',
    code: 'P-0187',
    roleTitle: 'Licensed security officer',
    bio: 'Kumar plans every escort route in advance and checks it again on the day. He is quiet, watchful and clear on the radio.',
    yearsSecurity: 14,
    yearsCompany: 6,
    certifications: ['KDN vetted', 'First aid certified', 'Cash-in-transit trained'],
    languages: ['Tamil', 'Malay', 'English'],
    gender: 'male',
    services: ['private_driver', 'secure_escort', 'close_protection'],
    dressCodes: ['Smart casual', 'Formal suit', 'Uniform'],
    childrenCleared: false,
    homeArea: 'Brickfields',
    homeLat: 3.1291,
    homeLng: 101.6847,
    onDuty: true,
    dutySince: '12:30',
    lastShiftEndHoursAgo: 20,
  },
  {
    key: 'daniel',
    fullName: 'Daniel Tan',
    displayName: 'Daniel T.',
    phone: '+60 16-702 0244',
    code: 'P-0244',
    roleTitle: 'Licensed security driver',
    bio: 'Daniel looks after corporate guests and airport arrivals. He is punctual, discreet and at ease with first-time visitors to Malaysia.',
    yearsSecurity: 7,
    yearsCompany: 3,
    certifications: ['KDN vetted', 'First aid certified'],
    languages: ['Mandarin', 'Cantonese', 'English', 'Malay'],
    gender: 'male',
    services: ['private_driver', 'secure_escort'],
    dressCodes: ['Smart casual', 'Formal suit'],
    childrenCleared: false,
    homeArea: 'Cheras',
    homeLat: 3.1068,
    homeLng: 101.7262,
    onDuty: true,
    dutySince: '13:00',
    lastShiftEndHoursAgo: 16,
  },
  {
    key: 'siti',
    fullName: 'Siti Norazlin',
    displayName: 'Siti N.',
    phone: '+60 13-640 1129',
    code: 'P-0268',
    roleTitle: 'Licensed security driver',
    bio: 'Siti specialises in airport meet and greet and family travel. She is warm with guests and firm about safety.',
    yearsSecurity: 6,
    yearsCompany: 4,
    certifications: ['KDN vetted', 'First aid certified', 'Child safeguarding trained'],
    languages: ['Malay', 'English', 'Mandarin'],
    gender: 'female',
    services: ['private_driver'],
    dressCodes: ['Smart casual', 'Formal suit'],
    childrenCleared: true,
    homeArea: 'Puchong',
    homeLat: 3.0329,
    homeLng: 101.6188,
    onDuty: true,
    dutySince: '07:30',
    lastShiftEndHoursAgo: 22,
  },
  {
    key: 'azlan',
    fullName: 'Azlan Mokhtar',
    displayName: 'Azlan M.',
    phone: '+60 11-2104 5590',
    code: 'P-0203',
    roleTitle: 'Licensed security driver',
    bio: 'Azlan knows every shortcut in the Klang Valley. He is steady in traffic and keeps the car spotless.',
    yearsSecurity: 11,
    yearsCompany: 5,
    certifications: ['KDN vetted', 'First aid certified', 'Defensive driving'],
    languages: ['Malay', 'English'],
    gender: 'male',
    services: ['private_driver', 'secure_escort'],
    dressCodes: ['Smart casual', 'Formal suit'],
    childrenCleared: false,
    homeArea: 'Titiwangsa',
    homeLat: 3.1781,
    homeLng: 101.7053,
    onDuty: true,
    dutySince: '09:00',
    lastShiftEndHoursAgo: 40,
  },
  {
    key: 'nurul',
    fullName: 'Nurul Aina',
    displayName: 'Nurul A.',
    phone: '+60 12-733 4402',
    code: 'P-0255',
    roleTitle: 'Licensed security driver',
    bio: 'Nurul drives the same families every week and knows each school gate by heart. Parents trust her to keep to the plan.',
    yearsSecurity: 5,
    yearsCompany: 3,
    certifications: ['KDN vetted', 'First aid certified', 'Child safeguarding trained'],
    languages: ['Malay', 'English'],
    gender: 'female',
    services: ['private_driver'],
    dressCodes: ['Smart casual'],
    childrenCleared: true,
    homeArea: 'Mont Kiara',
    homeLat: 3.1685,
    homeLng: 101.6505,
    onDuty: true,
    dutySince: '06:15',
    lastShiftEndHoursAgo: 18,
  },
  {
    key: 'rahman',
    fullName: 'Rahman Kassim',
    displayName: 'Rahman K.',
    phone: '+60 19-221 0144',
    code: 'P-0144',
    roleTitle: 'Licensed close protection officer',
    bio: 'Rahman leads close protection teams at events and on multi-day visits. He reads a room quickly and stays out of the photo.',
    yearsSecurity: 16,
    yearsCompany: 7,
    certifications: ['KDN vetted', 'First aid certified', 'Close protection licence'],
    languages: ['Malay', 'English', 'Arabic'],
    gender: 'male',
    services: ['secure_escort', 'close_protection'],
    dressCodes: ['Formal suit', 'Smart casual'],
    childrenCleared: false,
    homeArea: 'Ampang',
    homeLat: 3.1579,
    homeLng: 101.7616,
    onDuty: true,
    dutySince: '10:30',
    lastShiftEndHoursAgo: 30,
  },
  {
    key: 'lee',
    fullName: 'Lee Wei Jie',
    displayName: 'Lee W.',
    phone: '+60 12-480 0291',
    code: 'P-0291',
    roleTitle: 'Licensed close protection officer',
    bio: 'Lee works alongside senior officers on protection details. He is precise about timings and handovers.',
    yearsSecurity: 8,
    yearsCompany: 2,
    certifications: ['KDN vetted', 'First aid certified', 'Close protection licence'],
    languages: ['Mandarin', 'English', 'Malay'],
    gender: 'male',
    services: ['secure_escort', 'close_protection'],
    dressCodes: ['Formal suit', 'Smart casual'],
    childrenCleared: false,
    homeArea: 'Sri Petaling',
    homeLat: 3.0687,
    homeLng: 101.6878,
    onDuty: true,
    dutySince: '10:30',
    lastShiftEndHoursAgo: 26,
  },
  {
    key: 'faizal',
    fullName: 'Faizal Ahmad',
    displayName: 'Faizal A.',
    phone: '+60 13-905 0176',
    code: 'P-0176',
    roleTitle: 'Licensed security officer',
    bio: 'Faizal escorts site visits outside the city and plans rest stops and fallback routes before every trip.',
    yearsSecurity: 12,
    yearsCompany: 6,
    certifications: ['KDN vetted', 'First aid certified', 'Defensive driving'],
    languages: ['Malay', 'English'],
    gender: 'male',
    services: ['private_driver', 'secure_escort'],
    dressCodes: ['Smart casual', 'Uniform'],
    childrenCleared: false,
    homeArea: 'Setapak',
    homeLat: 3.2006,
    homeLng: 101.7259,
    onDuty: true,
    dutySince: '13:00',
    lastShiftEndHoursAgo: 44,
  },
  {
    key: 'ravi',
    fullName: 'Ravi Krishnan',
    displayName: 'Ravi K.',
    phone: '+60 16-330 0219',
    code: 'P-0219',
    roleTitle: 'Licensed security officer',
    bio: 'Ravi pairs with escort leads on long-distance trips. He is calm under pressure and careful with paperwork.',
    yearsSecurity: 9,
    yearsCompany: 4,
    certifications: ['KDN vetted', 'First aid certified'],
    languages: ['Tamil', 'Malay', 'English'],
    gender: 'male',
    services: ['private_driver', 'secure_escort'],
    dressCodes: ['Smart casual', 'Uniform'],
    childrenCleared: false,
    homeArea: 'Klang',
    homeLat: 3.0449,
    homeLng: 101.4456,
    onDuty: true,
    dutySince: '13:00',
    lastShiftEndHoursAgo: 46,
  },
  // Eight more crew so the roster matches "11 of 18 on duty" on the dashboard.
  ...(
    [
      ['amir', 'Amir Hakim', 'Amir H.', 'P-0310', 'male', ['Malay', 'English'], true],
      ['grace', 'Grace Lim', 'Grace L.', 'P-0312', 'female', ['Mandarin', 'English', 'Malay'], false],
      ['suresh', 'Suresh Pillai', 'Suresh P.', 'P-0298', 'male', ['Tamil', 'English', 'Malay'], false],
      ['farah', 'Farah Zainal', 'Farah Z.', 'P-0305', 'female', ['Malay', 'English'], false],
      ['jason', 'Jason Chew', 'Jason C.', 'P-0277', 'male', ['Mandarin', 'Cantonese', 'English'], false],
      ['hana', 'Hana Ismail', 'Hana I.', 'P-0316', 'female', ['Malay', 'English', 'Japanese'], false],
      ['zul', 'Zulkifli Farid', 'Zul F.', 'P-0261', 'male', ['Malay', 'English'], false],
      ['priya', 'Priya Menon', 'Priya M.', 'P-0320', 'female', ['Malayalam', 'English', 'Malay'], false],
    ] as const
  ).map(
    ([key, fullName, displayName, code, gender, languages, onDuty], i): SeedCrew => ({
      key,
      fullName,
      displayName,
      phone: `+60 12-555 ${String(1000 + i * 137).padStart(4, '0')}`,
      code,
      roleTitle: 'Licensed security driver',
      bio: `${displayName.split(' ')[0]} drives private clients across Kuala Lumpur and Selangor, with a calm, punctual and discreet style.`,
      yearsSecurity: 4 + (i % 5),
      yearsCompany: 1 + (i % 3),
      certifications: ['KDN vetted', 'First aid certified'],
      languages: [...languages],
      gender,
      services: ['private_driver'],
      dressCodes: ['Smart casual'],
      childrenCleared: gender === 'female',
      homeArea: 'Kuala Lumpur',
      homeLat: KL.lat + ((i % 4) - 1.5) * 0.03,
      homeLng: KL.lng + ((i % 3) - 1) * 0.04,
      onDuty,
      dutySince: onDuty ? '08:00' : undefined,
      lastShiftEndHoursAgo: 14 + i * 3,
    }),
  ),
];

const place = {
  damansaraHome: {
    area: 'Damansara Heights',
    address: '18 Jalan Batai, Damansara Heights',
    lat: 3.1517,
    lng: 101.662,
  },
  pavilion: { area: 'Bukit Bintang', address: 'Pavilion KL, 168 Jalan Bukit Bintang', lat: 3.149, lng: 101.7134 },
  bangsarLunch: { area: 'Bangsar', address: 'Jalan Telawi 3, Bangsar Baru', lat: 3.1311, lng: 101.6709 },
  limHome: { area: 'Mont Kiara', address: '7 Jalan Kiara 2, Mont Kiara', lat: 3.1664, lng: 101.6521 },
  school: { area: 'Mont Kiara', address: 'Kiara Hills International School', lat: 3.1735, lng: 101.6489 },
  mutiaraShowroom: { area: 'Bukit Bintang', address: 'Mutiara Gold showroom, Jalan Sultan Ismail', lat: 3.1478, lng: 101.7089 },
  bankTunRazak: { area: 'Jalan Tun Razak', address: 'Bank vault entrance, Jalan Tun Razak', lat: 3.161, lng: 101.719 },
  klcc: { area: 'KLCC', address: 'Hotel lobby, Jalan Pinang, KLCC', lat: 3.1559, lng: 101.7139 },
  eventBukitBintang: { area: 'Bukit Bintang', address: 'Event hall, Jalan Bukit Bintang', lat: 3.1466, lng: 101.7108 },
  klia: { area: 'KLIA', address: 'KLIA Terminal 1, international arrivals', lat: 2.7456, lng: 101.7072 },
  bangsarHotel: { area: 'Bangsar', address: 'Hotel, Jalan Maarof, Bangsar', lat: 3.1387, lng: 101.6702 },
  daniellHome: { area: 'Bangsar South', address: 'Residence, Jalan Kerinchi, Bangsar South', lat: 3.1106, lng: 101.6655 },
  trx: { area: 'TRX', address: 'Restaurant, Tun Razak Exchange', lat: 3.142, lng: 101.718 },
  klSentral: { area: 'KL Sentral', address: 'KL Sentral drop-off, Jalan Stesen Sentral', lat: 3.1343, lng: 101.6865 },
  klccOffice: { area: 'KLCC', address: 'Office tower lobby, Jalan Ampang', lat: 3.1588, lng: 101.7142 },
  terasOffice: { area: 'Ampang', address: 'Teras Mining office, Jalan Ampang', lat: 3.1601, lng: 101.7457 },
  pahangSite: { area: 'Bentong, Pahang', address: 'Site office, Bentong, Pahang', lat: 3.522, lng: 101.908 },
};

const stop = (label: string, p: Omit<SeedStop, 'label'>): SeedStop => ({ label, ...p });

export const jobs: SeedJob[] = [
  // Yesterday's trip for Sofia, finished: the Trip complete screen, invoice and payment in the demo.
  {
    code: 'J-0495',
    client: 'sofia',
    service: 'private_driver',
    mode: 'hourly',
    rider: 'me',
    day: -1,
    start: '10:00',
    end: '15:00',
    status: 'completed',
    crew: ['hafiz'],
    price: 42_400,
    pickupArea: 'Damansara Heights',
    stops: [
      stop('Pickup at home', place.damansaraHome),
      stop('Stop 2, shopping at Pavilion KL', place.pavilion),
      stop('Stop 3, lunch in Bangsar', place.bangsarLunch),
      stop('Home', place.damansaraHome),
    ],
    dressCode: 'Smart casual',
    vehicle: "Client's Alphard",
    note: 'Errands and a family lunch',
    handover: { odometerKm: 31_870, fuel: 'full' },
    finished: { odometerEndKm: 31_908, fuelEnd: 'three_quarters', keysHanded: '15:02', completed: '15:04', parking: [800, 800, 800], paid: false },
  },
  {
    code: 'J-0500',
    client: 'lim',
    service: 'private_driver',
    mode: 'repeat',
    rider: 'children',
    day: 0,
    start: '06:45',
    end: '07:30',
    status: 'completed',
    crew: ['nurul'],
    price: 4_000,
    pickupArea: 'Mont Kiara',
    stops: [stop('Pickup at home', place.limHome), stop('School drop-off', place.school)],
    dressCode: 'Smart casual',
    vehicle: "Client's Honda Odyssey",
    children: [
      { name: 'Ethan Lim', school: 'Kiara Hills International School' },
      { name: 'Chloe Lim', school: 'Kiara Hills International School' },
    ],
    femaleOfficerRequested: true,
    recurrence: {
      weekdays: [1, 2, 3, 4, 5],
      slots: [
        { start: '06:45', end: '07:30' },
        { start: '13:30', end: '14:15' },
      ],
    },
    tags: ['school run'],
  },
  {
    code: 'J-0501',
    client: 'lim',
    service: 'private_driver',
    mode: 'repeat',
    rider: 'children',
    day: 0,
    start: '13:30',
    end: '14:15',
    status: 'completed',
    crew: ['nurul'],
    price: 4_000,
    pickupArea: 'Mont Kiara',
    stops: [stop('School pickup', place.school), stop('Home', place.limHome)],
    dressCode: 'Smart casual',
    vehicle: "Client's Honda Odyssey",
    children: [
      { name: 'Ethan Lim', school: 'Kiara Hills International School' },
      { name: 'Chloe Lim', school: 'Kiara Hills International School' },
    ],
    femaleOfficerRequested: true,
    recurrence: {
      weekdays: [1, 2, 3, 4, 5],
      slots: [
        { start: '06:45', end: '07:30' },
        { start: '13:30', end: '14:15' },
      ],
    },
    tags: ['school run'],
  },
  {
    code: 'J-0503',
    client: 'meiling',
    service: 'private_driver',
    mode: 'single_trip',
    rider: 'me',
    day: 0,
    start: '08:00',
    end: '08:45',
    status: 'completed',
    crew: ['siti'],
    price: 18_000,
    pickupArea: 'KL Sentral',
    stops: [stop('Pickup', place.klSentral), stop('Drop-off', place.klccOffice)],
    dressCode: 'Smart casual',
    vehicle: "Client's Mercedes E-Class",
  },
  {
    code: 'J-0507',
    client: 'vip07',
    service: 'close_protection',
    mode: 'hourly',
    rider: 'me',
    day: 0,
    start: '11:00',
    end: '21:00',
    status: 'in_progress',
    crew: ['rahman', 'lee'],
    price: 300_000,
    pickupArea: 'KLCC',
    stops: [stop('Hotel', place.klcc), stop('Event', place.eventBukitBintang), stop('Hotel', place.klcc)],
    dressCode: 'Formal suit',
    clientAlias: 'VIP-07',
    crewNeeded: 2,
    tags: ['event'],
  },
  {
    code: 'J-0509',
    client: 'sofia',
    service: 'private_driver',
    mode: 'hourly',
    rider: 'me',
    day: 0,
    start: '10:00',
    end: '15:00',
    status: 'in_progress',
    crew: ['hafiz'],
    price: 40_000,
    pickupArea: 'Damansara Heights',
    stops: [
      stop('Pickup at home', place.damansaraHome),
      stop('Stop 2, shopping at Pavilion KL', place.pavilion),
      stop('Stop 3, arisan lunch in Bangsar', place.bangsarLunch),
      stop('Home', place.damansaraHome),
    ],
    dressCode: 'Smart casual',
    vehicle: "Client's Alphard",
    note: 'Errands and a family lunch',
    tags: ['family', 'shopping'],
    handover: {
      odometerKm: 31_870,
      fuel: 'full',
      marks: 'Small scratch on the rear left bumper, circled on the rear photo. Client is asked to confirm.',
    },
  },
  {
    code: 'J-0512',
    client: 'mutiara',
    service: 'secure_escort',
    mode: 'single_trip',
    rider: 'someone_else',
    day: 0,
    start: '14:00',
    end: '15:30',
    status: 'in_progress',
    crew: ['kumar'],
    price: 42_000,
    pickupArea: 'Bukit Bintang',
    stops: [stop('Showroom', place.mutiaraShowroom), stop('Bank', place.bankTunRazak)],
    dressCode: 'Smart casual',
    vehicle: "Client's armoured Hilux",
    clientAlias: 'VIP-12',
    passengerName: 'Mr Wong (store manager)',
    passengerPhone: '+60 12-218 4410',
    note: 'Valuables',
    tags: ['valuables'],
  },
  {
    code: 'J-0516',
    client: 'tanholdings',
    service: 'private_driver',
    mode: 'single_trip',
    rider: 'someone_else',
    day: 0,
    start: '16:30',
    end: '18:00',
    status: 'needs_crew',
    crew: [],
    price: 18_000,
    pickupArea: 'KLIA',
    stops: [stop('KLIA arrivals', place.klia), stop('Hotel, Bangsar', place.bangsarHotel)],
    dressCode: 'Formal suit',
    vehicle: "Client's Mercedes V-Class",
    note: 'KLIA arrivals to Bangsar, 2 guests from Shanghai. Name sign at arrivals.',
    passengerName: 'Mr Chen Hao',
    passengerPhone: '+86 139 1024 5566',
    languagesNeeded: ['Mandarin'],
    tags: ['airport', 'corporate'],
  },
  {
    code: 'J-0518',
    client: 'daniell',
    service: 'private_driver',
    mode: 'hourly',
    rider: 'me',
    day: 0,
    start: '21:00',
    end: '00:00',
    endDay: 1,
    status: 'scheduled',
    crew: ['daniel'],
    price: 24_000,
    pickupArea: 'Bangsar South',
    stops: [stop('Pickup at home', place.daniellHome), stop('Dinner', place.trx), stop('Home', place.daniellHome)],
    dressCode: 'Smart casual',
    vehicle: "Client's BMW 5 Series",
  },
  {
    code: 'J-0520',
    client: 'teras',
    service: 'secure_escort',
    mode: 'hourly',
    rider: 'someone_else',
    day: 1,
    start: '06:00',
    end: '18:00',
    status: 'scheduled',
    crew: ['faizal', 'ravi'],
    price: 192_000,
    pickupArea: 'Ampang',
    stops: [stop('Office', place.terasOffice), stop('Pahang site', place.pahangSite), stop('Office', place.terasOffice)],
    dressCode: 'Smart casual',
    vehicle: "Client's Toyota Land Cruiser",
    note: 'Pahang site, 3 guests',
    passengerName: 'Encik Roslan (site lead)',
    passengerPhone: '+60 13-777 2041',
    crewNeeded: 2,
    tags: ['site visit'],
  },
];

/** Access-log lines from the dashboard design. Only lines already in the past are seeded. */
/** Saved places for quick booking in the client app. Area keys come from @perisai/config `areas`. */
/** "HH:MM" plus some minutes. */
function later(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  const t = h * 60 + m + minutes;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

type HistoryRow = [
  code: string,
  day: number,
  client: string,
  service: ServiceKey,
  mode: 'hourly' | 'single_trip',
  start: string,
  end: string,
  crew: string[],
  stops: SeedStop[],
  vehicle: string | null,
  parking: number[],
  extra?: { paid?: boolean; completed?: string; km?: number; clientAlias?: string },
];

const HISTORY: HistoryRow[] = [
  ['J-0476', -13, 'tanholdings', 'secure_escort', 'hourly', '09:00', '13:00', ['rahman', 'lee'], [stop('Pickup at the office', place.klccOffice), stop('Bank vault', place.bankTunRazak)], "Client's Mercedes S-Class", [600]],
  ['J-0477', -13, 'daniell', 'private_driver', 'single_trip', '19:30', '20:30', ['faizal'], [stop('Pickup at home', place.daniellHome), stop('Dinner at TRX', place.trx)], "Client's BMW 5 Series", []],
  ['J-0478', -12, 'meiling', 'private_driver', 'hourly', '10:00', '14:00', ['siti'], [stop('Pickup at the hotel', place.bangsarHotel), stop('Pavilion KL', place.pavilion)], "Client's Mercedes V-Class", [500, 500]],
  ['J-0479', -11, 'mutiara', 'secure_escort', 'hourly', '08:30', '12:30', ['kumar', 'azlan'], [stop('Showroom', place.mutiaraShowroom), stop('Bank vault', place.bankTunRazak)], "Client's armoured Hilux", []],
  ['J-0480', -11, 'vip07', 'close_protection', 'hourly', '18:00', '22:00', ['rahman'], [stop('Hotel lobby', place.klcc), stop('Event hall', place.eventBukitBintang)], null, [], { clientAlias: 'VIP-07' }],
  ['J-0481', -10, 'tanholdings', 'private_driver', 'hourly', '08:00', '12:00', ['hafiz'], [stop('Pickup at the office', place.klccOffice), stop('KL Sentral', place.klSentral)], "Client's Mercedes E-Class", [800]],
  ['J-0482', -9, 'teras', 'secure_escort', 'hourly', '07:00', '13:00', ['kumar', 'lee'], [stop('Pickup at the office', place.terasOffice), stop('Site office', place.pahangSite)], "Client's Toyota Land Cruiser", [], { km: 182 }],
  ['J-0483', -9, 'daniell', 'private_driver', 'single_trip', '06:00', '07:30', ['ravi'], [stop('Pickup at home', place.daniellHome), stop('KLIA departures', place.klia)], "Client's BMW 5 Series", [1200], { km: 64 }],
  ['J-0484', -8, 'sofia', 'private_driver', 'hourly', '10:00', '14:00', ['hafiz'], [stop('Pickup at home', place.damansaraHome), stop('Pavilion KL', place.pavilion), stop('Home', place.damansaraHome)], "Client's Alphard", [800, 800]],
  ['J-0485', -8, 'meiling', 'private_driver', 'single_trip', '20:00', '21:00', ['daniel'], [stop('Pickup at TRX', place.trx), stop('Back to the hotel', place.bangsarHotel)], "Client's Mercedes V-Class", []],
  ['J-0486', -7, 'vip07', 'close_protection', 'hourly', '11:00', '15:00', ['lee'], [stop('Hotel lobby', place.klcc), stop('Lunch at TRX', place.trx)], null, [], { clientAlias: 'VIP-07' }],
  ['J-0487', -6, 'mutiara', 'secure_escort', 'hourly', '09:00', '13:00', ['rahman', 'azlan'], [stop('Showroom', place.mutiaraShowroom), stop('Bank vault', place.bankTunRazak)], "Client's armoured Hilux", []],
  ['J-0488', -6, 'tanholdings', 'private_driver', 'hourly', '14:00', '18:30', ['faizal'], [stop('Pickup at the office', place.klccOffice), stop('KLIA arrivals', place.klia)], "Client's Mercedes E-Class", [1500], { completed: '18:52', km: 71 }],
  ['J-0489', -5, 'daniell', 'private_driver', 'hourly', '09:00', '13:00', ['siti'], [stop('Pickup at home', place.daniellHome), stop('Office tower', place.klccOffice)], "Client's BMW 5 Series", [600, 600]],
  ['J-0490', -5, 'teras', 'secure_escort', 'single_trip', '08:00', '11:00', ['kumar', 'ravi'], [stop('Pickup at the office', place.terasOffice), stop('Site office', place.pahangSite)], "Client's Toyota Land Cruiser", [], { km: 91 }],
  ['J-0491', -4, 'daniell', 'private_driver', 'single_trip', '18:30', '19:30', ['hafiz'], [stop('Pickup at TRX', place.trx), stop('Home', place.daniellHome)], "Client's BMW 5 Series", [], { paid: false }],
  ['J-0492', -3, 'meiling', 'private_driver', 'hourly', '09:30', '13:30', ['azlan'], [stop('Pickup at the hotel', place.bangsarHotel), stop('Pavilion KL', place.pavilion)], "Client's Mercedes V-Class", [700]],
  ['J-0493', -3, 'vip07', 'close_protection', 'hourly', '19:00', '23:00', ['kumar'], [stop('Hotel lobby', place.klcc), stop('Event hall', place.eventBukitBintang)], null, [], { clientAlias: 'VIP-07' }],
  ['J-0494', -2, 'tanholdings', 'secure_escort', 'hourly', '10:00', '14:00', ['rahman', 'lee'], [stop('Pickup at the office', place.klccOffice), stop('Bank vault', place.bankTunRazak)], "Client's Mercedes S-Class", [600], { paid: false }],
];

/**
 * Finished trips of the last two weeks, so Reports, Invoices, Crew and Clients
 * show a business that is already running. All sample data. There are at most
 * 19 invoices here so Sofia's trip yesterday is invoice 021, as on the design.
 */
export const historyJobs: SeedJob[] = HISTORY.map(
  ([code, day, client, service, mode, start, end, crewKeys, stops, vehicle, parking, extra = {}]) => {
    const rate = brand.rates[service];
    const [sh, sm] = start.split(':').map(Number) as [number, number];
    const [eh, em] = end.split(':').map(Number) as [number, number];
    const hours = (eh * 60 + em - sh * 60 - sm) / 60;
    const completed = extra.completed ?? later(end, 3);
    const startKm = 20_000 + Number(code.slice(2)) * 7;
    return {
      code,
      client,
      service,
      mode,
      rider: 'me',
      day,
      start,
      end,
      status: 'completed',
      crew: crewKeys,
      price: mode === 'hourly' ? Math.round(Math.max(hours, rate.minimumHours) * rate.hourly) : rate.singleTrip,
      pickupArea: stops[0]!.area,
      stops,
      vehicle: vehicle ?? undefined,
      clientAlias: extra.clientAlias,
      crewNeeded: crewKeys.length,
      finished: vehicle
        ? {
            odometerEndKm: startKm + (extra.km ?? 24 + (Number(code.slice(2)) % 5) * 6),
            fuelEnd: 'three_quarters',
            keysHanded: later(completed, -2),
            completed,
            parking,
            paid: extra.paid ?? true,
          }
        : undefined,
    } satisfies SeedJob;
  },
);

export const clientPlaces: { client: string; label: string; address: string; area: string; lat: number; lng: number }[] = [
  { client: 'sofia', label: 'Home', ...place.damansaraHome, area: 'damansara-heights' },
  { client: 'sofia', label: 'Office', ...place.klccOffice, area: 'klcc' },
  { client: 'sofia', label: 'School', ...place.school, area: 'mont-kiara' },
  { client: 'lim', label: 'Home', ...place.limHome, area: 'mont-kiara' },
  { client: 'lim', label: 'School', ...place.school, area: 'mont-kiara' },
];

export const accessLogLines: {
  time: string;
  actor: string;
  action: 'address_view' | 'invoice_download' | 'blocked' | 'live_view' | 'route_unlocked';
  outcome: 'allowed' | 'blocked';
  entityType: string;
  entityId: string;
  summary: string;
}[] = [
  {
    time: '08:00',
    actor: 'hafiz',
    action: 'route_unlocked',
    outcome: 'allowed',
    entityType: 'job',
    entityId: 'J-0509',
    summary: 'Route for J-0509 unlocked for Hafiz R., 2 h before start',
  },
  {
    time: '13:31',
    actor: 'lim',
    action: 'live_view',
    outcome: 'allowed',
    entityType: 'job',
    entityId: 'J-0501',
    summary: 'Lim family watched the school pickup live, J-0501',
  },
  {
    time: '13:40',
    actor: 'daniel',
    action: 'blocked',
    outcome: 'blocked',
    entityType: 'job',
    entityId: 'J-0501',
    summary: 'Blocked: Daniel T. tried to open J-0501, not his job',
  },
  {
    time: '14:12',
    actor: 'aisyah',
    action: 'invoice_download',
    outcome: 'allowed',
    entityType: 'invoice',
    entityId: 'INV-{MMDD}-018',
    summary: 'Aisyah downloaded invoice INV-{MMDD}-018',
  },
];
