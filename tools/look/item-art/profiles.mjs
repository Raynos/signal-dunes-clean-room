// Original inventory illustrations, drawn at one common scale before baking.
// Broad cores, visible bevels and thicker painted seams carry the forms at icon size.

const PALETTE = {
  steel: ['#dae7e2', '#7c9b9b', '#32414a'],
  iron: ['#989b96', '#52616a', '#232c37'],
  silver: ['#fff6d8', '#b3c7ca', '#49636d'],
  brass: ['#ffe6a2', '#aa703d', '#583829'],
  copper: ['#efc1a4', '#9a583d', '#492e2c'],
  bone: ['#fff1c0', '#c7a366', '#74563c'],
  ivory: ['#f7e4bc', '#ad9679', '#615649'],
  wood: ['#db9b6a', '#8b4c33', '#442829'],
  leather: ['#d39361', '#845135', '#413234'],
  blue: ['#8da6bf', '#486e9a', '#24384e'],
  ink: ['#697d95', '#354a66', '#1a263a'],
  indigo: ['#a3b5cf', '#6c71a5', '#343553'],
  silk: ['#f1c896', '#bc8057', '#6e4d46'],
  red: ['#efb698', '#a9574a', '#613638'],
  rose: ['#ffca9a', '#bd6b75', '#663c57'],
  teal: ['#bfead1', '#6aa69d', '#385b69'],
  pale: ['#fcf5dc', '#b1c7bb', '#6c908e'],
  glass: ['#e8fcdf', '#91c6c8', '#5a658e'],
  violet: ['#f1d9ec', '#a797bf', '#514d78'],
  sand: ['#f5d2a1', '#ae895e', '#735543'],
  green: ['#e6dc9b', '#a2a16c', '#555f50'],
  night: ['#9ba9af', '#586d79', '#293b48'],
  ash: ['#c6b4a7', '#827573', '#544344'],
};

const ink = '#283039';
const path = (d, material, stroke = ink, weight = 1.35) =>
  '<path d="' + d + '" fill="' + (material ? 'url(#' + material + ')' : 'none') + '" stroke="' + stroke + '" stroke-width="' + weight + '" stroke-linecap="round" stroke-linejoin="round"/>';
const seam = (d, color = '#f9e6bd', weight = 1.25, opacity = .7) =>
  '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + weight + '" stroke-opacity="' + opacity + '" stroke-linecap="round" stroke-linejoin="round"/>';
const oval = (x, y, rx, ry, material, stroke = ink) =>
  '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="url(#' + material + ')" stroke="' + stroke + '" stroke-width="1.25"/>';
const rotate = (degrees, shapes) => '<g transform="rotate(' + degrees + ' 50 50)">' + shapes + '</g>';
const place = (x, y, scale, shapes) => '<g transform="translate(' + x + ' ' + y + ') scale(' + scale + ')">' + shapes + '</g>';
const fasteners = (points, hue = 'brass') => points.map(([x, y, r = 2]) => oval(x, y, r, r, hue)).join('');
const stitches = (x, y, count, dx, dy, hx = 4, hy = 2) => Array.from({ length: count }, (_, i) => {
  const a = x + i * dx, b = y + i * dy;
  return seam('M' + a + ' ' + b + 'l' + hx + ' ' + hy, '#f6d297', 1.15, .76);
}).join('');

const BLADES = {
  scimitar_worn: [63, 59, 60, 14, 13, 'steel', 'wood'],
  scimitar_caravan: [58, 67, 66, 11, 11, 'steel', 'leather'],
  scimitar_saltsteel: [69, 62, 62, 9, 16, 'silver', 'blue'],
  scimitar_tulwar: [64, 65, 61, 9, 12, 'steel', 'red'],
  scimitar_duskfang: [76, 73, 78, 14, 14, 'night', 'indigo'],
  scimitar_shamshir: [77, 76, 76, 12, 9, 'silver', 'red'],
  scimitar_longsignal: [76, 66, 65, 7, 17, 'pale', 'teal'],
};

function blade(id) {
  const [outer, inner, tip, height, width, metal, wrap] = BLADES[id];
  const edge = 'M' + (48 - width / 2) + ' 61Q' + (inner - 18) + ' 37 ' + tip + ' ' + height +
    'Q' + outer + ' ' + (height + 25) + ' ' + (48 + width / 2) + ' 62Z';
  const fuller = 'M48 56Q' + (inner - 6) + ' 39 ' + (tip - 2) + ' ' + (height + 7);
  const guard = id === 'scimitar_tulwar' || id === 'scimitar_shamshir'
    ? 'M34 62Q35 57 40 59L47 62 58 59 64 62 59 66 34 65Z'
    : 'M34 60L61 59 65 63 59 66 35 64Z';
  return rotate(26,
    path('M43 61L54 62 52 82 48 87 41 83Z', wrap) + stitches(43, 67, 5, -.45, 2.9, 9, 1.5) +
    oval(46, 86, 6, 3, 'brass') + path(edge, metal) +
    path('M48 60Q' + (outer - 5) + ' 29 ' + tip + ' ' + height + 'Q' + outer + ' ' + (height + 25) + ' ' + (48 + width / 2) + ' 62Z',
      id === 'scimitar_duskfang' ? 'violet' : 'silver', 'none') +
    seam(fuller, id === 'scimitar_longsignal' ? '#a4eee3' : '#4c686d', 1.45, .84) +
    path(guard, 'brass') + seam('M37 61L59 61', '#fff2c1') +
    (id === 'scimitar_longsignal' ? fasteners([[48, 62, 2.8]], 'teal') + seam('M44 79l8-2M45 75l8-2', '#b4ebe1', 1.3) : ''));
}

const SPEAR_HEADS = {
  spear_reed: ['M51 8Q65 18 57 29L51 35 45 30Q44 19 51 8Z', 'steel', 'wood'],
  spear_bonetip: ['M52 8Q54 17 62 22L55 34 48 37 41 30 47 20Z', 'bone', 'wood'],
  spear_ribbone: ['M52 7Q67 13 63 21L59 29 68 27 62 36 53 37 44 32 46 20Z', 'ivory', 'red'],
  spear_saltcutter: ['M53 9L65 17 54 34 47 38 43 31 47 20Z', 'iron', 'leather'],
  spear_stormglass: ['M55 6L68 16 56 34 46 38 44 22Z', 'glass', 'indigo'],
  spear_partisan: ['M53 6L65 23 61 31 70 28 65 37 53 40 41 37 36 28 45 31 42 23Z', 'silver', 'red'],
};

function spear(id) {
  const [head, tip, wrap] = SPEAR_HEADS[id];
  return rotate(34,
    path('M48 29L55 30 50 89 47 93 44 89Z', 'wood') +
    seam('M50 36Q48 65 46 88', '#f3bf88', 2.3) +
    path('M44 32L57 32 57 41 45 42Z', wrap) + stitches(45, 34, 4, -.2, 2, 11, 1) +
    path(head, tip) + seam('M54 11L51 33', '#fff9d9', 1.7, .9) +
    path('M47 69L53 68 52 75 46 76Z', 'brass'));
}

const DAGGER_FORMS = {
  daggers_sister: ['M50 60C45 46 48 28 55 12Q62 36 55 60Z', 'steel', 'blue'],
  daggers_jackal: ['M49 60L43 45 49 47 44 36 51 39 48 22 56 11Q64 36 55 60Z', 'bone', 'red'],
  daggers_fulgur: ['M50 60L42 37 48 30 50 20 57 8 62 24 58 40 56 60Z', 'glass', 'teal'],
  daggers_kris: ['M49 60C37 55 56 48 45 42S46 21 58 11C64 20 52 23 58 32S53 48 58 60Z', 'silver', 'indigo'],
};
function daggers(id) {
  const [d, edge, grip] = DAGGER_FORMS[id];
  const knife = path('M47 61L56 60 55 82 51 87 46 82Z', grip) + stitches(47, 65, 6, 0, 2.7, 8, 1.1) +
    path(d, edge) + seam('M52 56Q54 31 57 18', '#fff4cd', 1.5) +
    path('M42 59Q49 55 60 59L60 64 42 64Z', 'brass');
  return place(6, 8, .82, rotate(-23, knife)) + place(12, 6, .91, rotate(35, knife));
}

const MAUL_HEADS = {
  maul_mallet: ['M23 18L69 14 78 23 72 39 24 43 18 33Z', 'wood', 'iron'],
  maul_mason: ['M17 20L63 13 80 22 74 41 22 46 14 36Z', 'iron', 'steel'],
  maul_glass: ['M17 22L63 15 82 25 78 42 27 47 14 35Z', 'steel', 'glass'],
  maul_dunebreaker: ['M11 29Q44 29 77 9Q79 28 66 37L48 46 20 46Z', 'bone', 'copper'],
  maul_torbreaker: ['M12 26L35 10 68 12 84 24 80 43 54 52 22 49Z', 'iron', 'pale'],
};
function maul(id) {
  const [d, horn, edge] = MAUL_HEADS[id];
  return rotate(28,
    path('M43 35L55 32 57 82 53 90 45 86Z', 'wood') +
    path('M44 61L56 59 57 81 53 88 45 85Z', 'leather') + stitches(44, 64, 7, .28, 2.8, 10, 1.9) +
    path(d, horn) + path('M28 30L64 25 78 33 70 42 31 47 21 39Z', edge, 'none') +
    seam('M24 22Q41 18 62 17M29 34L61 30', '#fae7ba', 2) +
    (id === 'maul_glass' || id === 'maul_torbreaker'
      ? fasteners([[24, 26, 3], [37, 27, 2.5], [54, 24, 3], [67, 28, 2.6]], edge)
      : fasteners([[28, 28], [61, 26]], 'brass')));
}

const WHIP_FORMS = {
  whip_drover: ['M40 71C25 48 35 27 58 26 86 26 85 57 66 59 50 61 44 42 58 39 68 36 72 45 65 49', 'leather', 5],
  whip_ninebraid: ['M40 71C18 51 34 19 60 21 89 23 89 57 68 61 50 66 38 49 48 39 63 27 78 40 69 48 64 52 58 50 57 45', 'brass', 5],
  whip_singergut: ['M40 71C16 54 24 29 49 20 77 12 93 40 82 57 65 79 38 59 46 44 52 32 66 33 69 43 68 50 60 51 56 47', 'teal', 5.5],
  whip_thundercrack: ['M40 71C24 64 17 47 29 29 46 5 83 16 87 37 93 64 64 76 48 61 32 47 48 31 62 34 79 37 72 51 61 53 54 54 49 49 53 45', 'violet', 5.8],
};
function whip(id) {
  const [line, material, width] = WHIP_FORMS[id];
  return seam(line, '#211d2a', width + 2.5, 1) +
    '<path d="' + line + '" fill="none" stroke="url(#' + material + ')" stroke-width="' + width + '" stroke-linecap="round"/>' +
    '<path d="' + line + '" fill="none" stroke="#ffe4b5" stroke-opacity=".58" stroke-width="1.2" stroke-linecap="round" stroke-dasharray="1 3"/>' +
    path('M34 71L42 67 50 83 47 89 40 87Z', 'wood') +
    path('M33 69L42 65 45 70 36 75Z', 'brass') + stitches(37, 75, 4, 1.4, 3, 8, -4);
}

const BOW_FORMS = {
  bow_horn: [27, 20, 36, 41, 'bone', 'red'],
  bow_kitewing: [19, 21, 35, 44, 'steel', 'leather'],
  bow_banner: [25, 16, 35, 42, 'wood', 'blue'],
  bow_choirstring: [18, 16, 38, 51, 'teal', 'red'],
};
function bow(id) {
  const [tip, depth, inner, middle, wood, wrap] = BOW_FORMS[id];
  const limb = 'M' + tip + ' ' + depth + 'Q48 13 56 32Q62 44 ' + middle + ' 52Q62 73 53 82Q44 91 ' + tip + ' 87L' + (tip + 3) + ' 81Q43 82 47 73Q53 65 ' + inner + ' 52Q50 37 45 30Q40 21 ' + (tip + 3) + ' ' + (depth + 6) + 'Z';
  return rotate(26, seam('M' + (tip + 1) + ' ' + (depth + 2) + 'L17 52 ' + (tip + 1) + ' 85', '#fff7d9', 1.5, 1) +
    path(limb, wood) + seam('M' + (tip + 4) + ' ' + (depth + 3) + 'Q53 24 54 38M55 68Q49 82 ' + (tip + 4) + ' 85', '#f7da9b', 1.6) +
    path('M' + (inner + 2) + ' 46L' + (middle + 3) + ' 46 51 55 45 60 40 55Z', wrap) +
    stitches(inner + 2, 48, 4, 1.85, 1.7, middle - inner, .5) +
    seam('M17 52L79 48', '#ac8156', 2.2, 1) + path('M75 44L88 47 76 52 78 48Z', 'steel') +
    path('M15 49L23 46 31 50 24 54 16 55Z', id === 'bow_choirstring' ? 'teal' : 'red'));
}

const GUN_FORMS = {
  rifle_jezail: [19, 31, 38, 'steel', 'wood', false],
  rifle_glasseye: [14, 31, 38, 'silver', 'indigo', true],
  rifle_torkiller: [10, 36, 43, 'iron', 'teal', true],
  repeater_scorpion: [25, 34, 43, 'iron', 'wood', false],
  repeater_stinger: [24, 36, 44, 'steel', 'red', false],
  repeater_hornet: [19, 39, 47, 'brass', 'ink', false],
};
function longGun(id) {
  const [muzzle, body, broad, metal, grip, sight] = GUN_FORMS[id];
  const stock = 'M39 ' + (body + 18) + 'L51 ' + (body + 14) + 'Q56 64 52 74L54 84 44 90 30 83 37 67Z';
  const barrel = 'M43 ' + muzzle + 'L50 ' + (muzzle - 2) + ' 49 ' + (body + 22) + ' 42 ' + (body + 26) + 'Z';
  return rotate(33, path(stock, grip) + seam('M34 81Q47 76 45 65', '#dcb28a', 2) + path(barrel, metal) +
    seam('M45 ' + (muzzle + 2) + 'L44 ' + (body + 20), '#f7dfae', 1.5, 1) +
    path('M40 ' + body + 'L55 ' + (body - 1) + ' 57 ' + (body + 18) + ' 49 ' + (body + 23) + ' 39 ' + (body + 17) + 'Z', 'brass') +
    (id.startsWith('repeater') ? oval(54, broad + 13, id === 'repeater_hornet' ? 12 : 9, 10, 'copper') +
      fasteners([[50, broad + 8], [57, broad + 7], [61, broad + 13], [56, broad + 18], [50, broad + 18]], 'steel')
      : path('M55 48L60 51 57 59 51 59 52 52Z', 'iron')) +
    (sight ? path('M57 23L62 25 61 43 54 43Z', 'brass') + oval(60, 24, 4, 2.6, 'glass') : '') +
    path('M41 ' + (muzzle + 2) + 'L52 ' + muzzle + ' 52 ' + (muzzle + 5) + ' 41 ' + (muzzle + 7) + 'Z', 'iron'));
}

const WEAPON_DRAW = { scimitar: blade, spear, daggers, maul, whip, bow, rifle: longGun, repeater: longGun };

const GARBS = [
  [75, 81, 20, 'pale', 'blue', 'silk'],
  [77, 86, 18, 'sand', 'ink', 'leather'],
  [76, 76, 15, 'bone', 'red', 'leather'],
  [80, 85, 13, 'steel', 'blue', 'brass'],
  [78, 90, 14, 'teal', 'indigo', 'brass'],
];
function garment(tier) {
  const [sleeve, hem, neck, shell, cloth, piping] = GARBS[tier - 1];
  const silhouette = 'M32 20Q38 ' + neck + ' 44 19L50 25 57 18Q64 ' + neck + ' 69 21L' + sleeve + ' 48 68 56 65 49 72 ' + hem +
    'Q53 ' + (hem - 6) + ' 42 ' + (hem + 2) + 'L29 ' + (hem - 1) + ' 35 48 29 54 22 44Z';
  const armor = tier < 3 ? path('M36 24L49 27 63 22 58 56 40 57Z', shell) :
    path('M32 29L43 23 50 30 58 24 68 26 65 49 56 60 45 58 35 49Z', shell) +
      Array.from({ length: tier === 5 ? 3 : 4 }, (_, i) => seam('M' + (38 + i % 2 * 3) + ' ' + (35 + i * 5) + 'q13 7 24 -1', '#fff4c9', 1.7, .73)).join('');
  return path(silhouette, cloth) + path('M30 27L37 29 33 46 27 49 25 42Z', shell) +
    path('M64 29L72 27 77 46 70 49 66 43Z', shell) + armor +
    path('M35 52L66 51 66 59 34 60Z', piping) + oval(51, 55, 5, 4, 'brass') +
    path('M31 ' + (hem - 5) + 'Q50 ' + (hem + 1) + ' 71 ' + (hem - 6) + 'L72 ' + hem +
      'Q48 ' + (hem + 4) + ' 29 ' + (hem - 1) + 'Z', piping) +
    seam('M40 62L36 ' + (hem - 8) + 'M56 62L61 ' + (hem - 9) + 'M47 65L45 ' + (hem - 9), '#c9d5da', 1.3, .72) +
    path('M35 22Q50 24 62 16L65 22 61 30 64 48 54 46 52 30 35 28Z', tier === 5 ? 'pale' : 'blue') +
    seam('M37 24Q49 27 61 20M55 32L59 46', '#efd18d', 1.25, .86);
}


function gem(pigment, shape = 0) {
  const silhouettes = [
    ['M48 14L71 32 75 58 52 84 26 68 23 42Z', 'M48 14L50 48 26 68M71 32L50 48 75 58M50 48L52 84'],
    ['M55 13L73 41 57 86 24 72 35 39Z', 'M55 13L56 50 35 39M73 41L56 50 57 86M56 50L24 72'],
    ['M37 13L69 22 81 49 60 74 31 78 19 53Z', 'M37 13L47 43 19 53M69 22L47 43 81 49M47 43L60 74M47 43L31 78'],
    ['M47 11L64 16 82 47 71 74 40 84 18 62 25 32Z', 'M47 11L42 45 25 32M64 16L57 48 82 47M42 45L57 48 71 74M18 62L42 45 40 84'],
  ];
  const [outer, seams] = silhouettes[shape];
  return path(outer, pigment) + seam(seams, '#fbefd0', 2, .63) +
    seam('M31 44l5-8 5-3M31 50l-3 5M58 64l6-4', '#fff9db', 1.3, .66);
}

function horn(pigment, curl = 0, binding = '') {
  const contour = [
    'M25 65Q40 62 44 41 48 24 76 14 69 26 66 40 64 63 46 77 35 83 25 65Z',
    'M25 55Q43 66 56 53 70 41 61 17 78 29 78 48 75 72 50 80 29 82 25 55Z',
    'M23 50Q35 57 42 48 48 38 39 17 56 20 64 35 68 43 67 52 77 48 81 42 83 64 67 75 45 78 31 76 23 50Z',
    'M24 65Q37 56 53 52 71 47 79 26 80 56 58 72 37 86 24 65Z',
  ];
  return path(contour[curl], pigment) + seam('M30 61q11 9 21 0m-15-6q9 6 18-3m-13-2q7 3 13-3', '#63523e', 1.5, .62) +
    (binding ? path('M24 65L31 59 45 72 38 80 29 74Z', binding) + stitches(25, 68, 4, 3, 2.5, 6, -5) : '');
}

function plate(pigment, cut = 0) {
  const outline = [
    'M21 31L40 18 58 16 76 24 83 47 72 68 54 78 28 73 17 53Z',
    'M24 24L46 15 68 22 81 39 79 58 60 76 36 83 22 69 16 43Z',
    'M20 45Q32 22 63 19L76 25 83 40 78 61 63 76 38 79 21 65Z',
  ];
  return path(outline[cut], pigment) + path('M24 59Q58 53 78 38Q75 63 56 71L34 74Z', 'night', 'none') +
    seam('M21 52Q43 37 73 27M24 61Q49 50 78 40M30 70Q58 59 76 49', '#fff0cb', 1.45, .65) +
    seam('M39 24l9-2m-21 22l4-4m26 6l11-4', '#f4d8a6', 1.3);
}

function feather(pigment, spiral = false) {
  const blade = spiral ? 'M28 75Q26 48 47 29 59 16 85 12 68 40 65 50 51 65 33 73Z' : 'M26 75Q21 46 54 22 66 13 84 15 71 47 50 64 36 75 26 75Z';
  const barbs = 'M36 65L28 55M43 58L36 45M49 52L42 37M54 46L47 32M60 38L58 26M41 61L55 61M48 55L63 53M57 43L74 39M65 34L78 29';
  return path(blade, pigment) + seam(barbs, '#f4dab0', 1.35, .74) +
    seam('M20 89Q45 59 74 22', '#473747', 2.65, 1) +
    seam('M28 80Q46 58 74 22', '#f4d6b0', 1.25, .93);
}

function folded(pigment, style = 0) {
  const form = [
    'M22 36L41 20 61 24 76 21 84 35 71 52 76 70 56 78 38 68 19 75 22 55 15 48Z',
    'M19 32L37 20 69 27 82 37 76 57 72 81 56 75 46 79 37 66 19 56Z',
    'M14 39L30 28 51 21 73 22 84 46 75 67 50 76 19 64 23 52Z',
  ];
  return path(form[style], pigment) + path('M18 46L41 34 63 32 78 33 69 51 68 66 54 73 34 60Z', pigment, 'none') +
    seam('M20 42Q42 35 51 27m-18 29Q52 47 75 43m-33 20Q56 57 72 57m-48-3q5 1 9 8', '#f3d4ab', 1.8, .78) +
    seam('M25 47Q38 42 50 37M42 60L67 48', '#51353d', 2.3, .68);
}
function fin(pigment, jagged = false) {
  return path(jagged ? 'M23 76Q45 47 54 18L61 27 69 22 72 39 78 43 75 55 86 67 70 76 45 70Z'
    : 'M22 77Q42 46 57 19 73 22 72 44Q73 58 87 68 72 77 54 71Z', pigment) +
    seam('M30 72L60 29M42 68L64 41M51 69L68 53M64 70L73 63', '#f9e0b0', 1.55, .78);
}
function coin(pigment, mark = 'hole') {
  return rotate(-15, oval(53, 54, 24, 22, 'iron') + oval(48, 49, 24, 23, pigment) +
    oval(48, 49, 18, 17, pigment, '#735843') + seam('M27 41Q41 24 57 29', '#ffedc7', 2) +
    (mark === 'hole' ? path('M42 45L49 38 56 45 49 55Z', 'night') :
      path('M39 41L57 38 61 55 51 56 47 48 40 54Z', 'night')) +
    seam('M39 62l5 1m10-2l5-3', '#fff2c9', 1.4));
}
function lens(pigment, long = false) {
  if (!long) return rotate(-16, oval(54, 53, 27, 23, 'copper') + oval(48, 47, 27, 24, 'brass') +
    oval(48, 47, 20, 17, pigment, '#1e3442') + seam('M33 44q8-9 24-9M41 55l14-9', '#ecffed', 1.5, .88));
  return rotate(34, path('M39 25L59 25 57 67 42 67Z', 'wood') +
    path('M36 22L62 21 62 30 35 31Z', 'brass') + oval(49, 22, 12, 4, pigment) +
    path('M39 47L59 45 59 51 39 53Z', 'brass') +
    path('M40 62L61 61 61 74 42 75Z', 'copper') + oval(51, 74, 10, 3.5, 'night'));
}
function bell(pigment, inscription = false) {
  return oval(48, 18, 8, 7.5, 'brass') +
    path('M40 23Q58 18 62 35L65 51Q69 60 76 64L73 74 25 72 22 65Q35 57 36 42Z', pigment) +
    oval(50, 72, 24, 8, 'iron') + oval(50, 70, 23, 5, 'brass') + oval(51, 79, 5.5, 5, 'copper') +
    seam('M39 36Q40 26 52 28M29 64Q47 69 66 62', '#fff2bc', 2.15, .87) +
    (inscription ? seam('M45 45l5-5 6 6-5 7zm-5 8h6m11 0h6', '#eadcb7', 1.45) : '');
}
function cord(shape, pigment, metal = 'brass') {
  return seam('M36 49Q16 25 31 18Q51 12 68 23 76 32 64 48', '#4f3b36', 3.2, 1) +
    seam('M37 47Q22 28 34 21Q49 17 66 25 72 30 62 47', '#ebbd8b', 1.1, .88) +
    oval(49, 44, 6, 6, metal) +
    (shape === 'gem' ? place(15, 32, .72, gem(pigment, 1))
      : shape === 'tooth' ? place(14, 30, .69, horn(pigment))
      : shape === 'scale' ? place(14, 33, .72, plate(pigment, 2))
      : shape === 'feather' ? place(16, 34, .7, feather(pigment))
      : shape === 'coin' ? place(16, 30, .69, coin(pigment))
      : path('M41 47Q48 40 57 46L63 58 54 72 42 73 34 66 33 57Z', pigment) +
        (shape === 'eye' ? oval(49, 59, 9, 6, 'glass') + oval(50, 59, 3, 4, 'night') : seam('M38 56q7-8 18-7m-16 15l7 3')));
}

function knot(pigment) {
  const loop = 'M50 37Q28 14 22 32Q17 46 36 48Q64 51 77 62Q87 72 76 81Q64 92 58 74Q51 53 43 40Q36 39 28 50 28 62 42 60Q74 54 73 32Q72 19 60 23 50 28 51 42';
  return seam(loop, '#46372f', 8, 1) + seam(loop, pigment === 'teal' ? '#8ecbbd' : '#bb9366', 5, 1) +
    seam(loop, '#f6dfb3', 1.2, .9) + oval(51, 49, 8, 6, 'copper');
}
function jar(pigment, shape = 0) {
  const walls = ['M38 28L61 28 63 40Q76 49 73 68 68 83 50 83 29 82 26 69 22 52 36 39Z',
    'M44 25L58 25 58 37 66 53 67 70Q62 85 50 85 33 85 31 71 30 61 38 49L44 36Z',
    'M31 32L66 32 70 48 65 72 59 82 40 82 31 72 27 54Z'];
  return rotate(shape === 1 ? 16 : -12,
    path(walls[shape], pigment) + seam('M35 47Q31 58 35 74M39 47l8-1m8 26l9-5', '#fff0c9', 2.3, .72) +
    path('M33 27L65 26 67 35 33 36Z', 'brass') + oval(49, 26, 16, 4, shape === 0 ? 'leather' : 'wood') +
    path('M37 48L63 47 63 66 37 67Z', 'sand', '#8b6250') + seam('M41 55l14-1m-14 6l10-1', '#845740', 1.5, .86));
}
function bread(cake = false) {
  return rotate(-14, cake
    ? path('M21 38L58 25 79 37 85 58 67 75 34 75 17 60Z', 'sand') +
      path('M17 54L35 64 67 61 84 49 85 60 67 76 34 75 17 62Z', 'wood') +
      seam('M27 43l28-11 20 9M38 61l30-3', '#fbefbe', 1.8)
    : path('M18 59Q17 36 36 23Q58 13 75 29Q83 39 85 57L77 72 27 74Z', 'sand') +
      path('M18 56Q43 67 84 56L77 73 26 75Z', 'wood') +
      seam('M33 43q1-11 9-14m6 13q2-11 8-15m8 17q1-8 5-12', '#694336', 2.5) +
      seam('M30 55l5-1m19-4l4-2m11 2l5-1', '#fff1b6', 1.55));
}
function longCut(pigment, shape = 0) {
  if (shape === 0) return rotate(-14, path('M24 28L64 18 78 31 73 47 61 58 62 75 42 84 21 71 23 58 17 45Z', pigment) +
    seam('M25 32L62 24m-29 14l31-6M23 52l45-12m-38 20l25-7m-25 16l25-4', '#f4ab80', 1.8, .68));
  return rotate(30, path('M46 12L54 12 55 62 50 76 43 64Z', pigment) +
    path('M42 58L54 58 57 81 48 88 40 80Z', 'wood') + stitches(41, 64, 5, .1, 3.1, 12, -1) +
    path('M35 57L61 55 62 61 36 63Z', 'brass') + seam('M49 17l-1 37', '#fff0be', 1.7));
}
function paper(sealed = false) {
  return rotate(-18, path('M23 24L70 21 82 68 70 77 29 82 18 69Z', 'ivory') +
    path('M21 27L49 52 72 24 76 32 49 58 20 35Z', 'sand') +
    seam('M29 54l19 15 21-6m-33 9l30-9', '#8b6748', 1.4, .65) +
    (sealed ? oval(50, 55, 9, 8, 'red') + seam('M46 55l5-5 4 4-5 5z', '#ffe2a3', 1.2)
      : seam('M31 34l12 6m-8 13l24-10m-23 16l27-13', '#96714b', 1.3)));
}
function vessel(pigment, cap = 'brass', shape = 0) {
  const shapePath = shape === 0 ? 'M31 41Q48 28 67 40L71 65Q65 80 48 82 29 80 29 66Z' :
    'M32 31Q49 25 65 31L72 70Q63 80 48 80 34 80 26 70Z';
  return rotate(-14, path(shapePath, pigment) + oval(48, shape === 0 ? 40 : 31, 18, 5, 'wood') +
    path('M35 43L61 43 62 49 36 49ZM32 65L66 64 64 71 34 73Z', cap) +
    seam('M39 49Q35 58 39 68m8-17v17m11-17q4 7 2 16', '#ecca91', 1.5, .62));
}

function hook(pigment, extra = false) {
  return rotate(19, path('M42 69L55 70 56 83 51 88 43 84Z', 'leather') +
    seam('M49 72L51 38Q54 17 68 22Q80 30 72 44Q69 49 63 51', '#211e28', 10, 1) +
    seam('M48 69L50 38Q53 17 67 22Q79 29 71 43Q68 49 62 50', pigment === 'bone' ? '#e0c79d' : '#9fbfc1', 6.5, 1) +
    path('M62 53L59 43 68 45Z', pigment) + path('M41 67L56 67 57 74 42 76Z', 'brass') +
    (extra ? seam('M48 79q-24-11-29 4q-2 8 10 7', '#d7a977', 4.2, 1) : ''));
}
function voiceKey(material, shape) {
  const teeth = ['M46 48L54 48 55 63 67 66 65 73 54 72 54 81 46 80Z',
    'M45 45L54 46 55 61 63 58 68 64 62 71 53 69 54 81 45 81Z',
    'M44 45L53 45 55 57 62 57 64 63 59 70 55 68 54 81 46 81Z',
    'M44 46L56 46 56 62 68 61 70 69 62 74 54 70 55 82 45 83Z'];
  return rotate(25, path(teeth[shape], 'brass') + oval(50, 34, 16 + shape, 16, 'copper') +
    oval(50, 33, 12, 12, material) + oval(50, 33, 5.1 + shape * .4, 5.5, 'night') +
    seam('M37 31q3-9 15-11m-4 31v24', '#ffefba', 1.8, .86) +
    fasteners([[40, 40, 1.4],[59, 40, 1.4],[50, 20, 1.4]]));
}

function vialTool(material, style = 0) {
  const tool = style === 0 ? 'M25 40L36 28 69 27 80 39 74 53 31 55Z' :
    'M29 38L63 32 77 45 68 61 37 58 23 48Z';
  return rotate(26, path(tool, material) + path('M32 36L71 34 74 41 32 44Z', 'brass') +
    oval(60, 44, 7 + style, 5, 'night') + seam('M27 48l28 4m9-6l10-1', '#fff1c8') +
    fasteners([[35, 48, 2],[71, 42, 1.5]], material));
}

function caller() {
  return rotate(18, path('M48 46L56 45 54 84 50 90 47 85Z', 'wood') +
    path('M27 24L67 18 76 31 70 51 32 56 23 45Z', 'leather') +
    oval(49, 23, 24, 8, 'bone') + oval(50, 49, 22, 6, 'brass') +
    seam('M30 29l10 20 8-22 7 19 8-22 6 18', '#e3bf8b', 2.4, .82) +
    seam('M35 23q14-5 28-2', '#ffedbf', 1.6));
}
function skinFlask() {
  return rotate(-15, path('M42 28L56 26 60 39Q76 49 71 66 67 81 50 84 29 82 28 67 25 52 39 40Z', 'leather') +
    path('M39 23L57 23 60 30 39 31Z', 'wood') +
    seam('M37 42Q55 37 65 53Q71 73 56 79', '#e5bb87', 1.9) +
    path('M44 56L59 54 61 68 45 72Z', 'silk') + seam('M46 60l13-2m-12 7l12-2', '#935b40', 1.4));
}
function baton() {
  return rotate(30, path('M48 18L54 17 56 81 51 86 46 81Z', 'wood') +
    path('M45 18Q49 12 55 17L55 39 45 39Z', 'copper') +
    oval(50, 17, 6, 5, 'bone') + stitches(46, 59, 6, 0, 3, 8, -1) +
    path('M43 39L58 38 58 44 43 45Z', 'brass') + seam('M49 45l2 13', '#f5d8aa', 1.4));
}
function pennant() {
  return rotate(17, path('M34 18L39 18 42 81 37 83Z', 'wood') +
    path('M39 22Q60 13 75 25L66 37 75 48Q63 43 55 52L40 49Z', 'red') +
    path('M49 30L61 27 64 35 57 42 50 36Z', 'night') +
    seam('M42 24q13-5 26 0m-25 20q14 1 21-6', '#edc498', 1.6));
}
function rivet(material, ring = false) {
  return rotate(31,
    path('M38 31L62 31 60 67 51 82 43 76Z', 'iron') +
    path('M26 29L39 20 60 20 75 31 70 42 32 45Z', material) +
    oval(50, 29, 21, 8, material) + seam('M33 27q16-7 33 0m-19 21l1 20', '#fff0c6', 1.6) +
    (ring ? oval(50, 31, 10, 5, 'copper') : ''));
}
function provisions(id) {
  switch (id) {
    case 'date_bread': return bread();
    case 'salt_cake': return bread(true);
    case 'kite_jerky': return longCut('red');
    case 'bitter_coffee': return jar('ink', 2);
    case 'grit_salve': return jar('green', 0);
    case 'fire_oil': return jar('rose', 1);
    case 'camel_writ': return paper();
    case 'camel_feed': return vessel('green', 'leather', 1);
    case 'camel_whistle': return vialTool('bone');
    case 'camel_saddle': return rotate(-12, path('M23 39L36 22 53 29 72 21 83 42 72 60 48 67 27 59Z', 'leather') +
      path('M25 44Q45 42 52 35Q61 42 78 37L78 47 63 55 39 60 27 53Z', 'brass') +
      path('M36 58L45 59 46 78 39 80 35 73Z', 'iron') + seam('M31 40q11-3 20-8m13 12l11-7', '#f5d2ac', 2));
    default: return '';
  }
}

const OBJECT = {
  charm_caravan_coin: () => cord('coin', 'brass'),
  charm_sandglass: () => cord('gem', 'glass'),
  charm_drovers_knot: () => knot('sand'),
  charm_wellstone: () => cord('stone', 'teal'),
  charm_jackal_tooth: () => cord('tooth', 'bone'),
  charm_dune_king: () => place(10, 18, .82, plate('ivory', 2)) + path('M29 39L34 20 44 33 54 17 58 30 73 23 74 40Z', 'brass'),
  charm_kite_feather: () => cord('feather', 'silk'),
  charm_greyfin: () => cord('tooth', 'pale', 'steel') + fasteners([[43, 64, 2],[54, 62, 1.6]], 'teal'),
  charm_singer_scale: () => cord('scale', 'teal'),
  charm_kite_mother: () => cord('eye', 'rose'),
  charm_fulgurite: () => place(11, 14, .81, gem('violet', 2)) + oval(50, 30, 7, 7, 'brass'),
  charm_echo_bell: () => bell('copper', true),
  charm_listener: () => place(10, 14, .82, gem('ash', 1)) + seam('M29 48l14 5 13-9 13 8m-35 6l10 5 8-5', '#f4ce90', 2),
  charm_heartstone: () => cord('gem', 'rose', 'copper'),
  surveyors_glass: () => lens('glass', true),
  listening_bell: () => bell('ivory', true),
  skitter_plate: () => plate('sand'),
  gilded_plate: () => plate('brass', 1),
  ray_skin: () => folded('sand'),
  sunback_skin: () => folded('silk', 2),
  strider_horn: () => horn('ivory'),
  ironhorn: () => horn('iron', 1),
  jackal_fang: () => horn('bone', 3),
  pale_pelt: () => folded('pale', 1),
  finback_fin: () => fin('night'),
  gilt_fin: () => fin('brass', true),
  kite_feather: () => feather('silk'),
  storm_feather: () => feather('violet', true),
  singer_barb: () => hook('bone'),
  elder_totem: () => place(11, 10, .79, horn('bone', 2, 'red')) + place(49, 24, .48, horn('ivory', 3)),
  glass_shard: () => gem('glass', 1),
  prism_shard: () => gem('pale', 2),
  fulgurite_core: () => gem('indigo', 3),
  stormheart_core: () => gem('teal', 3) + seam('M27 52l17-12 6 15 13-15 11 3', '#f7fad2', 2.3, .95),
  banner_token: () => coin('brass', 'banner'),
  black_powder: () => vessel('night', 'copper'),
  duelist_sash: () => folded('red', 1),
  deadeye_lens: () => lens('pale'),
  gilded_spur: () => rotate(17, oval(61, 32, 11, 11, 'brass') + path('M27 43Q38 57 54 38L63 45Q55 70 37 76L26 65Z', 'copper') + seam('M31 53q10 7 20-5M60 21v22m-11-11h22', '#fff2bb', 1.8)),
  warden_rivet: () => rivet('copper'),
  gilded_rivet: () => rivet('brass', true),
  echo_shard: () => gem('pale', 0),
  discord_shard: () => gem('violet', 3) + seam('M32 54l7 4 11-17 9 11 12-10', '#fff1e0', 2.2, .82),
  tor_stone: () => gem('ash', 2),
  heartstone_shard: () => gem('red', 1) + seam('M40 63l10-28 6 16', '#ffca88', 2.5, .95),
  trophy_old_clatter: () => plate('bone', 2) + path('M37 37L43 15 50 27 59 12 65 29 76 24 73 44Z', 'ivory'),
  trophy_greyfin: () => fin('pale', true) + seam('M35 72l12-6 7 8', '#a56f65', 2),
  trophy_marrowjaw: () => horn('bone', 2, 'wood') + stitches(44, 49, 5, 3.5, -.65, 2, -7),
  trophy_mother_carrion: () => place(8, 12, .72, feather('rose', true)) + place(28, 6, .73, feather('indigo')) + place(20, 26, .73, feather('silk')),
  trophy_old_longhorn: () => horn('bone', 1, 'leather') + seam('M31 61q12 11 21 4m-12-9l7-3', '#efce87', 1.6),
  trophy_prism_tyrant: () => gem('glass', 3) + path('M32 41L40 28 61 36 68 59 52 71 38 62Z', 'violet', 'none') + seam('M45 31l13 31m-18-9l21 1', '#e9f7dd', 2.4),
  trophy_deadeye_vane: () => lens('violet', true) + path('M24 72L39 78 37 85 23 80Z', 'leather'),
  trophy_captain_rusk: () => pennant(),
  trophy_heartstone: () => gem('rose', 3) + gem('brass', 2).replace('<path', '<path opacity=".26"'),
  trophy_cantor: () => baton(),
  trophy_sleeper: () => place(7, 3, .97, gem('night', 2)) + seam('M31 55l21-17 14 7m-24 22l8-12 13 2', '#ffd48f', 2.2, .91),
  voice_key_erg: () => voiceKey('sand', 0),
  voice_key_marrow: () => voiceKey('bone', 1),
  voice_key_glass: () => voiceKey('teal', 2),
  voice_key_high: () => voiceKey('red', 3),
  singer_hook: () => hook('steel', true),
  singer_caller: () => caller(),
  pulpit_key: () => voiceKey('brass', 0) + seam('M50 24l6-6 6 6-6 6z', '#ffefb6', 1.4),
  signal_heart: () => gem('rose', 3) + path('M48 29L61 41 58 58 51 66 38 53 37 42Z', 'pale') + seam('M48 34l5 20m-13-6l14-6', '#fff4bc', 2.15, .88),
  waterskin: () => skinFlask(),
  kite_sinew: () => knot('sand') + seam('M19 73q11 20 52 16', '#dfb981', 2),
  storm_filament: () => knot('teal') + seam('M27 74l14 6 9-6 13 12 19-5', '#a9e4d9', 2.25),
  water_cask: () => vessel('wood'),
  brothers_knife: () => longCut('steel', 1),
  sealed_letter: () => paper(true),
};

export function itemDrawing(item) {
  if (item.weapon) return WEAPON_DRAW[item.weapon.cls]?.(item.id);
  if (item.garb) return garment(item.garb.tier);
  return OBJECT[item.id]?.() ?? provisions(item.id);
}

export function paletteSvg() {
  return Object.entries(PALETTE).map(([id, [bright, mid, dark]]) =>
    '<linearGradient id="' + id + '" x1=".09" y1=".09" x2=".82" y2=".94" gradientUnits="objectBoundingBox">' +
    '<stop stop-color="' + bright + '"/><stop offset=".39" stop-color="' + mid + '"/><stop offset="1" stop-color="' + dark + '"/></linearGradient>'
  ).join('');
}
