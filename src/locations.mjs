import { regionalPlaces } from './locations-regional.mjs';

const israeli = [
  ['jerusalem','ירושלים',31.778,35.235,800,40,'Jerusalem',true],
  ['tel-aviv','תל אביב',32.086,34.781,20,22,'Tel Aviv|Tel Aviv-Yafo|תל אביב יפו'],
  ['bnei-brak','בני ברק',32.0853,34.8338,40,22,'Bnei Brak'],
  ['haifa','חיפה',32.794,34.99,120,30,'Haifa'],
  ['beer-sheva','באר שבע',31.252,34.791,280,20,'Beer Sheva'],
  ['beit-shemesh','בית שמש',31.748,34.988,285,40,'Beit Shemesh'],
  ['modiin-illit','מודיעין עילית',31.933,35.045,310,30,'Modiin Illit'],
  ['zichron','זכרון יעקב',32.574,34.953,155,30,'Zichron Yaakov'],
  ['beitar','ביתר עילית',31.697,35.116,730,40,'Beitar Illit'],
  ['elad','אלעד',32.052,34.952,140,30,'Elad'],
  ['ashdod','אשדוד',31.801,34.644,25,22,'Ashdod'],
  ['ashkelon','אשקלון',31.668,34.575,35,20,'Ashkelon'],
  ['netanya','נתניה',32.322,34.853,35,20,'Netanya'],
  ['petah-tikva','פתח תקווה',32.088,34.888,40,40,'Petah Tikva'],
  ['rehovot','רחובות',31.895,34.812,65,22,'Rehovot'],
  ['rishon','ראשון לציון',31.973,34.792,45,20,'Rishon LeZion'],
  ['ramat-gan','רמת גן',32.070,34.825,45,22,'Ramat Gan'],
  ['holon','חולון',32.011,34.775,28,22,'Holon'],
  ['bat-yam','בת ים',32.017,34.748,10,22,'Bat Yam'],
  ['herzliya','הרצליה',32.165,34.842,35,20,'Herzliya'],
  ['raanana','רעננה',32.184,34.871,45,20,'Raanana'],
  ['kfar-saba','כפר סבא',32.175,34.908,55,20,'Kfar Saba'],
  ['modiin','מודיעין',31.896,35.009,240,20,'Modiin'],
  ['hadera','חדרה',32.435,34.919,25,20,'Hadera'],
  ['or-akiva','אור עקיבא',32.510,34.920,10,20,'Or Akiva'],
  ['hevron','חברון',31.525,35.112,930,20,'Hebron'],
  ['gush-etzion','אלון שבות',31.654,35.125,950,20,'Alon Shvut'],
  ['kiryat-gat','קריית גת',31.610,34.764,130,22,'Kiryat Gat'],
  ['kiryat-shmona','קריית שמונה',33.207,35.569,100,24,'Kiryat Shmona'],
  ['tiberias','טבריה',32.792,35.532,-200,30,'Tiberias'],
  ['safed','צפת',32.965,35.496,840,30,'Safed Tzfat'],
  ['akko','עכו',32.928,35.082,10,30,'Acre Akko'],
  ['nahariya','נהריה',33.008,35.096,10,30,'Nahariya'],
  ['afula','עפולה',32.610,35.289,60,20,'Afula'],
  ['karmiel','כרמיאל',32.920,35.295,245,30,'Karmiel'],
  ['netivot','נתיבות',31.418,34.590,145,30,'Netivot'],
  ['ofakim','אופקים',31.315,34.620,150,30,'Ofakim'],
  ['dimona','דימונה',31.069,35.033,600,20,'Dimona'],
  ['eilat','אילת',29.557,34.952,20,20,'Eilat'],
  ['ariel','אריאל',32.106,35.185,600,20,'Ariel'],
  ['maale-adumim','מעלה אדומים',31.778,35.300,450,20,'Maale Adumim'],
  ['emanuel','עמנואל',32.163,35.137,410,40,'Emanuel'],
];
const global = [
  ['nyc','ניו יורק',40.713,-74.006,10,'America/New_York',18,'New York|New York City|Manhattan'],
  ['brooklyn','ברוקלין',40.678,-73.944,15,'America/New_York',18,'Brooklyn'],
  ['lakewood','לייקווד',40.097,-74.218,12,'America/New_York',18,'Lakewood'],
  ['monsey','מונסי',41.111,-74.069,165,'America/New_York',18,'Monsey'],
  ['miami','מיאמי',25.762,-80.192,5,'America/New_York',18,'Miami'],
  ['boston','בוסטון',42.360,-71.059,12,'America/New_York',18,'Boston'],
  ['baltimore','בולטימור',39.290,-76.612,15,'America/New_York',18,'Baltimore'],
  ['chicago','שיקגו',41.878,-87.630,180,'America/Chicago',18,'Chicago'],
  ['los-angeles','לוס אנג׳לס',34.052,-118.244,90,'America/Los_Angeles',18,'Los Angeles'],
  ['sf','סן פרנסיסקו',37.775,-122.419,16,'America/Los_Angeles',18,'San Francisco'],
  ['seattle','סיאטל',47.606,-122.332,50,'America/Los_Angeles',18,'Seattle'],
  ['toronto','טורונטו',43.653,-79.383,85,'America/Toronto',18,'Toronto'],
  ['montreal','מונטריאול',45.502,-73.567,40,'America/Toronto',18,'Montreal'],
  ['london','לונדון',51.507,-0.128,20,'Europe/London',15,'London'],
  ['manchester','מנצ׳סטר',53.481,-2.242,40,'Europe/London',15,'Manchester'],
  ['paris','פריז',48.857,2.352,40,'Europe/Paris',18,'Paris'],
  ['marseille','מרסיי',43.296,5.370,25,'Europe/Paris',18,'Marseille'],
  ['antwerp','אנטוורפן',51.219,4.402,8,'Europe/Brussels',18,'Antwerp'],
  ['amsterdam','אמסטרדם',52.370,4.895,2,'Europe/Amsterdam',18,'Amsterdam'],
  ['berlin','ברלין',52.520,13.405,35,'Europe/Berlin',18,'Berlin'],
  ['zurich','ציריך',47.377,8.542,405,'Europe/Zurich',18,'Zurich'],
  ['rome','רומא',41.903,12.496,25,'Europe/Rome',18,'Rome'],
  ['vienna','וינה',48.208,16.373,170,'Europe/Vienna',18,'Vienna'],
  ['budapest','בודפשט',47.498,19.040,115,'Europe/Budapest',18,'Budapest'],
  ['moscow','מוסקבה',55.756,37.617,150,'Europe/Moscow',18,'Moscow'],
  ['kyiv','קייב',50.450,30.523,170,'Europe/Kyiv',18,'Kyiv Kiev'],
  ['uman','אומן',48.749,30.222,210,'Europe/Kyiv',18,'Uman'],
  ['tromso','טרומסה',69.650,18.956,10,'Europe/Oslo',18,'Tromso Tromsø'],
  ['casablanca','קזבלנקה',33.574,-7.590,30,'Africa/Casablanca',18,'Casablanca'],
  ['johannesburg','יוהנסבורג',-26.204,28.047,1750,'Africa/Johannesburg',18,'Johannesburg'],
  ['dubai','דובאי',25.204,55.271,10,'Asia/Dubai',18,'Dubai'],
  ['mumbai','מומבאי',19.076,72.878,14,'Asia/Kolkata',18,'Mumbai'],
  ['bangkok','בנגקוק',13.756,100.502,5,'Asia/Bangkok',18,'Bangkok'],
  ['hong-kong','הונג קונג',22.319,114.169,15,'Asia/Hong_Kong',18,'Hong Kong'],
  ['tokyo','טוקיו',35.676,139.650,40,'Asia/Tokyo',18,'Tokyo'],
  ['melbourne','מלבורן',-37.814,144.963,30,'Australia/Melbourne',18,'Melbourne'],
  ['sydney','סידני',-33.869,151.209,30,'Australia/Sydney',18,'Sydney'],
  ['auckland','אוקלנד',-36.849,174.764,30,'Pacific/Auckland',18,'Auckland'],
  ['sao-paulo','סאו פאולו',-23.551,-46.633,760,'America/Sao_Paulo',18,'São Paulo'],
  ['buenos-aires','בואנוס איירס',-34.604,-58.382,25,'America/Argentina/Buenos_Aires',18,'Buenos Aires'],
  ['mexico-city','מקסיקו סיטי',19.433,-99.133,2240,'America/Mexico_City',18,'Mexico City'],
];
export const locations = [
  ...israeli.map(([id, name, lat, lon, elevation, candles, aliases, walled]) =>
    ({ id, name, lat, lon, elevation, candles, aliases, tz: 'Asia/Jerusalem', israel: true, walled: Boolean(walled) })),
  ...global.map(([id, name, lat, lon, elevation, tz, candles, aliases]) =>
    ({ id, name, lat, lon, elevation, tz, candles, aliases, israel: false, walled: false })),
  ...regionalPlaces.map(([id, name, lat, lon, elevation, aliases, region, kind]) =>
    ({ id, name, lat, lon, elevation, aliases, region, kind,
      tz: 'Asia/Jerusalem', candles: 20, israel: true, walled: false })),
];

let worldRequest;
export function loadWorldLocations() {
  if (typeof DecompressionStream !== 'function') {
    return Promise.reject(new Error('This browser does not support DecompressionStream'));
  }
  worldRequest ??= fetch(new URL('./locations-world.json.gz', import.meta.url)).then(response => {
    if (!response.ok || !response.body) throw new Error('World location catalog is unavailable');
    const data = response.body.pipeThrough(new DecompressionStream('gzip'));
    return new Response(data).json();
  }).then(worldPlaces =>
    worldPlaces.map(([id, name, lat, lon, elevation, tz, aliases, country, region]) =>
      ({ id: 'geo-' + id, name, lat, lon, elevation, tz, aliases, country, region,
        candles: 18, israel: false, walled: false })))
    .catch(error => {
      worldRequest = undefined;
      throw error;
    });
  return worldRequest;
}

const localCandleAlternatives = new Map([
  ['jerusalem', [20, 30]], ['tel-aviv', [25, 30]], ['bnei-brak', [18, 20]],
  ['beit-shemesh', [20, 30]], ['haifa', [20]], ['zichron', [20]],
  ['petah-tikva', [22, 30]], ['london', [18]], ['manchester', [18]],
]);

export function candleChoices(location, defaultMinutes = location.candles) {
  const regional = location.israel ? [18, 20, 22, 25, 30, 40] : [15, 18, 20, 30];
  const local = (localCandleAlternatives.get(location.id) ?? []).filter(minutes => minutes !== defaultMinutes);
  return { local, regional: regional.filter(minutes => minutes !== defaultMinutes && !local.includes(minutes)) };
}

export function validateLocation(input) {
  if (!input || ['lat', 'lon', 'elevation', 'candles'].some(key =>
    input[key] == null || String(input[key]).trim() === '' || !Number.isFinite(Number(input[key])))) return null;
  const { name, tz, israel, walled } = input;
  const lat = Number(input.lat), lon = Number(input.lon);
  const elevation = Number(input.elevation), candles = Number(input.candles);
  if (typeof name !== 'string' || !name.trim() || name.length > 70 ||
      typeof tz !== 'string' || !tz || tz.length > 80 || Math.abs(lat) >= 90 ||
      Math.abs(lon) > 180 || elevation < -500 || elevation > 9000 ||
      candles < 0 || candles > 120) return null;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
  } catch {
    return null;
  }
  return { id: 'custom', name: name.trim(), lat, lon, tz, elevation, candles, israel: israel === true, walled: walled === true,
    ...(typeof input.cityId === 'string' && locations.some(place => place.id === input.cityId) && { cityId: input.cityId }),
    ...(typeof input.cityName === 'string' && input.cityName.trim() && { cityName: input.cityName.trim().slice(0, 90) }),
  };
}
