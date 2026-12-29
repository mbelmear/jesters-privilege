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
  const body: unknown = await (await fetchOk(`${API}?${asked}`)).json();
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

async function fetchOk(url: string): Promise<Response> {
  const response = await fetchWithTimeout(url, {
    headers: { "User-Agent": USER_AGENT },
  }).catch((error: unknown) => {
    throw new Error(`Commons didn't answer ${url}: ${errorMessage(error)}`);
  });
  if (!response.ok) {
    throw new Error(`Commons answered ${response.status} for ${url}`);
  }
  return response;
}

export async function fetchBytes(url: string): Promise<Buffer> {
  return Buffer.from(await (await fetchOk(url)).arrayBuffer());
}
