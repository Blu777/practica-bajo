import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { getItemDir } from "./storage";

/**
 * Generates a clean, valid single-page PDF 1.4 document with ASCII-safe text
 * so users can immediately test the embedded PDF viewer without external assets.
 */
function buildSimplePdf(title: string, lines: string[]): Buffer {
  const escapePdf = (text: string) =>
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)");

  const streamOps: string[] = [];
  // Dark header banner
  streamOps.push("0.07 0.09 0.14 rg");
  streamOps.push("0 745 595 97 re f");
  // Amber accent line
  streamOps.push("0.96 0.62 0.04 rg");
  streamOps.push("0 742 595 3 re f");
  // Header title
  streamOps.push("BT");
  streamOps.push("/F2 20 Tf");
  streamOps.push("0.97 0.98 0.99 rg");
  streamOps.push(`42 785 Td (${escapePdf(title)}) Tj`);
  streamOps.push("/F1 10 Tf");
  streamOps.push("0.65 0.72 0.82 rg");
  streamOps.push(`0 -20 Td (Material de estudio de bajo electrico - Practica Bajo) Tj`);
  streamOps.push("ET");

  // Body text
  let y = 708;
  for (const line of lines) {
    if (y < 52) break;
    if (line.startsWith("## ")) {
      y -= 8;
      streamOps.push("BT");
      streamOps.push("/F2 13 Tf");
      streamOps.push("0.12 0.16 0.24 rg");
      streamOps.push(`42 ${y} Td (${escapePdf(line.slice(3))}) Tj`);
      streamOps.push("ET");
      y -= 20;
    } else if (line.trim() === "") {
      y -= 10;
    } else {
      streamOps.push("BT");
      streamOps.push("/F1 10.5 Tf");
      streamOps.push("0.18 0.22 0.30 rg");
      streamOps.push(`42 ${y} Td (${escapePdf(line)}) Tj`);
      streamOps.push("ET");
      y -= 16;
    }
  }

  // Footer
  streamOps.push("BT");
  streamOps.push("/F1 9 Tf");
  streamOps.push("0.45 0.50 0.58 rg");
  streamOps.push("42 28 Td (Generado automaticamente como ejemplo inicial - Practica Bajo) Tj");
  streamOps.push("ET");

  const streamContent = streamOps.join("\n");
  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `6 0 obj\n<< /Length ${Buffer.byteLength(streamContent, "utf8")} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

/**
 * Generates a short 4-bar 80 BPM drum/click groove WAV (16-bit PCM mono, 22050 Hz)
 * so the audio player works right out of the box.
 */
function buildDrumLoopWav(bpm = 80, bars = 4): Buffer {
  const sampleRate = 22050;
  const beats = bars * 4;
  const beatDuration = 60 / bpm;
  const totalSamples = Math.floor(beats * beatDuration * sampleRate);
  const pcm = new Int16Array(totalSamples);

  for (let b = 0; b < beats; b += 1) {
    const startSample = Math.floor(b * beatDuration * sampleRate);
    const beatInBar = b % 4;
    const freq = beatInBar === 0 ? 110 : beatInBar === 2 ? 165 : 440;
    const durSamples = Math.floor(0.11 * sampleRate);

    for (let i = 0; i < durSamples && startSample + i < totalSamples; i += 1) {
      const t = i / sampleRate;
      const env = Math.exp(-t * 28);
      const pitchDrop = beatInBar === 0 ? Math.exp(-t * 18) * 70 : 0;
      const sample = Math.sin(2 * Math.PI * (freq + pitchDrop) * t) * env * 0.65;
      pcm[startSample + i] = Math.max(-32767, Math.min(32767, Math.round(sample * 32767)));
    }

    // Eighth-note hi-hat tick
    const offbeatSample = Math.floor((b + 0.5) * beatDuration * sampleRate);
    const hatSamples = Math.floor(0.035 * sampleRate);
    for (let i = 0; i < hatSamples && offbeatSample + i < totalSamples; i += 1) {
      const t = i / sampleRate;
      const env = Math.exp(-t * 85);
      const noise = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const sample = noise * env * 0.25;
      pcm[offbeatSample + i] = Math.max(-32767, Math.min(32767, Math.round(sample * 32767)));
    }
  }

  const dataSize = pcm.length * 2;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // Mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, Buffer.from(pcm.buffer)]);
}

function buildFingeringSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 340" width="820" height="340">
  <rect width="820" height="340" rx="16" fill="#0f172a"/>
  <text x="36" y="46" fill="#f8fafc" font-family="Arial, sans-serif" font-size="22" font-weight="bold">Ejercicio 1-2-3-4 — Independencia de Mano Izquierda (Trastes 5 al 8)</text>
  <text x="36" y="72" fill="#94a3b8" font-family="Arial, sans-serif" font-size="13">Un dedo por traste · Alternar índice y medio en mano derecha · Mantener los dedos cerca de las cuerdas</text>
  <!-- Fretboard -->
  <rect x="90" y="105" width="660" height="170" rx="8" fill="#1e293b" stroke="#334155" stroke-width="2"/>
  <!-- Frets -->
  <line x1="255" y1="105" x2="255" y2="275" stroke="#475569" stroke-width="3"/>
  <line x1="420" y1="105" x2="420" y2="275" stroke="#475569" stroke-width="3"/>
  <line x1="585" y1="105" x2="585" y2="275" stroke="#475569" stroke-width="3"/>
  <!-- Strings -->
  <line x1="90" y1="135" x2="750" y2="135" stroke="#cbd5e1" stroke-width="2"/>
  <line x1="90" y1="175" x2="750" y2="175" stroke="#cbd5e1" stroke-width="2.8"/>
  <line x1="90" y1="215" x2="750" y2="215" stroke="#cbd5e1" stroke-width="3.6"/>
  <line x1="90" y1="255" x2="750" y2="255" stroke="#cbd5e1" stroke-width="4.5"/>
  <!-- String labels -->
  <text x="58" y="140" fill="#94a3b8" font-family="monospace" font-size="16" font-weight="bold">G</text>
  <text x="58" y="180" fill="#94a3b8" font-family="monospace" font-size="16" font-weight="bold">D</text>
  <text x="58" y="220" fill="#94a3b8" font-family="monospace" font-size="16" font-weight="bold">A</text>
  <text x="58" y="260" fill="#94a3b8" font-family="monospace" font-size="16" font-weight="bold">E</text>
  <!-- Fret numbers -->
  <text x="166" y="302" fill="#64748b" font-family="monospace" font-size="14">Traste 5</text>
  <text x="331" y="302" fill="#64748b" font-family="monospace" font-size="14">Traste 6</text>
  <text x="496" y="302" fill="#64748b" font-family="monospace" font-size="14">Traste 7</text>
  <text x="656" y="302" fill="#64748b" font-family="monospace" font-size="14">Traste 8</text>
  <!-- Finger dots on E string -->
  <circle cx="172" cy="255" r="15" fill="#f59e0b"/><text x="167" y="260" fill="#0f172a" font-family="Arial" font-size="14" font-weight="bold">1</text>
  <circle cx="337" cy="255" r="15" fill="#f59e0b"/><text x="332" y="260" fill="#0f172a" font-family="Arial" font-size="14" font-weight="bold">2</text>
  <circle cx="502" cy="255" r="15" fill="#f59e0b"/><text x="497" y="260" fill="#0f172a" font-family="Arial" font-size="14" font-weight="bold">3</text>
  <circle cx="667" cy="255" r="15" fill="#f59e0b"/><text x="662" y="260" fill="#0f172a" font-family="Arial" font-size="14" font-weight="bold">4</text>
  <!-- Finger dots on A string -->
  <circle cx="172" cy="215" r="14" fill="#38bdf8" opacity="0.85"/><text x="167" y="220" fill="#0f172a" font-family="Arial" font-size="13" font-weight="bold">1</text>
  <circle cx="337" cy="215" r="14" fill="#38bdf8" opacity="0.85"/><text x="332" y="220" fill="#0f172a" font-family="Arial" font-size="13" font-weight="bold">2</text>
  <circle cx="502" cy="215" r="14" fill="#38bdf8" opacity="0.85"/><text x="497" y="220" fill="#0f172a" font-family="Arial" font-size="13" font-weight="bold">3</text>
  <circle cx="667" cy="215" r="14" fill="#38bdf8" opacity="0.85"/><text x="662" y="220" fill="#0f172a" font-family="Arial" font-size="13" font-weight="bold">4</text>
</svg>`;
}

export function seedInitialDataIfEmpty(db: DatabaseSync): void {
  const row = db.prepare(`SELECT COUNT(*) as count FROM items`).get() as { count: number };
  if (row.count > 0) return;

  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400_000).toISOString();

  // 1. Teoría (sin video) — con PDF real
  const theorySlug = "modos-escala-mayor-y-triadas";
  const theoryDir = getItemDir(theorySlug);
  fs.mkdirSync(theoryDir, { recursive: true });

  const theoryPdfBuffer = buildSimplePdf("Modos de la Escala Mayor y Triadas en el Bajo", [
    "## 1. Los 7 Modos de la Escala Mayor (ejemplo en Do Mayor)",
    "I   Jonico (Cmaj7)      : 1 - 2 - 3 - 4 - 5 - 6 - 7   | Sonoridad brillante y estable",
    "II  Dorico (Dm7)        : 1 - 2 - b3 - 4 - 5 - 6 - b7 | Menor con 6ta mayor (funk/jazz)",
    "III Frigio (Em7)        : 1 - b2 - b3 - 4 - 5 - b6 - b7 | Tension flamenca/oscura",
    "IV  Lidio (Fmaj7)       : 1 - 2 - 3 - #4 - 5 - 6 - 7  | Luminoso por la #4",
    "V   Mixolidio (G7)      : 1 - 2 - 3 - 4 - 5 - 6 - b7  | Dominante, clave en blues y funk",
    "VI  Eolico (Am7)        : 1 - 2 - b3 - 4 - 5 - b6 - b7 | Escala menor natural",
    "VII Locrio (Bm7b5)      : 1 - b2 - b3 - 4 - b5 - b6 - b7 | Semidisminuido",
    "",
    "## 2. Triadas Basicas en 4 Cuerdas",
    "- Triada Mayor       : Tonica (1) - Tercera Mayor (3) - Quinta Justa (5)",
    "- Triada Menor       : Tonica (1) - Tercera Menor (b3) - Quinta Justa (5)",
    "- Triada Disminuida  : Tonica (1) - Tercera Menor (b3) - Quinta Disminuida (b5)",
    "",
    "## 3. Rutina sugerida de estudio (15 minutos)",
    "1. Tocar cada modo en 1 octava diciendo en voz alta los intervalos (1, b3, 5, b7).",
    "2. Conectar la triada de IIm7 -> V7 -> Imaj7 en la misma zona del diapason (trastes 5 a 9).",
    "3. Practicar con metronomo en negras a 70 BPM enfatizando la 3ra y la 7ma en los tiempos 1 y 3.",
  ]);
  const theoryPdfName = "guia-modos-y-triadas.pdf";
  fs.writeFileSync(path.join(theoryDir, theoryPdfName), theoryPdfBuffer);

  const theoryInsert = db
    .prepare(
      `INSERT INTO items (slug, title, type, status, tags, bpm_current, bpm_target, notes, youtube_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      theorySlug,
      "Modos de la Escala Mayor y Tríadas en el Diapasón",
      "teoria",
      "practicando",
      JSON.stringify(["Armonía", "Escalas", "Lectura"]),
      null,
      null,
      `## Puntos clave para recordar\n\n- El modo **Dórico** (II) y el **Mixolidio** (V) son los más usados en funk y groove.\n- Al practicar tríadas, prestar atención a los **grados guía** (\`3\` y \`7\`).\n\n### Próximo objetivo\nConectar \`Dm7 -> G7 -> Cmaj7\` sin mover la mano izquierda fuera de los trastes 5–8.`,
      null,
      daysAgo(3),
      daysAgo(1)
    );

  db.prepare(
    `INSERT INTO attachments (item_id, filename, original_name, mime_type, kind, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    Number(theoryInsert.lastInsertRowid),
    theoryPdfName,
    "Guía - Modos y Tríadas.pdf",
    "application/pdf",
    "pdf",
    theoryPdfBuffer.byteLength,
    daysAgo(3)
  );

  // 2. Ejercicio (con BPM, sin video) — con diagrama SVG y loop de batería WAV
  const exSlug = "independencia-1234-permutaciones";
  const exDir = getItemDir(exSlug);
  fs.mkdirSync(exDir, { recursive: true });

  const svgContent = buildFingeringSvg();
  const svgName = "diagrama-digitacion-1234.svg";
  fs.writeFileSync(path.join(exDir, svgName), svgContent, "utf8");

  const wavBuffer = buildDrumLoopWav(80, 4);
  const wavName = "loop-bateria-80bpm.wav";
  fs.writeFileSync(path.join(exDir, wavName), wavBuffer);

  const exInsert = db
    .prepare(
      `INSERT INTO items (slug, title, type, status, tags, bpm_current, bpm_target, notes, youtube_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      exSlug,
      "Independencia 1-2-3-4 y Permutaciones de Mano Izquierda",
      "ejercicio",
      "practicando",
      JSON.stringify(["Técnica", "Mano izquierda", "Mano derecha"]),
      80,
      120,
      `## Rutina diaria (10 min)\n\n1. Calentar 2 minutos con \`1-2-3-4\` en corcheas a **80 BPM**.\n2. Pasar a permutaciones: \`1-3-2-4\` y \`1-4-2-3\`.\n3. Cuidar que el dedo meñique (4) no se levante demasiado al tocar con los otros dedos.\n\n> Subir de a **5 BPM** solo cuando salga limpio 4 compases seguidos sin trasteos.`,
      null,
      daysAgo(2),
      daysAgo(0)
    );
  const exId = Number(exInsert.lastInsertRowid);

  db.prepare(
    `INSERT INTO attachments (item_id, filename, original_name, mime_type, kind, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(exId, svgName, "Diagrama Digitación 1-2-3-4.svg", "image/svg+xml", "image", Buffer.byteLength(svgContent), daysAgo(2));

  db.prepare(
    `INSERT INTO attachments (item_id, filename, original_name, mime_type, kind, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(exId, wavName, "Loop de Batería 80 BPM.wav", "audio/wav", "audio", wavBuffer.byteLength, daysAgo(2));

  // 3. Clase (con video MP4 local, PDF, tablatura .gp5 y timestamps clickeables)
  const classSlug = "clase-groove-funk-mi-menor";
  const classDir = getItemDir(classSlug);
  fs.mkdirSync(classDir, { recursive: true });

  const classPdfBuffer = buildSimplePdf("Clase: Groove de Funk en Mi Menor (Em7)", [
    "## Patron Base (Semicorcheas en 4/4 - 92 BPM)",
    "Tiempo 1 : E (cuerda al aire) - ghost - ghost - E octava (traste 7 cuerda A)",
    "Tiempo 2 : G (traste 5 cuerda D) - ghost - A (traste 7 cuerda D) - ghost",
    "Tiempo 3 : E (cuerda al aire) - ghost - D (traste 5 cuerda A) - E (traste 7 cuerda A)",
    "Tiempo 4 : Variacion con hammer-on D->E y muteo seco con mano izquierda",
    "",
    "## Tips de articulacion",
    "- Las notas fantasma (ghost notes) se tocan apoyando los dedos sin presionar hasta el traste.",
    "- Mantener la mano derecha cerca del microfono del puente para mayor definicion.",
    "- Usar el Loop A-B del reproductor entre 00:08 y 00:16 para fijar la variacion ritmica.",
  ]);
  const classPdfName = "partitura-groove-funk-em.pdf";
  fs.writeFileSync(path.join(classDir, classPdfName), classPdfBuffer);

  const gp5Name = "groove-funk-em.gp5";
  const gp5Placeholder = Buffer.from("FICHERO GUITAR PRO 5 DE EJEMPLO - Groove Funk en Em7\n", "utf8");
  fs.writeFileSync(path.join(classDir, gp5Name), gp5Placeholder);

  const classInsert = db
    .prepare(
      `INSERT INTO items (slug, title, type, status, tags, bpm_current, bpm_target, notes, youtube_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      classSlug,
      "Groove de Funk en Mi Menor — Ghost Notes y Slap Básico",
      "clase",
      "por_ver",
      JSON.stringify(["Groove", "Funk", "Slap", "Ritmo"]),
      85,
      100,
      `## Apuntes de la clase\n\n- En \`[00:02]\` se presenta el pulso base con **ghost notes** en semicorcheas.\n- En \`[00:08]\` revisar el cambio de acento en el tiempo 3.\n- En \`[00:16]\` probar el patrón a \`0.75x\` con **Loop A–B** antes de pasarlo a velocidad real.`,
      null,
      daysAgo(1),
      daysAgo(0)
    );
  const classId = Number(classInsert.lastInsertRowid);

  // Copy sample MP4 if available
  const sampleMp4Source = path.resolve(process.cwd(), "seed-assets", "clase-funk-demo.mp4");
  if (fs.existsSync(sampleMp4Source)) {
    const mp4Name = "clase-funk-demo.mp4";
    const mp4Dest = path.join(classDir, mp4Name);
    fs.copyFileSync(sampleMp4Source, mp4Dest);
    const mp4Stat = fs.statSync(mp4Dest);
    db.prepare(
      `INSERT INTO attachments (item_id, filename, original_name, mime_type, kind, size_bytes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(classId, mp4Name, "Clase Funk en Em (Demo).mp4", "video/mp4", "video", mp4Stat.size, daysAgo(1));
  }

  db.prepare(
    `INSERT INTO attachments (item_id, filename, original_name, mime_type, kind, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(classId, classPdfName, "Apunte Groove Funk Em.pdf", "application/pdf", "pdf", classPdfBuffer.byteLength, daysAgo(1));

  db.prepare(
    `INSERT INTO attachments (item_id, filename, original_name, mime_type, kind, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(classId, gp5Name, "groove-funk-em.gp5", "application/octet-stream", "tab", gp5Placeholder.byteLength, daysAgo(1));

  const insertTs = db.prepare(
    `INSERT INTO timestamps (item_id, seconds, label, created_at) VALUES (?, ?, ?, ?)`
  );
  insertTs.run(classId, 2, "Patrón base en Mi menor (semicorcheas)", daysAgo(1));
  insertTs.run(classId, 8, "Variación rítmica con ghost notes", daysAgo(1));
  insertTs.run(classId, 16, "Cierre con octavas y acento de slap", daysAgo(1));
}
