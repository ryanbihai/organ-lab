// 从 Anatomy Studio 的 atlas.json + 分块几何导出「人体层」单文件二进制，供 hybrid viewer 直接加载。
// 用法：node scripts/export-body.mjs [group ...]   默认 skin skeleton
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const modelsDir = join(here, '../../anatomy-studio/public/models');
const outDir = join(here, '../public/body');
mkdirSync(outDir, { recursive: true });

const argv = process.argv.slice(2);
const sexIdx = argv.indexOf('--sex');
const sex = sexIdx >= 0 ? argv[sexIdx + 1] : 'male';
const positional = argv.filter((a, i) => a !== '--sex' && !(sexIdx >= 0 && i === sexIdx + 1));
const want = positional.length ? positional : ['skin', 'skeleton', 'ribsFront'];
const atlasName = sex === 'female' ? 'atlas-female.json' : 'atlas.json';
const outSuffix = sex === 'female' ? '-female' : '';
const atlas = JSON.parse(readFileSync(join(modelsDir, atlasName), 'utf8'));

// 前侧胸廓（肋骨 + 胸骨 + 肋软骨）：单独成组，特写器官时可淡出，避免肋骨条纹挡器官
const isFrontRib = (p) => /sternum|\brib\b|costal cartilage/i.test(p.name);
const pick = {
  skin: sex === 'female' ? (p) => p.id === 'HRAF0003' : (p) => p.id === 'FJ2810',
  skeleton: (p) => p.system === 'skeletal' && !isFrontRib(p),
  ribsFront: (p) => p.system === 'skeletal' && isFrontRib(p),
  muscles: (p) => p.system === 'muscular',
};

const chunkCache = new Map();
function chunkOf(p) {
  if (!chunkCache.has(p.chunk)) {
    const url = atlas.chunks[p.chunk].url;
    const name = url.split('/').pop();
    chunkCache.set(p.chunk, gunzipSync(readFileSync(join(modelsDir, name + '.gz'))));
  }
  return Buffer.from(chunkCache.get(p.chunk));
}

// 组装：每个 group 的 pos(Float32) / nor(Int16, normalized) / idx(Uint32) 连续存放，记录字节偏移
const sections = [];
let cursor = 0;
const groups = {};
const align = (n, a) => (n + a - 1) & ~(a - 1);

for (const name of want) {
  const parts = atlas.parts.filter(pick[name]);
  if (!parts.length) throw new Error('empty group ' + name);
  let vcount = 0, icount = 0;
  for (const p of parts) { vcount += p.vertexCount; icount += p.indexCount; }
  const pos = new Float32Array(vcount * 3);
  const nor = new Int16Array(vcount * 3);
  const idx = new Uint32Array(icount);
  let vo = 0, io = 0;
  for (const p of parts) {
    const buf = chunkOf(p);
    const pPos = new Float32Array(buf.buffer, buf.byteOffset + p.positions, p.vertexCount * 3);
    const pNor = new Int16Array(buf.buffer, buf.byteOffset + p.normals, p.vertexCount * 3);
    const pIdx = new Uint32Array(buf.buffer, buf.byteOffset + p.indices, p.indexCount);
    pos.set(pPos, vo * 3);
    nor.set(pNor, vo * 3);
    for (let i = 0; i < p.indexCount; i++) idx[io + i] = pIdx[i] + vo;
    vo += p.vertexCount;
    io += p.indexCount;
  }
  const g = { vcount, icount };
  cursor = align(cursor, 4); g.pos = cursor; sections.push({ off: cursor, buf: Buffer.from(pos.buffer) }); cursor += pos.byteLength;
  cursor = align(cursor, 4); g.nor = cursor; sections.push({ off: cursor, buf: Buffer.from(nor.buffer) }); cursor += nor.byteLength;
  cursor = align(cursor, 4); g.idx = cursor; sections.push({ off: cursor, buf: Buffer.from(idx.buffer) }); cursor += idx.byteLength;
  groups[name] = g;
  console.log(name, 'parts', parts.length, 'verts', vcount, 'tris', icount / 3, 'MB', (cursor / 1e6).toFixed(1));
}

// 按对齐后的布局拼装
const out = Buffer.alloc(cursor);
for (const s of sections) s.buf.copy(out, s.off);
writeFileSync(join(outDir, 'body' + outSuffix + '.bin'), out);
writeFileSync(join(outDir, 'body' + outSuffix + '.json'), JSON.stringify({ source: sex === 'female' ? 'Anatomy Studio (female: HuBMAP HRA CC BY 4.0 + BoneHub CT skeleton)' : 'Anatomy Studio (male, BodyParts3D CC BY 4.0)', groups }, null, 1));
console.log('written', join(outDir, 'body' + outSuffix + '.bin'), (cursor / 1e6).toFixed(1) + 'MB');
