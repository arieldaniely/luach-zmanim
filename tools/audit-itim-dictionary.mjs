import { readFileSync } from 'node:fs';
import { normalizePlaceName } from '../src/location-search.mjs';
import { locations } from '../src/locations.mjs';
import { itimReferenceHorizonRule } from '../src/profile-rules.mjs';

const [path] = process.argv.slice(2);
if (!path) {
  console.error('Usage: node tools/audit-itim-dictionary.mjs <local-dictionary.json>');
  process.exit(1);
}

const dictionary = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const times = new Map(dictionary.allZmanim.map(time => [time.id, time]));
const groups = new Map(dictionary.zmanGroups.map(group => [group.id, group]));
const calendars = new Map(dictionary.luchot.map(calendar => [calendar.id, calendar]));
const reviewedLocationIds = new Map([
  [25, 'il-1137'], [104, 'il-3763'], [106, 'il-1063'], [118, 'uman'], [152, 'il-609'],
]);
const locationsById = new Map(locations.map(place => [place.id, place]));
const placeName = name => normalizePlaceName(name)
  .replace(/^קרית /, 'קריית ')
  .replace(/^פתח תקוה$/, 'פתח תקווה')
  .replace(/^ליקוואוד$/, 'לייקווד');
const placesByName = new Map();
for (const place of locations) {
  const name = placeName(place.name);
  const matches = placesByName.get(name) ?? [];
  matches.push(place);
  placesByName.set(name, matches);
}

function findPlace(calendar) {
  const reviewedId = reviewedLocationIds.get(calendar.id);
  if (reviewedId) return locationsById.get(reviewedId);
  const candidates = placesByName.get(placeName(calendar.name)) ?? [];
  const preferred = candidates.filter(place => !place.id.startsWith('osm-'));
  const matches = preferred.length ? preferred : candidates;
  return matches.length === 1 ? matches[0] : undefined;
}

function referenceHorizonRule(time, morning) {
  if (!time) return undefined;
  if (time.id === (morning ? 14 : 52)) return 'flat';
  if (!morning && time.id === 58) return 'elevated';
  if (time.type === (morning ? 'eastNire' : 'westNire') && !time.subType &&
      Number.isFinite(time.harim) && time.harim >= 0) {
    return `terrain-optical:${time.harim / 1000}`;
  }
}

const timeTypes = {};
let analyzedFormulas = 0;
let unresolvedFormulaReferences = 0;
for (const time of times.values()) {
  timeTypes[time.type] = (timeTypes[time.type] ?? 0) + 1;
  const detail = time.zmanimDetails;
  if (!detail) continue;
  analyzedFormulas++;
  for (const id of [detail.zmanStart, detail.zmanEnd, detail.zmanMinmax1, detail.zmanMinmax2, detail.originalZman]) {
    if (id && !times.has(id)) unresolvedFormulaReferences++;
  }
  if (detail.fromZmanGroupId && !groups.has(detail.fromZmanGroupId)) unresolvedFormulaReferences++;
}
console.log(JSON.stringify({
  distinctTimes: times.size,
  timeTypes,
  analyzedFormulas,
  unresolvedFormulaReferences,
  views: dictionary.views.length,
  viewAssignments: dictionary.views.reduce((count, view) => count + view.zmanim.length, 0),
  groups: groups.size,
  groupAssignments: [...groups.values()].reduce((count, group) => count + group.ZmanGroupLuachZmanim.length, 0),
  calendarConditions: dictionary.fullState.holidays.list.reduce((count, holiday) => count + holiday.holidayDays.length, 0),
}, null, 2));

for (const [groupId, morning] of [[99, true], [1, false]]) {
  const assignments = groups.get(groupId).ZmanGroupLuachZmanim;
  const differences = [];
  let matchingRules = 0;
  const unmatchedLocations = [];
  let unsupportedRules = 0;
  for (const assignment of assignments) {
    const calendar = calendars.get(assignment.luachId);
    const place = calendar && findPlace(calendar);
    if (!place) {
      unmatchedLocations.push({ calendarId: assignment.luachId, name: calendar?.name?.trim() });
      continue;
    }
    const reference = referenceHorizonRule(times.get(assignment.zmanId), morning);
    if (reference === undefined) {
      unsupportedRules++;
      continue;
    }
    const implemented = itimReferenceHorizonRule(place.id, morning);
    if (reference === implemented) matchingRules++;
    else differences.push({ place: place.name, implemented, reference });
  }
  console.log(JSON.stringify({
    group: groupId, assignments: assignments.length, matchingRules, unmatchedLocations, unsupportedRules, differences,
  }, null, 2));
}
