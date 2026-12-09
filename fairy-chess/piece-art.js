"use strict";

// Original silhouettes, drawn on the same 56-unit grid for every piece.
// The large shapes carry identity on tiny squares; inlays add redundant cues.
globalThis.FairyPieceArt = (() => {
  const pawn = "M17 43Q22 37 22 29H19V25H23A8 8 0 1 1 33 25H37V29H34Q34 37 39 43Z";
  const rook = "M12 43L17 37L19 24L13 20V9H20V15H24V9H32V15H36V9H43V20L37 24L39 37L44 43Z";
  const bishop = "M14 43Q21 37 21 30Q16 27 17 22Q18 17 28 7Q40 18 40 24Q40 28 35 30Q35 37 42 43Z";
  const knight = "M12 43Q13 33 25 24L15 29L8 23L19 14L22 6L29 10Q45 10 46 43Z";
  const queen = "M13 43L17 35L11 16L21 23L28 11L35 23L45 16L39 35L43 43Z";
  const king = "M13 43L17 35L11 25Q9 20 14 17Q21 14 25 21V12H19V7H25V3H31V7H37V12H31V21Q35 14 42 17Q47 20 45 25L39 35L43 43Z";
  const eye = "M22 17H23";
  const pieces = {
    pawn: [pawn, "M23 29H33"],
    rook: [rook, "M19 24H37M17 37H39"],
    bishop: [bishop, "M29 15L24 22M21 30H35"],
    knight: [knight, eye + "M25 25Q31 24 36 30"],
    queen: [queen + "M15 13A4 4 0 1 0 7 13A4 4 0 1 0 15 13ZM32 8A4 4 0 1 0 24 8A4 4 0 1 0 32 8ZM49 13A4 4 0 1 0 41 13A4 4 0 1 0 49 13Z", "M18 34H38"],
    king: [king, "M28 22V33M17 35H39"],
    camel: ["M9 43Q9 30 17 30Q21 30 23 36Q26 28 34 31L38 17L34 19L28 16L29 11L35 9L39 5L42 10Q48 10 48 17L43 33Q46 37 46 43Z", "M39 13H40M35 31Q40 32 43 35"],
    marshal: ["M10 43Q11 33 23 26L14 29L8 23L17 15L19 9L27 13L31 19V9H36V15H41V9H46V22L42 25L44 43Z", "M21 19H22M31 25H42M30 33H42"],
    archbishop: ["M10 43Q11 33 24 26L14 29L8 23L17 15L20 7L26 12L31 17L37 6Q47 16 47 24Q47 29 42 31L46 43Z", "M21 19H22M38 16L34 22M33 31H42"],
    amazon: ["M10 43Q11 33 24 26L14 29L8 23L17 15L20 7L27 12L31 21L37 8L40 18L49 13L44 33L46 43Z", "M21 19H22M29 32H44"],
    maharaja: ["M11 43L17 35Q10 32 9 25Q9 15 22 13L28 4L34 13Q47 15 47 25Q46 32 39 35L45 43Z", "M14 23Q25 31 41 19M17 33Q32 37 41 28"],
    twin: ["M9 43L14 34L9 25L13 15L21 20L28 4L35 20L43 15L47 25L42 34L47 43Z", "M28 16L33 25L28 34L23 25Z M16 24L19 29M40 24L37 29"],
    wazir: ["M10 43L17 35L12 19L20 12H36L44 19L39 35L46 43Z", "M28 18V33M21 25H35"],
    ferz: ["M13 43L19 36L18 30L9 23L28 6L47 23L38 30L37 36L43 43Z", "M28 15L36 23L28 31L20 23Z"],
    dabbaba: ["M10 43L14 34V12L28 8L42 12V34L46 43Z", "M21 16H35V29H21ZM14 35H42"],
    alfil: ["M10 43L14 36L9 26Q10 15 18 12Q28 4 38 12Q46 15 47 26L42 36L46 43Z", "M14 23Q19 19 24 23M32 23Q37 19 42 23M28 23V30Q28 37 34 35"],
    zebra: ["M12 43Q13 33 25 24L15 29L8 23L19 14L20 5L27 10L33 5L35 11Q48 19 46 43Z", eye + "M34 17L39 22M30 22L43 30M25 29L44 38"],
    commoner: ["M13 43L18 35L12 26Q9 21 13 18Q18 14 24 19L24 16A5 5 0 1 1 32 16L32 19Q38 14 43 18Q47 21 44 26L38 35L43 43Z", "M18 34H38M23 26H33"],
    nightrider: ["M11 43Q13 33 24 27L14 30L8 24L19 15L20 7L28 12L33 8L40 7L35 15Q47 23 46 43Z", "M22 19H23M35 24Q29 35 40 36Q28 40 27 32Q27 27 35 24Z"],
    grasshopper: ["M9 43L14 36L22 33L14 26L8 28L7 23L15 19L30 27L37 19L36 11L39 7L42 15L48 10L50 13L44 21L43 26L31 37L46 43Z", "M39 23H40M23 32L29 34"],
    wizard: ["M12 43L19 35L18 31H8L9 27L18 23L25 10L36 5L34 16L41 24L48 27V31H39L37 35L44 43Z", "M17 24H40M25 21L33 17"],
    champion: ["M11 43L16 36V29L10 24V15L20 11L28 5L36 11L46 15V24L40 29V36L45 43Z", "M17 19H39M21 24L28 31L35 24M28 31V36"],
    buffalo: ["M11 43L16 35L17 27Q7 23 7 13Q12 18 19 18L23 12H33L37 18Q44 18 49 13Q49 23 39 27L40 35L45 43Z", "M20 27H21M35 27H36M23 34Q28 38 33 34"],
    rose: ["M12 43L24 34L24 28Q15 32 12 25Q8 18 16 14Q16 6 25 8Q31 3 37 11Q46 11 45 20Q50 28 40 31Q37 31 32 28V34L44 43Z", "M23 24Q17 20 24 15Q30 10 35 16Q40 24 31 26Q24 27 24 21Q25 16 31 19"]
  };
  const shield = "M13 43L18 37V31L11 24V15L28 6L45 15V24L38 31V37L43 43Z";
  const base = "M16 40H40Q45 40 47 45L49 49Q50 52 46 52H10Q6 52 7 49L9 45Q11 40 16 40Z";
  const images = new Map();

  function source(type, side, mark) {
    const builtin = Object.hasOwn(pieces, type);
    const label = builtin ? "" : String(mark || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2) || "?";
    const white = side === "white";
    const key = JSON.stringify([builtin ? type : label, white]);
    if (images.has(key)) return images.get(key);

    const [body, inlay] = builtin ? pieces[type] : [shield];
    const fill = white ? "#fff5d9" : "#202836";
    const plinth = white ? "#e4c891" : "#343f51";
    const outline = "#161d27";
    const detail = white ? "#72532a" : "#ffd88f";
    const shapes = '<path d="' + body + '" fill="' + fill + '"/><path d="' + base +
      '" fill="' + plinth + '"/>';
    const face = inlay
      ? '<path d="' + inlay + '" fill="none" stroke="' + detail + '" stroke-width="2.8"/>'
      : '<text x="28" y="27" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="' +
        (label.length === 1 ? 23 : 16) + '" fill="' + (white ? outline : "#fff5d9") + '">' + label + '</text>';

    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56" width="56" height="56">' +
      '<g stroke-linecap="round" stroke-linejoin="round">' +
      (white ? "" : '<path d="' + body + " " + base + '" fill="none" stroke="#fff3d4" stroke-width="6"/>') +
      '<g stroke="' + outline + '" stroke-width="' + (white ? "3.4" : "2") + '">' + shapes + '</g>' +
      '<path d="M13 47H43" fill="none" stroke="' + detail + '" stroke-width="2.4"/>' + face + '</g></svg>';
    const url = "data:image/svg+xml," + encodeURIComponent(svg);
    images.set(key, url);
    return url;
  }
  return Object.freeze({ source });
})();
