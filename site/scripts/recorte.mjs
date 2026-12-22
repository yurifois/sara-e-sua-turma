// Tira o fundo branco da ilustração de um personagem. Quem já vem com fundo transparente passa direto.
import sharp from "sharp";

export async function recortar(buffer, saida) {
  const img = sharp(buffer).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true });
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info, n = w * h;
  let vazados = 0;
  for (let i = 0; i < n; i++) if (data[i * 4 + 3] < 20) vazados++;

  if (vazados < n * 0.02) {
    const min = (i) => Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    const max = (i) => Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    const fundo = new Uint8Array(n);
    // Inunda a partir de "fila" por todo ponto que passa no teste
    const inundar = (fila, passa) => {
      while (fila.length) {
        const i = fila.pop(), x = i % w;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
          if (j >= 0 && j < n && !fundo[j] && passa(j)) { fundo[j] = 1; fila.push(j); }
        }
      }
    };
    const borda = [];
    for (let i = 0; i < n; i++) {
      const x = i % w, y = (i / w) | 0;
      if ((x === 0 || y === 0 || x === w - 1 || y === h - 1) && min(i) >= 238) { fundo[i] = 1; borda.push(i); }
    }
    if (borda.length > (w + h) * 0.8) {
      inundar(borda, (j) => min(j) >= 238);
      // Sombra do chão: clara, sem cor, só na faixa de baixo do desenho
      let topo = h, base = 0;
      for (let i = 0; i < n; i++) if (!fundo[i]) { const y = (i / w) | 0; if (y < topo) topo = y; if (y > base) base = y; }
      const faixa = Math.floor(base - (base - topo) * 0.13), fila = [];
      for (let i = faixa * w; i < n; i++) if (fundo[i]) fila.push(i);
      inundar(fila, (j) => j >= faixa * w && min(j) >= 170 && max(j) - min(j) <= 34);
      // Fica só a maior peça: o personagem
      const peca = new Int32Array(n); let melhor = 0, tam = 0, id = 0;
      for (let s = 0; s < n; s++) {
        if (fundo[s] || peca[s]) continue;
        let c = 1; const f = [s]; peca[s] = ++id;
        while (f.length) {
          const i = f.pop(), x = i % w;
          for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !fundo[j] && !peca[j]) { peca[j] = id; c++; f.push(j); }
        }
        if (c > tam) { tam = c; melhor = id; }
      }
      const mascara = Buffer.alloc(n);
      for (let i = 0; i < n; i++) mascara[i] = peca[i] === melhor ? 255 : 0;
      const suave = await sharp(mascara, { raw: { width: w, height: h, channels: 1 } }).blur(0.8).extractChannel(0).raw().toBuffer();
      for (let i = 0; i < n; i++) data[i * 4 + 3] = Math.max(0, Math.min(255, ((suave[i] - 90) * 255) / 165));
    }
  }
  await sharp(data, { raw: { width: w, height: h, channels: 4 } }).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 })
    .resize({ height: 1000, withoutEnlargement: true }).webp({ quality: 88 }).toFile(saida);
}
