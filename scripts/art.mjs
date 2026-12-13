import { Buffer } from "node:buffer";
// Original, reproducible landscape illustrations. Run npm run art to regenerate.
import sharp from "sharp";
let seed = 72;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function path(d, fill) {
  return `<path d="${d}" fill="${fill}"/>`;
}
function group(x, y, s, body) {
  return `<g transform="translate(${x} ${y}) scale(${s})">${body}</g>`;
}
function sun(x, y, r, c) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
}
function birds(x, y, s, c) {
  return group(
    x,
    y,
    s,
    [
      [0, 0, 1.3],
      [43, -24, 0.72],
      [72, 4, 0.85],
      [18, 23, 0.58],
    ]
      .map(([a, b, k]) =>
        group(a, b, k, path("M0 0Q9 -1 14 5Q17 -1 28 -3Q18 2 14 9Q8 3 0 0", c)),
      )
      .join(""),
  );
}
function pine(x, y, s, c) {
  let d = "M0 -105";
  for (let i = 0; i < 14; i++) {
    const w = (i + 3) * (1 + rand() * 0.55);
    d += " L" + w + " " + (-95 + 6 * i) + " l" + -w / 2 + " -2";
  }
  const half = path(d + "L0 -10Z", c);
  return group(
    x,
    y,
    s,
    half +
      '<g transform="scale(-1 1)">' +
      half +
      "</g>" +
      path("M-2 0L0 -100L2 0", c),
  );
}
function tree(x, y, s, c) {
  return group(
    x,
    y,
    s,
    path("M-2 0L0 -100L2 0", c) +
      path(
        "M0 -112C-6 -109 -9 -78 -10 -60S-15 -11 0 -12S9 -58 8 -69S5 -109 0 -112",
        c,
      ) +
      path("M-4 -21Q-13 -45 0 -107Q-5 -54 -4 -21", "#ddf47633"),
  );
}
function range(w, h, fn, c, rough = 1, forest = false) {
  let d = "M0 " + h,
    trees = "";
  for (let x = 0; x <= w; x += 2) {
    const y = fn(x) + rough * rand();
    d += " L" + x + " " + y;
    if (forest && rand() > 0.35)
      trees += pine(x, y + 5, 0.1 + rand() * 0.38, c);
  }
  return trees + path(d + "L" + w + " " + h + "Z", c);
}
async function render(name, w, h, body, noise) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
  const { data, info } = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const n = (rand() + rand() - 1) * noise;
    for (let k = 0; k < 3; k++)
      data[i + k] = Math.min(255, Math.max(0, data[i + k] + n));
  }
  await sharp(data, { raw: info })
    .webp({ quality: 76 })
    .toFile("public/" + name + ".webp");
}
const sin = Math.sin;
let meadow = range(
  1600,
  400,
  (x) =>
    211 +
    sin(x / 124) * 26 +
    sin(x / 59) * 7 +
    sin(x / 32) * 4 +
    sin(x / 13) * 2 -
    x * 0.026,
  "#dbe6ca",
  2,
);
meadow += range(
  1600,
  400,
  (x) =>
    216 +
    sin(x / 120 - 2) * 24 +
    sin(x / 62) * 12 +
    sin(x / 17) * 2 -
    x * 0.032,
  "#bfdbad",
  2,
);
meadow += path("M0 231 Q260 209 520 254 T960 206 T1600 150V400H0", "#95bf85");
const hill = (d, c) => {
  meadow += path(d + "V430H0Z", c);
};
hill("M0 200 C290 178 421 335 789 270 S1350 214 1600 125", "#cadf72");
hill("M0 207 C250 207 414 358 785 277 S1420 244 1600 133", "#add65e");
for (const [x, y, s] of [
  [63, 221, 0.67],
  [82, 223, 0.98],
  [107, 227, 0.45],
  [609, 296, 0.52],
  [634, 292, 0.78],
  [655, 290, 0.48],
  [1420, 208, 0.72],
  [1444, 201, 0.59],
  [1457, 198, 1.1],
  [1548, 162, 1.03],
  [1570, 155, 0.75],
])
  meadow += tree(x, y, s, "#356d45");
hill("M0 302 Q322 283 615 298 C882 311 1110 125 1600 255", "#7cb856");
hill("M0 215 C253 235 380 342 760 323 S1302 211 1600 240", "#67a549");
hill("M0 290 C288 203 528 382 920 317 S1390 325 1600 218", "#398750");
hill("M0 295 C277 228 561 412 929 331 S1321 345 1600 239", "#4b9d52");
hill("M0 390 C387 329 696 377 1110 310 Q1350 261 1600 307", "#9bce51");
hill("M0 300 C299 219 778 541 1600 265", "#266548");
hill("M0 306 C350 234 723 564 1600 301", "#184f3b");
for (let i = 0; i < 18000; i++) {
  const x = 1600 * rand(),
    y = 245 + 155 * rand();
  if (y < 302 + 48 * sin(x / 340 - 1)) continue;
  meadow += path(
    `M${x} ${y}l${3 + rand() * 12} ${-rand() * 6}l-4 4Z`,
    rand() > 0.55 ? "#eefb7b24" : "#132f3018",
  );
}
for (const [x, y, s] of [
  [30, 354, 1.22],
  [53, 335, 0.9],
  [188, 328, 0.6],
  [201, 331, 0.97],
  [228, 336, 0.71],
  [359, 351, 0.46],
  [1456, 305, 0.93],
  [1482, 296, 1.4],
  [1506, 289, 1],
  [1580, 263, 1.52],
])
  meadow += tree(x, y, s, "#123f33");
for (let i = 0; i < 530; i++) {
  const x = rand() * 1600,
    y = 307 + rand() * 105;
  if (y < 308 + 69 * sin(x / 436 - 0.2)) continue;
  meadow +=
    path(`M${x} ${y}l6 -16l-3 15Z`, "#84ac45") +
    sun(x + 6, y - 16, rand() * 2.2, rand() > 0.54 ? "#fffbe6" : "#ffd550");
}
await render("hills", 1600, 400, meadow, 30);
for (const [name, sky, light, mist, far, mid, near] of [
  ["dusk", "#c7bcfa", "#ffda98", "#ffded5", "#b59ade", "#816ec3", "#483877"],
  ["coast", "#a2d4f5", "#fff7c0", "#ffdad2", "#82bccc", "#448ea4", "#174465"],
  ["meadow", "#c5e9dd", "#fff9b7", "#fff6ca", "#a8cc7f", "#659856", "#285942"],
]) {
  let body = `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${mist}"/></linearGradient></defs><rect width="800" height="200" fill="url(#sky)"/>`;
  body += sun(550, 94, 58, light);
  body += range(
    800,
    200,
    (x) => 98 + 24 * sin(x / 60 - 0.9) + 15 * sin(x / 130) + 4 * sin(x / 12),
    far,
    3,
  );
  body += range(
    800,
    200,
    (x) => 124 + 31 * sin(x / 96 - 2.7) + 7 * sin(x / 23),
    mid,
    2,
  );
  body += range(
    800,
    200,
    (x) => 165 + 35 * sin(x / 96 - 2.4) + 7 * sin(x / 47),
    near,
    2,
    true,
  );
  for (let i = 0; i < 54; i++) {
    const x = rand() * 800;
    body += pine(x, 224, (0.2 + Math.abs(x - 400) / 320) * rand() + 0.31, near);
  }
  body += birds(339, 48, 0.85, "#302b4d");
  await render(name, 800, 200, body, 25);
}
