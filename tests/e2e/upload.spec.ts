import { expect, test } from "@playwright/test";

/** PNG 1×1 válido (transparente). */
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

test("upload retomável pela API do servidor de produção: cria, envia em 2 pedaços com 409 no meio, conclui", async ({ request }) => {
  const criado = await request.post("/api/uploads", { data: { nome: "001.png", tamanho: PNG_1X1.length, tipo: "image/png" } });
  expect(criado.status()).toBe(201);
  const { id, offset, tamanhoPedaco } = (await criado.json()) as { id: string; offset: number; tamanhoPedaco: number };
  expect(offset).toBe(0);
  expect(tamanhoPedaco).toBe(1024 * 1024);

  const metade = 30;
  const p1 = await request.patch(`/api/uploads/${id}`, {
    headers: { "Upload-Offset": "0", "Content-Type": "application/offset+octet-stream" },
    data: PNG_1X1.subarray(0, metade),
  });
  expect(p1.status()).toBe(204);
  expect(p1.headers()["upload-offset"]).toBe(String(metade));

  const fora = await request.patch(`/api/uploads/${id}`, {
    headers: { "Upload-Offset": "0", "Content-Type": "application/offset+octet-stream" },
    data: PNG_1X1.subarray(0, metade),
  });
  expect(fora.status()).toBe(409);

  const h = await request.head(`/api/uploads/${id}`);
  expect(h.headers()["upload-offset"]).toBe(String(metade));

  const p2 = await request.patch(`/api/uploads/${id}`, {
    headers: { "Upload-Offset": String(metade), "Content-Type": "application/offset+octet-stream" },
    data: PNG_1X1.subarray(metade),
  });
  expect(p2.status()).toBe(200);
  expect(await p2.json()).toEqual({ uploadId: id, chave: `envios/${id}.png`, largura: 1, altura: 1, formato: "png" });
});

test("id com path traversal é recusado pela API", async ({ request }) => {
  const r = await request.get("/api/uploads/..%2F..%2Fetc");
  expect(r.status()).toBe(400);
});
