import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { crc32, deflateSync } from "node:zlib";
import sharp from "sharp";
import { POST } from "@/app/api/uploads/route";
import { GET, HEAD, PATCH } from "@/app/api/uploads/[id]/route";
import { storageDir } from "@/lib/config";

/** DATA_DIR temporário para as rotas (que usam `storageDir()`); `limpar` restaura o ambiente e apaga a pasta. */
export function dataDirTemporario(): { raiz: string; limpar: () => void } {
  const anterior = process.env.DATA_DIR;
  const dir = mkdtempSync(path.join(os.tmpdir(), "quadrinhos-upload-"));
  process.env.DATA_DIR = dir;
  return {
    raiz: storageDir(),
    limpar: () => {
      if (anterior === undefined) delete process.env.DATA_DIR;
      else process.env.DATA_DIR = anterior;
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function sha256(dados: Uint8Array): string {
  return createHash("sha256").update(dados).digest("hex");
}

/** PNG de ruído (incompressível): `largura × altura × 3` bytes dão um arquivo de tamanho parecido. */
export async function pngRuido(largura: number, altura: number, semente = 7): Promise<Buffer> {
  const bruto = Buffer.alloc(largura * altura * 3);
  let x = semente >>> 0 || 1;
  for (let i = 0; i < bruto.length; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    bruto[i] = x & 0xff;
  }
  return sharp(bruto, { raw: { width: largura, height: altura, channels: 3 } }).png({ compressionLevel: 0 }).toBuffer();
}

function bloco(tipo: string, dados: Buffer): Buffer {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, "ascii"), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tamanho, corpo, crc]);
}

/**
 * PNG com cabeçalho de `largura × altura` e quase nenhum dado: o cabeçalho promete a imagem inteira
 * (bomba de descompressão), mas o arquivo tem poucos bytes.
 */
export function pngSoCabecalho(largura: number, altura: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr.writeUInt8(8, 8); // 8 bits
  ihdr.writeUInt8(0, 9); // tons de cinza
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco("IHDR", ihdr),
    bloco("IDAT", deflateSync(Buffer.alloc(largura + 1))), // só a primeira linha
    bloco("IEND", Buffer.alloc(0)),
  ]);
}

export async function pngPequeno(largura = 800, altura = 600): Promise<Buffer> {
  return sharp({ create: { width: largura, height: altura, channels: 4, background: { r: 30, g: 90, b: 160, alpha: 1 } } })
    .png()
    .toBuffer();
}

export async function jpegPequeno(): Promise<Buffer> {
  return sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 200, g: 50, b: 50 } } })
    .jpeg()
    .toBuffer();
}

const BASE = "http://teste.local";

function ctx(id: string) {
  return { params: Promise.resolve({ id }) };
}

/** `fetch` que despacha direto para as rotas de `src/app/api/uploads/**`, sem servidor. */
export const fetchDasRotas: typeof fetch = async (entrada, init) => {
  const req = new Request(new URL(String(entrada), BASE), init);
  const { pathname } = new URL(req.url);
  if (pathname === "/api/uploads" && req.method === "POST") return POST(req);
  const m = /^\/api\/uploads\/([^/]+)$/.exec(pathname);
  if (!m) return new Response(null, { status: 404 });
  const id = decodeURIComponent(m[1]!);
  if (req.method === "HEAD") return HEAD(req, ctx(id));
  if (req.method === "GET") return GET(req, ctx(id));
  if (req.method === "PATCH") return PATCH(req, ctx(id));
  return new Response(null, { status: 405 });
};

export function criar(corpo: unknown): Promise<Response> {
  return POST(new Request(`${BASE}/api/uploads`, { method: "POST", body: JSON.stringify(corpo) }));
}

export function patch(id: string, offset: number | string | null, corpo: Uint8Array): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/offset+octet-stream" };
  if (offset !== null) headers["Upload-Offset"] = String(offset);
  return PATCH(new Request(`${BASE}/api/uploads/${id}`, { method: "PATCH", headers, body: corpo as BodyInit }), ctx(id));
}

export function head(id: string): Promise<Response> {
  return HEAD(new Request(`${BASE}/api/uploads/${id}`, { method: "HEAD" }), ctx(id));
}

export function get(id: string): Promise<Response> {
  return GET(new Request(`${BASE}/api/uploads/${id}`), ctx(id));
}
