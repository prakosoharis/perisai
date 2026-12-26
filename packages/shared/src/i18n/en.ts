/**
 * English UI strings. Keep every user-facing string here so a Malay file
 * (`ms.ts`) with the same shape can be added later.
 */
export const en = {
  common: {
    signIn: 'Sign in',
    signOut: 'Sign out',
    email: 'Email',
    password: 'Password',
    loading: 'Loading…',
    retry: 'Try again',
    sampleData: 'Sample data',
  },
  auth: {
    wrongDetails: 'That email and password do not match.',
    wrongApp: 'This account cannot sign in to this app.',
    network: 'Cannot reach the server. Check your connection.',
  },
  services: {
    private_driver: 'Private driver',
    secure_escort: 'Secure escort',
    close_protection: 'Close protection',
  },
  modes: {
    hourly: 'By the hour',
    single_trip: 'Single trip',
    repeat: 'Repeat',
  },
  riders: {
    me: 'Me',
    someone_else: 'Someone else',
    children: 'Children',
  },
  status: {
    needs_crew: 'Needs crew',
    scheduled: 'Scheduled',
    en_route: 'On the way',
    handover: 'Car handover',
    in_progress: 'On duty',
    completed: 'Done',
    cancelled: 'Cancelled',
  },
  client: {
    hello: 'Hello, {name}',
    signedInAs: 'Signed in as {name}',
  },
  crew: {
    onDuty: 'On duty',
    offDuty: 'Off duty',
    myJobs: 'My jobs',
    noJobs: 'No jobs assigned to you.',
    routeLocked: 'Full route unlocks at {time}',
  },
  system: {
    apiStatus: 'Server',
    apiOk: 'Connected',
    apiDown: 'Not reachable',
    expoGo: 'Running in Expo Go: background location and push notifications are off.',
  },
} as const;

export type Strings = typeof en;
