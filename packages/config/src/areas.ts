/**
 * Areas the client can pick for an address. The area is what crew see before
 * the full route unlocks, and its centre stands in for the map position of an
 * address typed by hand (there is no geocoding in the demo).
 * Kuala Lumpur and the Klang Valley; edit for another city.
 */
export interface Area {
  key: string;
  name: string;
  lat: number;
  lng: number;
}

export const areas: readonly Area[] = [
  { key: 'ampang', name: 'Ampang', lat: 3.1601, lng: 101.7457 },
  { key: 'bangsar', name: 'Bangsar', lat: 3.1311, lng: 101.6709 },
  { key: 'bangsar-south', name: 'Bangsar South', lat: 3.1106, lng: 101.6655 },
  { key: 'bukit-bintang', name: 'Bukit Bintang', lat: 3.1466, lng: 101.7108 },
  { key: 'bukit-tunku', name: 'Bukit Tunku', lat: 3.1719, lng: 101.6847 },
  { key: 'cheras', name: 'Cheras', lat: 3.1067, lng: 101.7275 },
  { key: 'cyberjaya', name: 'Cyberjaya', lat: 2.9213, lng: 101.6559 },
  { key: 'damansara-heights', name: 'Damansara Heights', lat: 3.1517, lng: 101.662 },
  { key: 'desa-parkcity', name: 'Desa ParkCity', lat: 3.1866, lng: 101.6296 },
  { key: 'jalan-tun-razak', name: 'Jalan Tun Razak', lat: 3.161, lng: 101.719 },
  { key: 'kl-sentral', name: 'KL Sentral', lat: 3.1343, lng: 101.6865 },
  { key: 'klcc', name: 'KLCC', lat: 3.1559, lng: 101.7139 },
  { key: 'klia', name: 'KLIA', lat: 2.7456, lng: 101.7072 },
  { key: 'mont-kiara', name: 'Mont Kiara', lat: 3.1664, lng: 101.6521 },
  { key: 'petaling-jaya', name: 'Petaling Jaya', lat: 3.1073, lng: 101.6067 },
  { key: 'putrajaya', name: 'Putrajaya', lat: 2.9264, lng: 101.6964 },
  { key: 'shah-alam', name: 'Shah Alam', lat: 3.0733, lng: 101.5185 },
  { key: 'subang-jaya', name: 'Subang Jaya', lat: 3.0567, lng: 101.5851 },
  { key: 'trx', name: 'TRX', lat: 3.142, lng: 101.718 },
];

export function findArea(key: string): Area | undefined {
  return areas.find((a) => a.key === key);
}

/** The listed area nearest to a point, for a readable place name such as "Jalan Tun Razak". */
export function nearestArea(lat: number, lng: number): Area {
  const d = (a: Area) => (a.lat - lat) ** 2 + ((a.lng - lng) * Math.cos((lat * Math.PI) / 180)) ** 2;
  return areas.reduce((best, a) => (d(a) < d(best) ? a : best), areas[0]!);
}
