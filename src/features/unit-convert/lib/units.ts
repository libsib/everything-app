/**
 * Unit tables. Every unit converts through its category's base unit:
 * `toBase(value)` → base, `fromBase(base)` → value. Linear units use an exact
 * factor (1 unit = factor × base); temperature and inverse fuel units use functions.
 */

export type UnitCategoryId =
  | 'length'
  | 'weight'
  | 'temperature'
  | 'area'
  | 'volume'
  | 'speed'
  | 'data'
  | 'time'
  | 'pressure'
  | 'energy'
  | 'fuel'
  | 'angle';

export type Unit = {
  id: string;
  name: string;
  symbol: string;
  toBase: (value: number) => number;
  fromBase: (base: number) => number;
};

export type UnitCategory = {
  id: UnitCategoryId;
  label: string;
  units: readonly Unit[];
  defaultFrom: string;
  defaultTo: string;
  /** Whether negative input makes sense (only temperature). */
  allowNegative: boolean;
  /** Rejects physically meaningless base values (below absolute zero, zero fuel economy). */
  isValidBase?: (base: number) => boolean;
};

function linear(id: string, name: string, symbol: string, factor: number): Unit {
  return { id, name, symbol, toBase: (v) => v * factor, fromBase: (b) => b / factor };
}

/** Units inversely proportional to the base: value = k / base (e.g. L/100 km vs km/L). */
function inverse(id: string, name: string, symbol: string, k: number): Unit {
  return { id, name, symbol, toBase: (v) => k / v, fromBase: (b) => k / b };
}

/** base = (value + offset) × scale — for temperature scales with a shifted zero. */
function affine(id: string, name: string, symbol: string, scale: number, offset: number): Unit {
  return {
    id,
    name,
    symbol,
    toBase: (v) => (v + offset) * scale,
    fromBase: (b) => b / scale - offset,
  };
}

const INCH = 0.0254;
const FOOT = 0.3048;
const YARD = 0.9144;
const MILE = 1609.344;
const POUND = 0.45359237;
const GAL_US = 3.785411784;
const GAL_UK = 4.54609;
const POUND_FORCE = POUND * 9.80665;
const DAY = 86400;
const GREGORIAN_YEAR = DAY * 365.2425;

const length: UnitCategory = {
  id: 'length',
  label: 'Length',
  defaultFrom: 'cm',
  defaultTo: 'in',
  allowNegative: false,
  units: [
    linear('um', 'Micrometre', 'µm', 1e-6),
    linear('mm', 'Millimetre', 'mm', 1e-3),
    linear('cm', 'Centimetre', 'cm', 1e-2),
    linear('m', 'Metre', 'm', 1),
    linear('km', 'Kilometre', 'km', 1e3),
    linear('in', 'Inch', 'in', INCH),
    linear('ft', 'Foot', 'ft', FOOT),
    linear('yd', 'Yard', 'yd', YARD),
    linear('mi', 'Mile', 'mi', MILE),
    linear('nmi', 'Nautical mile', 'nmi', 1852),
  ],
};

const weight: UnitCategory = {
  id: 'weight',
  label: 'Weight',
  defaultFrom: 'kg',
  defaultTo: 'lb',
  allowNegative: false,
  units: [
    linear('mg', 'Milligram', 'mg', 1e-6),
    linear('g', 'Gram', 'g', 1e-3),
    linear('kg', 'Kilogram', 'kg', 1),
    linear('t', 'Tonne (metric)', 't', 1e3),
    linear('ct', 'Carat', 'ct', 2e-4),
    linear('oz', 'Ounce', 'oz', POUND / 16),
    linear('lb', 'Pound', 'lb', POUND),
    linear('st', 'Stone', 'st', POUND * 14),
    linear('ton-us', 'Short ton (US)', 'ton US', POUND * 2000),
    linear('ton-uk', 'Long ton (UK)', 'ton UK', POUND * 2240),
  ],
};

const temperature: UnitCategory = {
  id: 'temperature',
  label: 'Temperature',
  defaultFrom: 'c',
  defaultTo: 'f',
  allowNegative: true,
  // Base is kelvin; nothing is colder than absolute zero.
  isValidBase: (kelvin) => kelvin >= 0,
  units: [
    affine('c', 'Celsius', '°C', 1, 273.15),
    affine('f', 'Fahrenheit', '°F', 5 / 9, 459.67),
    linear('k', 'Kelvin', 'K', 1),
    linear('r', 'Rankine', '°R', 5 / 9),
  ],
};

const area: UnitCategory = {
  id: 'area',
  label: 'Area',
  defaultFrom: 'm2',
  defaultTo: 'ft2',
  allowNegative: false,
  units: [
    linear('mm2', 'Square millimetre', 'mm²', 1e-6),
    linear('cm2', 'Square centimetre', 'cm²', 1e-4),
    linear('m2', 'Square metre', 'm²', 1),
    linear('ha', 'Hectare', 'ha', 1e4),
    linear('km2', 'Square kilometre', 'km²', 1e6),
    linear('in2', 'Square inch', 'in²', INCH * INCH),
    linear('ft2', 'Square foot', 'ft²', FOOT * FOOT),
    linear('yd2', 'Square yard', 'yd²', YARD * YARD),
    linear('ac', 'Acre', 'ac', 4046.8564224),
    linear('mi2', 'Square mile', 'mi²', MILE * MILE),
  ],
};

const volume: UnitCategory = {
  id: 'volume',
  label: 'Volume',
  defaultFrom: 'cup-us',
  defaultTo: 'ml',
  allowNegative: false,
  units: [
    linear('ml', 'Millilitre', 'mL', 1e-3),
    linear('l', 'Litre', 'L', 1),
    linear('m3', 'Cubic metre', 'm³', 1e3),
    linear('tsp-us', 'Teaspoon (US)', 'tsp', GAL_US / 768),
    linear('tbsp-us', 'Tablespoon (US)', 'tbsp', GAL_US / 256),
    linear('floz-us', 'Fluid ounce (US)', 'fl oz', GAL_US / 128),
    linear('cup-us', 'Cup (US)', 'cup', GAL_US / 16),
    linear('cup-metric', 'Cup (metric)', 'cup (metric)', 0.25),
    linear('pt-us', 'Pint (US)', 'pt', GAL_US / 8),
    linear('qt-us', 'Quart (US)', 'qt', GAL_US / 4),
    linear('gal-us', 'Gallon (US)', 'gal', GAL_US),
    linear('floz-uk', 'Fluid ounce (UK)', 'fl oz UK', GAL_UK / 160),
    linear('pt-uk', 'Pint (UK)', 'pt UK', GAL_UK / 8),
    linear('gal-uk', 'Gallon (UK)', 'gal UK', GAL_UK),
    linear('in3', 'Cubic inch', 'in³', INCH ** 3 * 1e3),
    linear('ft3', 'Cubic foot', 'ft³', FOOT ** 3 * 1e3),
  ],
};

const speed: UnitCategory = {
  id: 'speed',
  label: 'Speed',
  defaultFrom: 'kmh',
  defaultTo: 'mph',
  allowNegative: false,
  units: [
    linear('mps', 'Metre per second', 'm/s', 1),
    linear('kmh', 'Kilometre per hour', 'km/h', 1 / 3.6),
    linear('mph', 'Mile per hour', 'mph', MILE / 3600),
    linear('kn', 'Knot', 'kn', 1852 / 3600),
    linear('fps', 'Foot per second', 'ft/s', FOOT),
  ],
};

const data: UnitCategory = {
  id: 'data',
  label: 'Data size',
  defaultFrom: 'gb',
  defaultTo: 'gib',
  allowNegative: false,
  units: [
    linear('bit', 'Bit', 'bit', 1 / 8),
    linear('kbit', 'Kilobit', 'kbit', 1e3 / 8),
    linear('mbit', 'Megabit', 'Mbit', 1e6 / 8),
    linear('gbit', 'Gigabit', 'Gbit', 1e9 / 8),
    linear('b', 'Byte', 'B', 1),
    linear('kb', 'Kilobyte', 'kB', 1e3),
    linear('mb', 'Megabyte', 'MB', 1e6),
    linear('gb', 'Gigabyte', 'GB', 1e9),
    linear('tb', 'Terabyte', 'TB', 1e12),
    linear('pb', 'Petabyte', 'PB', 1e15),
    linear('kib', 'Kibibyte', 'KiB', 2 ** 10),
    linear('mib', 'Mebibyte', 'MiB', 2 ** 20),
    linear('gib', 'Gibibyte', 'GiB', 2 ** 30),
    linear('tib', 'Tebibyte', 'TiB', 2 ** 40),
    linear('pib', 'Pebibyte', 'PiB', 2 ** 50),
  ],
};

const time: UnitCategory = {
  id: 'time',
  label: 'Time',
  defaultFrom: 'h',
  defaultTo: 'min',
  allowNegative: false,
  units: [
    linear('ns', 'Nanosecond', 'ns', 1e-9),
    linear('us', 'Microsecond', 'µs', 1e-6),
    linear('ms', 'Millisecond', 'ms', 1e-3),
    linear('s', 'Second', 's', 1),
    linear('min', 'Minute', 'min', 60),
    linear('h', 'Hour', 'h', 3600),
    linear('d', 'Day', 'd', DAY),
    linear('wk', 'Week', 'wk', DAY * 7),
    // Average Gregorian month / year (365.2425 days).
    linear('mo', 'Month (average)', 'mo', GREGORIAN_YEAR / 12),
    linear('yr', 'Year (average)', 'yr', GREGORIAN_YEAR),
  ],
};

const pressure: UnitCategory = {
  id: 'pressure',
  label: 'Pressure',
  defaultFrom: 'psi',
  defaultTo: 'bar',
  allowNegative: false,
  units: [
    linear('pa', 'Pascal', 'Pa', 1),
    linear('hpa', 'Hectopascal', 'hPa', 100),
    linear('kpa', 'Kilopascal', 'kPa', 1e3),
    linear('mpa', 'Megapascal', 'MPa', 1e6),
    linear('mbar', 'Millibar', 'mbar', 100),
    linear('bar', 'Bar', 'bar', 1e5),
    linear('atm', 'Standard atmosphere', 'atm', 101325),
    linear('psi', 'Pound per square inch', 'psi', POUND_FORCE / (INCH * INCH)),
    linear('torr', 'Torr', 'Torr', 101325 / 760),
    linear('mmhg', 'Millimetre of mercury', 'mmHg', 133.322387415),
    linear('inhg', 'Inch of mercury', 'inHg', 3386.389),
  ],
};

const energy: UnitCategory = {
  id: 'energy',
  label: 'Energy',
  defaultFrom: 'kcal',
  defaultTo: 'kj',
  allowNegative: false,
  units: [
    linear('j', 'Joule', 'J', 1),
    linear('kj', 'Kilojoule', 'kJ', 1e3),
    linear('mj', 'Megajoule', 'MJ', 1e6),
    linear('cal', 'Calorie', 'cal', 4.184),
    linear('kcal', 'Kilocalorie (food Calorie)', 'kcal', 4184),
    linear('wh', 'Watt-hour', 'Wh', 3600),
    linear('kwh', 'Kilowatt-hour', 'kWh', 3.6e6),
    linear('btu', 'British thermal unit', 'BTU', 1055.05585262),
    linear('ftlbf', 'Foot-pound', 'ft·lbf', FOOT * POUND_FORCE),
    linear('ev', 'Electronvolt', 'eV', 1.602176634e-19),
  ],
};

const fuel: UnitCategory = {
  id: 'fuel',
  label: 'Fuel economy',
  defaultFrom: 'l100km',
  defaultTo: 'mpg-us',
  allowNegative: false,
  // Base is km/L; 0 km/L (or 0 L/100 km) has no meaningful inverse.
  isValidBase: (kmPerLitre) => kmPerLitre > 0 && Number.isFinite(kmPerLitre),
  units: [
    linear('kml', 'Kilometres per litre', 'km/L', 1),
    inverse('l100km', 'Litres per 100 km', 'L/100 km', 100),
    linear('mpg-us', 'Miles per gallon (US)', 'mpg US', MILE / 1000 / GAL_US),
    linear('mpg-uk', 'Miles per gallon (UK)', 'mpg UK', MILE / 1000 / GAL_UK),
  ],
};

const angle: UnitCategory = {
  id: 'angle',
  label: 'Angle',
  defaultFrom: 'deg',
  defaultTo: 'rad',
  allowNegative: false,
  units: [
    linear('deg', 'Degree', '°', 1),
    linear('rad', 'Radian', 'rad', 180 / Math.PI),
    linear('grad', 'Gradian', 'grad', 0.9),
    linear('arcmin', 'Arcminute', '′', 1 / 60),
    linear('arcsec', 'Arcsecond', '″', 1 / 3600),
    linear('turn', 'Turn', 'turn', 360),
  ],
};

export const CATEGORIES: readonly UnitCategory[] = [
  length,
  weight,
  temperature,
  area,
  volume,
  speed,
  data,
  time,
  pressure,
  energy,
  fuel,
  angle,
];

export function getCategory(id: UnitCategoryId): UnitCategory {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];
}

export function getUnit(category: UnitCategory, id: string): Unit {
  return category.units.find((u) => u.id === id) ?? category.units[0];
}
