// Reads files on the device. Nothing is uploaded anywhere.
const PDF = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
const TEXT = /\.(txt|md|csv|tsv|json|js|mjs|ts|py|java|c|cpp|h|html|css|xml|yml|yaml|log|sql|sh)$/i;

export async function readFile(file, onProgress = () => {}) {
  if (file.size > 15e6) throw new Error('File 15 MB se bari hai');
  if (/\.pdf$/i.test(file.name)) {
    const pdfjs = await import(PDF + 'pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = PDF + 'pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const c = await (await doc.getPage(p)).getTextContent();
      pages.push(c.items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join(''));
      onProgress(p, doc.numPages);
    }
    const text = pages.join('\n\n');
    if (!text.trim()) throw new Error('Is PDF mein text nahi (scanned image hai). OCR abhi support nahi.');
    return { name: file.name, text, pages: doc.numPages };
  }
  if (TEXT.test(file.name) || file.type.startsWith('text/')) return { name: file.name, text: await file.text() };
  throw new Error('Ye file type support nahi. PDF, TXT, CSV, JSON ya code file dein.');
}
