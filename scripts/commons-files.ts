// Reading Wikimedia Commons, for the scripts that add its files to the site:
// add-painting.ts and add-person-picture.ts.
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { errorMessage, fetchWithTimeout } from "@/lib/download";

const API = "https://commons.wikimedia.org/w/api.php";
// Wikimedia asks every client to name itself and give a contact.
const USER_AGENT =
  "JestersPrivilegeSite/1.0 (hello@jestersprivilegepodcast.com)";
const GRID_SIDE = 800;

// One query of the Commons API.
export async function askCommons(query: {
  [name: string]: string;
}): Promise<unknown> {
  const asked = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    ...query,
  });
  const body: unknown = await ask(
    `${API}?${asked}`,
    async (response): Promise<unknown> => response.json()
  );
  // Commons sends an error, such as a busy server's, as a success.
  if (typeof body === "object" && body !== null && "error" in body) {
    throw new Error(`Commons refused: ${JSON.stringify(body.error)}`);
  }
  return body;
}

// A copy of the image ruled in tenths, each line labelled, to read a focal
// point or a crop off. Returns where it was written.
export async function writeGrid(
  script: string,
  slug: string,
  data: Buffer
): Promise<string> {
  const preview = await sharp(data)
    .resize(GRID_SIDE, GRID_SIDE, { fit: "inside" })
    .toBuffer({ resolveWithObject: true });
  const { width, height } = preview.info;
  const lines = Array.from({ length: 9 }, (_, index) => {
    const tenth = index + 1;
    const x = (width * tenth) / 10;
    const y = (height * tenth) / 10;
    const label = `fill="yellow" stroke="black" stroke-width="0.5" font-size="14" font-family="sans-serif"`;
    return [
      `<line x1="${x}" y1="0" x2="${x}" y2="${height}" stroke="red"/>`,
      `<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="red"/>`,
      `<text x="${x + 2}" y="14" ${label}>.${tenth}</text>`,
      `<text x="2" y="${y - 3}" ${label}>.${tenth}</text>`,
    ].join("");
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${lines}</svg>`;
  const folder = path.join(tmpdir(), script);
  await mkdir(folder, { recursive: true });
  const file = path.join(folder, `${slug}-grid.jpg`);
  await sharp(preview.data)
    .composite([{ input: Buffer.from(svg) }])
    .jpeg()
    .toFile(file);
  return file;
}

async function ask<Answer>(
  url: string,
  read: (response: Response) => Promise<Answer>
): Promise<Answer> {
  // The timeout covers reading the answer too, so both say the address.
  try {
    const response = await fetchWithTimeout(url, {
      headers: { "User-Agent": USER_AGENT },
    });
    if (!response.ok) throw new Error(`it answered ${response.status}`);
    return await read(response);
  } catch (error: unknown) {
    throw new Error(`Commons gave no ${url}: ${errorMessage(error)}`);
  }
}

export async function fetchBytes(url: string): Promise<Buffer> {
  return Buffer.from(await ask(url, (response) => response.arrayBuffer()));
}
