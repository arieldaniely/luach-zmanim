import { parseArgs } from 'node:util';
import { calculateZmanim, findLocations, listLocations, listMethods, listTimes } from './index.mjs';

async function main() {
  const { positionals: [command, ...rest], values } = parseArgs({
    allowPositionals: true,
    options: {
      date: { type: 'string' },
      location: { type: 'string' },
      method: { type: 'string', multiple: true },
      time: { type: 'string', multiple: true },
      rounding: { type: 'string' },
      candles: { type: 'string' },
    },
  });
  if (rest.length > (command === 'locations' ? 1 : 0)) throw new Error('Unexpected positional arguments');
  switch (command) {
    case 'locations': return rest.length ? findLocations(rest[0]) : listLocations();
    case 'methods': return listMethods();
    case 'times': return listTimes();
    case 'calculate':
      return calculateZmanim({
        date: values.date, locationId: values.location, methodIds: values.method, timeIds: values.time,
        rounding: values.rounding, candleOverride: values.candles === undefined ? undefined : Number(values.candles),
      });
    default: throw new Error('Usage: node offline/cli.mjs locations [query] | methods | times | calculate --date YYYY-MM-DD --location ID [--method ID] [--time ID]');
  }
}

try {
  console.log(JSON.stringify(await main(), null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
