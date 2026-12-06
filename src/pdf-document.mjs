import bidiFactory from '../assets/pdf/bidi.mjs';

const bidi = bidiFactory();
const asset = name => new URL('../assets/pdf/' + name, import.meta.url);
const files = [
  { family: 'Ofek Sans', weight: 400, file: 'NotoSansHebrew-Regular.ttf' },
  { family: 'Ofek Sans', weight: 700, file: 'NotoSansHebrew-Bold.ttf' },
  { family: 'Ofek Serif', weight: 700, file: 'FrankRuhlLibre-Bold.ttf' },
  { family: 'Ofek David', weight: 400, file: 'DavidLibre-Regular.ttf' },
  { family: 'Ofek David', weight: 700, file: 'DavidLibre-Bold.ttf' },
];
let fonts;
let library;

export function loadPdfFonts() {
  fonts ??= Promise.all(files.map(async entry => {
    const response = await fetch(asset(entry.file));
    if (!response.ok) throw new Error('Could not load ' + entry.file);
    const bytes = await response.arrayBuffer();
    const face = new FontFace(entry.family, bytes, { weight: String(entry.weight) });
    document.fonts.add(await face.load());
    return { ...entry, bytes };
  })).catch(error => { fonts = undefined; throw error; });
  return fonts;
}

function loadPdfLibrary() {
  library ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = asset('jspdf.umd.min.js');
    script.onload = () => resolve(globalThis.jspdf.jsPDF);
    script.onerror = () => reject(new Error('Could not load PDF library'));
    document.head.append(script);
  }).catch(error => { library = undefined; throw error; });
  return library;
}

const bidiControls = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const mm = value => value / 4;
const pt = value => mm(value) * 72 / 25.4;

export async function createPdf(design) {
  const [jsPDF, registeredFonts] = await Promise.all([loadPdfLibrary(), loadPdfFonts()]);
  const pdf = new jsPDF({
    unit: 'mm', format: [design.width, design.height], orientation: design.width > design.height ? 'l' : 'p',
    compress: true, putOnlyUsedFonts: true,
  });
  pdf.setLanguage('he-IL');
  for (const { family, weight, file, bytes } of registeredFonts) {
    const binary = Array.from(new Uint8Array(bytes), byte => String.fromCharCode(byte)).join('');
    pdf.addFileToVFS(file, binary);
    pdf.addFont(file, family, weight === 700 ? 'bold' : 'normal');
  }
  return pdf;
}

export function writePdfShape(pdf, shape) {
  if (shape.type === 'rect') {
    pdf.setFillColor(shape.color);
    const radius = Array.isArray(shape.radius) ? Math.max(...shape.radius) : shape.radius || 0;
    if (radius > 0) pdf.roundedRect(mm(shape.x), mm(shape.y), mm(shape.width), mm(shape.height), mm(radius), mm(radius), 'F');
    else pdf.rect(mm(shape.x), mm(shape.y), mm(shape.width), mm(shape.height), 'F');
  } else if (shape.type === 'strokeRect') {
    pdf.setDrawColor(shape.color);
    pdf.setLineWidth(mm(shape.lineWidth || 1));
    const radius = Array.isArray(shape.radius) ? Math.max(...shape.radius) : shape.radius || 0;
    if (radius > 0) pdf.roundedRect(mm(shape.x), mm(shape.y), mm(shape.width), mm(shape.height), mm(radius), mm(radius), 'S');
    else pdf.rect(mm(shape.x), mm(shape.y), mm(shape.width), mm(shape.height), 'S');
  } else if (shape.type === 'line') {
    pdf.setDrawColor(shape.color);
    pdf.setLineWidth(mm(shape.lineWidth || 1));
    if (shape.dash?.length) pdf.setLineDashPattern(shape.dash.map(mm), 0);
    pdf.line(mm(shape.x1), mm(shape.y1), mm(shape.x2), mm(shape.y2));
    if (shape.dash?.length) pdf.setLineDashPattern([], 0);
  }
}

export function writePdfText(pdf, { value, x, y, size, font, bold, color, direction, align, width, scaleY }) {
  if (!value.trim()) return;
  const visual = bidi.getReorderedString(value, bidi.getEmbeddingLevels(value, direction)).replace(bidiControls, '');
  pdf.setFont(font, bold ? 'bold' : 'normal');
  pdf.setFontSize(pt(size * scaleY));
  pdf.setTextColor(color);
  const actualWidth = pdf.getTextWidth(visual);
  if (!actualWidth) return;
  const left = x - (align === 'right' ? width : align === 'center' ? width / 2 : 0);
  pdf.text(visual, mm(left), mm(y), {
    baseline: 'alphabetic', horizontalScale: mm(width) / actualWidth,
    isInputVisual: true, isOutputVisual: true, isInputRtl: false, isOutputRtl: false,
  });
}
