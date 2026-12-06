import { solarDay } from './solar.mjs';

// Itim LaBina column 80 leaves the hills of Moab in Jerusalem's horizon.
export const jerusalemMoabExclusion = 25;

// Mapzen Terrarium sample at the Hazon Ovadia representative point in Ramat Beit Shemesh C.
// The printed edition specifies 410 m and a 2 km exclusion, but does not give coordinates.
// The azimuth grid covers 45 to 135 degrees in half-degree steps.
const easternHorizon = [
  1.877, 1.82, 1.815, 1.928, 1.951, 2.043, 2.043, 2.097, 2.159, 2.168, 2.168, 2.146,
  2.089, 2.111, 2.111, 2.111, 2.089, 2.067, 2.008, 1.942, 1.957, 1.899, 1.983, 2.036,
  2.121, 2.133, 2.211, 2.211, 2.159, 2.112, 2.112, 2.146, 2.146, 2.216, 2.28, 2.333,
  2.375, 2.381, 2.471, 2.471, 2.471, 2.439, 2.301, 2.327, 2.327, 2.33, 2.33, 2.303,
  2.303, 2.238, 2.304, 2.295, 2.247, 2.247, 2.218, 2.159, 2.159, 2.08, 1.921, 1.867,
  1.897, 2.035, 2.189, 2.26, 2.356, 2.463, 2.463, 2.475, 2.475, 2.368, 2.286, 2.248,
  2.294, 2.369, 2.409, 2.546, 2.589, 2.69, 2.752, 2.752, 2.67, 2.67, 2.547, 2.547,
  2.521, 2.496, 2.496, 2.493, 2.493, 2.521, 2.564, 2.564, 2.549, 2.549, 2.443, 2.443,
  2.353, 2.353, 2.248, 2.248, 2.097, 2.112, 2.3, 2.282, 2.245, 2.228, 2.307, 2.267,
  2.38, 2.402, 2.402, 2.347, 2.237, 2.185, 2.171, 2.332, 2.332, 2.284, 2.153, 2.067,
  2.067, 2.127, 2.158, 2.189, 2.243, 2.212, 2.243, 2.265, 2.274, 2.322, 2.282, 2.274,
  2.291, 2.259, 2.292, 2.362, 2.389, 2.398, 2.367, 2.305, 2.295, 2.346, 2.433, 2.406,
  2.358, 2.384, 2.389, 2.353, 2.287, 2.305, 2.376, 2.392, 2.47, 2.479, 2.433, 2.355,
  2.341, 2.337, 2.369, 2.383, 2.374, 2.351, 2.345, 2.353, 2.327, 2.295, 2.332, 2.282,
  2.204, 2.196, 2.236, 2.266, 2.296, 2.267, 2.246, 2.18, 2.157, 2.176, 2.205, 2.176,
  2.13,
];
const profile = Array(720).fill(NaN);
profile.splice(90, easternHorizon.length, ...easternHorizon);
const site = { lat: 31.7036, lon: 34.99372, elevation: 410, horizon: new Map([[2, profile]]) };

export function itimBetShemeshRise(day, zone) {
  return solarDay(day.iso, { ...site, tz: zone }).visible(2, true);
}
