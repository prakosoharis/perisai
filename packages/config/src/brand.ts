/**
 * Brand configuration. The values live in ../brand.json (so the Expo app
 * configs can read them too); this file only adds types.
 *
 * All rates are SAMPLE values for the demo. Ops can override them in the
 * settings table; these are only the defaults the seed writes.
 */
import data from '../brand.json';

export type ServiceKey = 'private_driver' | 'secure_escort' | 'close_protection';
export type BookingModeKey = 'hourly' | 'single_trip' | 'repeat';

export interface ServiceRates {
  /** Client price per hour, in sen (1 RM = 100 sen). */
  hourly: number;
  /** Minimum billable hours for an hourly booking. */
  minimumHours: number;
  /** Client price per hour beyond the booked window, in sen. */
  overtimeHourly: number;
  /** Flat client price for one A-to-B trip, in sen. */
  singleTrip: number;
  /** Client price per day of a repeat plan (one day may hold several trips), in sen. */
  repeatPerDay: number;
  /** What the crew member earns per hour on this service, in sen. */
  crewHourly: number;
}

interface AppIdentity {
  name: string;
  slug: string;
  scheme: string;
  bundleId: string;
}

export interface Brand {
  companyName: string;
  /** Wordmark shown next to the logo (letter-spaced, uppercase). */
  wordmark: string;
  /** Logo as a single SVG path on a 24x24 viewBox, drawn as a stroke. */
  logo: { viewBox: string; path: string; strokeWidth: number };
  apps: { client: AppIdentity; crew: AppIdentity; ops: { name: string } };
  /** Licence line on the client home screen. Replace with the real KDN licence. */
  licenceText: string;
  city: string;
  timeZone: string;
  locale: string;
  currency: { code: string; symbol: string };
  fonts: { body: string; heading: string };
  colors: {
    phone: Record<
      'background' | 'surface' | 'border' | 'text' | 'muted' | 'brass' | 'onBrass' | 'green' | 'sos' | 'danger',
      string
    >;
    dashboard: Record<
      | 'background'
      | 'card'
      | 'border'
      | 'text'
      | 'muted'
      | 'sidebar'
      | 'sidebarText'
      | 'sidebarMuted'
      | 'brass'
      | 'green'
      | 'greenSoft'
      | 'amber'
      | 'amberSoft'
      | 'sos'
      | 'sosSoft',
      string
    >;
  };
  /** Crew see the full route this many hours before the job starts. */
  routeUnlockHours: number;
  rates: Record<ServiceKey, ServiceRates>;
}

export const brand: Brand = data;
