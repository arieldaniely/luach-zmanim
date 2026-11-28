const encoder = new TextEncoder();
const points = mm => (mm * 72 / 25.4).toFixed(3);

export function calendarPdf(images, width, height) {
  const box = points(width) + ' ' + points(height);
  const parts = [];
  const offsets = [0];
  let size = 0;

  function append(content) {
    const bytes = typeof content === 'string' ? encoder.encode(content) : content;
    parts.push(bytes);
    size += bytes.byteLength ?? bytes.size;
  }
  function object(content) {
    offsets.push(size);
    append(offsets.length - 1 + ' 0 obj\n' + content);
  }

  append('%PDF-1.4\n');
  append(new Uint8Array([37, 226, 227, 207, 211, 10]));
  object('<< /Type /Catalog /Pages 2 0 R /Lang (he-IL) >>\nendobj\n');
  const kids = images.map((_, index) => (3 + index * 3) + ' 0 R').join(' ');
  object('<< /Type /Pages /Count ' + images.length + ' /Kids [' + kids + '] >>\nendobj\n');

  for (const { jpeg, pixelWidth, pixelHeight } of images) {
    const page = offsets.length;
    object('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + box + '] /Resources << /XObject << /Calendar ' +
      (page + 2) + ' 0 R >> >> /Contents ' + (page + 1) + ' 0 R >>\nendobj\n');
    const draw = 'q\n' + points(width) + ' 0 0 ' + points(height) + ' 0 0 cm\n/Calendar Do\nQ\n';
    object('<< /Length ' + draw.length + ' >>\nstream\n' + draw + 'endstream\nendobj\n');
    object('<< /Type /XObject /Subtype /Image /Width ' + pixelWidth + ' /Height ' + pixelHeight +
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.size + ' >>\nstream\n');
    append(jpeg);
    append('\nendstream\nendobj\n');
  }

  const start = size;
  append('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
  append(offsets.slice(1).map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join(''));
  append('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n');
  return new Blob(parts, { type: 'application/pdf' });
}
