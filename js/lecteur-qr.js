// Travailleur : cherche tous les QR codes d'une image sans bloquer l'interface.
importScripts('../lib/zxing-lecteur.js');
ZXingWASM.prepareZXingModule({ overrides: { locateFile: () => new URL('../lib/zxing_reader.wasm', self.location.href).href }, fireImmediately: true })
  .then(() => postMessage({ pret: true }), (e) => postMessage({ panne: String(e) }));

onmessage = async ({ data: { pixels, w, h } }) => {
  try {
    const r = await ZXingWASM.readBarcodes(new ImageData(new Uint8ClampedArray(pixels), w, h), { formats: ['QRCode'], tryHarder: true, tryRotate: true, tryInvert: false, tryDownscale: true, maxNumberOfSymbols: 24 });
    postMessage({ codes: r.filter((c) => c.isValid && c.text.startsWith('RC:')).map((c) => { const p = c.position; return { id: c.text.slice(3), pts: [p.topLeft, p.topRight, p.bottomRight, p.bottomLeft].map((q) => [q.x, q.y]) }; }) });
  } catch (e) { postMessage({ codes: [], erreur: String(e) }); }
};
