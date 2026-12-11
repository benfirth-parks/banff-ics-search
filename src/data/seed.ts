// Reference data. The staff list is the real Banff VS team (see STAFF below).
// Radio channels, hospitals, EMS and aircraft come from the Banff VS ICS form
// templates and the redacted Aurora Lake IAP (July 2025) that Ian Jackson sent
// with the app spec sheet (Nov 2026). Frequencies and tones were not in those
// documents, so they are blank. Verify contacts before live use.
import type { StaffMember, RadioChannel, Hospital, AircraftCompany, Ambulance, AidStation, AirOps } from '../db/types';
import { db } from '../db/db';

export const DEFAULT_PICKLISTS: Record<string, string[]> = {
  objectives: [
    'Provide for the safety of all responders and the public.',
    'Locate the subject as quickly as possible.',
    'Confine the search area by staffing trailheads and key junctions.',
    'Conduct hasty searches of high-probability trails and attractants.',
    'Establish and maintain communications with all field teams.',
    'Provide medical care and evacuate the subject once located.',
    'Keep the subject\'s family informed through the Liaison Officer.',
    'Document all clues and search coverage for the next operational period.',
    'Investigation: follow up with family / RCMP on the subject\'s health, doctor and medications.',
    'Containment: staff trailheads and key junctions to confine the search area.',
    'Search: FLIR search (drone or RCMP aircraft) of high-probability areas at first light.',
    'Search: dog teams to high-probability areas.',
    'Search: tracker to the last seen point.',
    'Search: boat search of the lakeshore.',
  ],
  safetyMessages: [
    'Avalanche terrain: carry beacon, probe and shovel; check the current avalanche bulletin before entering.',
    'Wildlife: carry bear spray, travel in groups, make noise in thick cover.',
    'Cold exposure: dress in layers, monitor team members for hypothermia, carry an emergency shelter.',
    'Helicopter operations: approach only on pilot signal, from the front, no loose items.',
    'Steep terrain: do not enter technical terrain without a technical rescue team.',
    'Water hazards: do not cross swift water; report and route around.',
    'Check in on schedule. Missed check-in triggers a welfare call after 15 minutes.',
    'Rough terrain and poor footing; vegetation wet in the morning.',
    'Remote valley: watch for bears.',
    'Bugs are bad: bring repellent and a head net.',
  ],
  teamTypes: [
    'Hasty', 'Grid (ground)', 'Containment', 'Dog team', 'Helicopter (HFRS)',
    'Technical rescue', 'Avalanche', 'Medical', 'Drone (RPAS)', 'Investigation',
    'Dog task force', 'Wildlife', 'GSAR (volunteer)', 'Boat', 'FLIR (RCMP / drone)',
  ],
  checkInStatus: ['On assignment, all OK', 'Arrived at segment', 'Departing segment', 'Clue found', 'Need assistance', 'Returning to base'],
};

/**
 * Banff Visitor Safety staff (2027 VS schedule) and the avalanche callout list
 * ("Avy callout list 2026-2027", Staff & Codes tab), the same sources the winter
 * morning meeting app uses. Names and call signs only; no phone numbers.
 */
const VS = 'Parks Canada Visitor Safety (Banff / LLYK)';
export const STAFF: StaffMember[] = [
  ['Lisa Paulson', ''], ['Aaron Beardmore', ''], ['Steve Holeczi', ''], ['Conrad Janzen', ''], ['Ian Jackson', ''],
  ['Alex Lawson', ''], ['Ben Firth', ''], ['Adam Greenberg', ''], ['Tim Haggarty', ''], ['Morgen Funston', ''],
].map(([name, callSign], i) => ({ id: `vs${i + 1}`, name: name!, callSign: callSign!, agency: VS, quals: ['Visitor Safety'], phone: '' }))
  .concat([
    ['Mike Grande', 'B23', 'East'], ['Dan Rafla', '', 'East'], ['Spencer Bieri', '', 'East'], ['Ryan Burlingame', 'F2', 'East'],
    ['Eric Dumochel Ricou', 'B99', 'East'], ['Sasha Yasinski', 'D17', 'West'],
  ].map(([name, callSign, district], i) => ({
    id: `co${i + 1}`, name: name!, callSign: callSign!, agency: `Parks Canada, ${district} district`, quals: ['Avalanche callout list'], phone: '',
  })));
const STAFF_VERSION = '2';

/** ICS 205 channel plan from the Banff VS 205 template and the Aurora Lake IAP. */
export const CHANNELS: RadioChannel[] = [
  { id: 'pc-46', system: 'Radio', channel: 'Ch. 46', name: 'Mt. Turner repeater (backcountry)', func: 'Command Net', assignment: 'Check-in with IC and Dispatch', remarks: 'Repeater. Use to activate emergency response', rxFreq: '165.165', txFreq: '167.535', tone: '192.8', mode: 'A' },
  { id: 'pc-28', system: 'Radio', channel: 'Ch. 28', name: 'Inglismaldie repeater (frontcountry)', func: 'Command Net (205 template)', assignment: 'Check-in with IC and Dispatch', remarks: '', rxFreq: '164.985', txFreq: '167.565', tone: '151.4', mode: 'A' },
  { id: 'pc-25', system: 'Radio', channel: 'Ch. 25', name: '', func: 'Tactical Net 1 (heli-sling)', assignment: 'Rescue S/B strike team and HEC strike team', remarks: 'No excess chatter', rxFreq: '', txFreq: '', tone: '', mode: 'A' },
  { id: 'pc-27', system: 'Radio', channel: 'Ch. 27', name: '', func: 'Tactical Net 2', assignment: '', remarks: '', rxFreq: '', txFreq: '', tone: '', mode: 'A' },
  { id: 'pc-26', system: 'Radio', channel: 'Ch. 26', name: '', func: 'Tactical Net 3', assignment: '', remarks: 'Simplex. Air to ground for Parks', rxFreq: '', txFreq: '', tone: '', mode: 'A' },
  { id: 'pc-pep1', system: 'Radio', channel: 'PEP-1', name: '', func: 'Common channel with EMCR', assignment: '', remarks: 'Simplex. Common channel with EMCR resources; air to ground for CVSAR', rxFreq: '', txFreq: '', tone: '', mode: 'A' },
  { id: 'pc-a2a', system: 'Radio', channel: 'Air to Air', name: '', func: 'Air Operations', assignment: '', remarks: '', rxFreq: '', txFreq: '', tone: '', mode: 'A (AM)' },
  { id: 'pc-disp', system: 'Phone', channel: '403 762 4506', name: 'Banff Dispatch', func: 'Emergency', assignment: '', remarks: 'Use to activate emergency response', rxFreq: '', txFreq: '', tone: '', mode: '' },
];

/** ICS 206 hospitals from the Banff VS 206 template and the Aurora Lake IAP. */
export const HOSPITALS: (Hospital & { id: string })[] = [
  { id: 'pc-msh', name: 'Mineral Springs Hospital (MSH) Emergency Room', address: '305 Lynx Street, Banff, Alberta', latLon: '', contact: 'Through Banff Dispatch, or direct 403 760 7200', airTime: '', groundTime: '20 min', trauma: '', burn: false, helipad: false },
  { id: 'pc-invermere', name: 'Invermere District Hospital', address: '850 10 Avenue, Invermere, BC', latLon: '', contact: '', airTime: '30 min', groundTime: '120 min', trauma: '', burn: false, helipad: false },
];

/** ICS 206 transportation rows. */
export const AMBULANCES: Ambulance[] = [
  { service: 'Banff EMS Medic 1 (ground)', location: 'Banff Hospital', contact: '587 222 5294', level: '' },
  { service: 'Banff EMS Medic 2 (ground)', location: 'Banff Hospital', contact: '587 222 3704', level: '' },
  { service: 'STARS (air)', location: 'Calgary', contact: 'Through Banff Dispatch or EMS', level: '' },
];
export const AID_STATIONS: AidStation[] = [
  { name: 'Medical kit, oxygen, AED', location: 'Staging / trailhead', contact: '', paramedics: false },
];
export const MEDICAL_PROCEDURES = 'Banff Dispatch for all emergencies via local repeater Ch. 46 or 403 762 4506.';

/** Aircraft known from the Banff VS 220 template and the Aurora Lake IAP. */
export const AIRCRAFT: AircraftCompany[] = [
  { id: 'pc-alr', name: 'ALR (Bell 407)', base: 'Canmore', phone: '', aircraft: 'Bell 407', capabilities: 'Medevac aircraft on the 220 template; start 0800' },
  { id: 'pc-jnp-astar', name: 'Parks Canada Jasper AStar', base: 'Jasper', phone: '', aircraft: 'AS350 (AStar)', capabilities: 'Crew transport (Aurora Lake search)' },
  { id: 'pc-stars', name: 'STARS Air Ambulance', base: 'Calgary', phone: 'Through Banff Dispatch or EMS', aircraft: '', capabilities: 'Air medevac' },
];

/** ICS 220 starting values, from the Banff VS 220 template. */
export function defaultAirOps(): AirOps {
  return {
    remarks: '', medevac: 'ALR', sunrise: '', sunset: '', notamRadius: '', notamAltitude: '', notamLat: '', notamLon: '',
    personnel: [{ role: 'Air Operations Branch Director', name: '', phone: '' }, { role: 'Pilot', name: '', phone: '' }],
    frequencies: [{ func: 'Air to ground (Parks, simplex)', am: '', fm: 'Ch. 26' }, { func: 'Command', am: '', fm: 'Ch. 28' }, { func: 'Air to air', am: '', fm: '' }],
    fixedWing: [],
    helicopters: [{ reg: 'ALR', model: 'Bell 407', base: 'Canmore', start: '0800', remarks: '' }],
  };
}

/**
 * Banff radio repeaters, from "2024 Banff Radio Repeaters Range Map" in the VS Tool Kit
 * (map updated May 30, 2023). Rx / Tx as listed on the map; the tone applies to both.
 */
export const REPEATERS: { channel: string; site: string; net: 'General' | 'Backcountry' | 'Frontcountry'; rx: string; tx: string; tone: string }[] = [
  { channel: '2', site: 'Mt. Bourgeau', net: 'General', rx: '164.745', tx: '166.875', tone: '151.4' },
  { channel: '4', site: 'Mt. Hector', net: 'General', rx: '166.05', tx: '166.65', tone: '151.4' },
  { channel: '6', site: 'Mt. Sinclair / Mt. Wilson', net: 'General', rx: '165.165', tx: '167.535', tone: '151.4' },
  { channel: '8', site: 'Mt. Shanks', net: 'General', rx: '166.23', tx: '166.935', tone: '151.4' },
  { channel: '10', site: 'Mt. Stephen', net: 'Frontcountry', rx: '163.785', tx: '169.935', tone: '151.4' },
  { channel: '12', site: 'Mt. Stephen', net: 'General', rx: '166.26', tx: '166.77', tone: '151.4' },
  { channel: '28', site: 'Inglismaldie', net: 'Frontcountry', rx: '164.985', tx: '167.565', tone: '151.4' },
  { channel: '30', site: 'Mt. Hector', net: 'Frontcountry', rx: '166.02', tx: '166.83', tone: '151.4' },
  { channel: '32', site: 'Mt. Sinclair / Mt. Wilson / Tunnel', net: 'Frontcountry', rx: '165.585', tx: '167.625', tone: '151.4' },
  { channel: '34', site: 'Mt. Shanks', net: 'Frontcountry', rx: '167.835', tx: '168.855', tone: '151.4' },
  { channel: '36', site: 'Mt. Bourgeau', net: 'Backcountry', rx: '164.64', tx: '163.65', tone: '203.5' },
  { channel: '38', site: 'Barrier Mountain', net: 'Backcountry', rx: '163.785', tx: '169.935', tone: '203.5' },
  { channel: '40', site: 'Mt. White', net: 'Backcountry', rx: '165.165', tx: '167.535', tone: '203.5' },
  { channel: '42', site: 'Mt. Harris', net: 'Backcountry', rx: '167.835', tx: '168.855', tone: '203.5' },
  { channel: '44', site: 'Mt. Turbulent', net: 'Backcountry', rx: '167.835', tx: '168.855', tone: '192.8' },
  { channel: '46', site: 'Mt. Turner', net: 'Backcountry', rx: '165.165', tx: '167.535', tone: '192.8' },
  { channel: '48', site: 'Protection Mountain', net: 'Frontcountry', rx: '164.49', tx: '169.47', tone: '151.4' },
];

const REF_VERSION = '3';
const SAMPLE_REF = { channels: ['c1', 'c2', 'c3', 'c4', 'c5'], hospitals: ['h1', 'h2', 'h3'], aircraft: ['a1', 'a2', 'a3'] };

/** Swap the old made-up channels, hospitals and aircraft for the Banff VS ones, and add new pick-list items. Rows added by hand are kept. */
async function updateReference() {
  if ((await db.meta.get('refVersion'))?.value === REF_VERSION) return;
  await db.transaction('rw', [db.pickLists, db.channels, db.hospitals, db.aircraft, db.meta], async () => {
    await db.channels.bulkDelete(SAMPLE_REF.channels);
    await db.hospitals.bulkDelete(SAMPLE_REF.hospitals);
    await db.aircraft.bulkDelete(SAMPLE_REF.aircraft);
    await db.channels.bulkPut(CHANNELS);
    await db.hospitals.bulkPut(HOSPITALS);
    await db.aircraft.bulkPut(AIRCRAFT);
    for (const [id, items] of Object.entries(DEFAULT_PICKLISTS)) {
      const cur = (await db.pickLists.get(id))?.items ?? [];
      await db.pickLists.put({ id, items: [...cur, ...items.filter((x) => !cur.includes(x))] });
    }
    await db.meta.put({ key: 'refVersion', value: REF_VERSION });
  });
}
const SAMPLE_STAFF_IDS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10'];

/** Swap the old made-up staff list for the VS team on devices seeded before it changed. Staff added by hand are kept. */
async function updateStaff() {
  if ((await db.meta.get('staffVersion'))?.value === STAFF_VERSION) return;
  await db.transaction('rw', [db.staff, db.meta], async () => {
    await db.staff.bulkDelete(SAMPLE_STAFF_IDS);
    await db.staff.bulkPut(STAFF);
    await db.meta.put({ key: 'staffVersion', value: STAFF_VERSION });
  });
}

export async function seedReferenceData() {
  if ((await db.meta.get('seeded'))?.value === '1') { await updateStaff(); return updateReference(); }
  await db.transaction('rw', [db.pickLists, db.staff, db.channels, db.hospitals, db.aircraft, db.meta], async () => {
    for (const [id, items] of Object.entries(DEFAULT_PICKLISTS)) await db.pickLists.put({ id, items });
    await db.staff.bulkPut(STAFF);
    await db.meta.put({ key: 'staffVersion', value: STAFF_VERSION });
    await db.channels.bulkPut(CHANNELS);
    await db.hospitals.bulkPut(HOSPITALS);
    await db.aircraft.bulkPut(AIRCRAFT);
    await db.meta.put({ key: 'refVersion', value: REF_VERSION });
    await db.meta.put({ key: 'seeded', value: '1' });
  });
}

export async function pickList(id: string) {
  return (await db.pickLists.get(id))?.items ?? DEFAULT_PICKLISTS[id] ?? [];
}
