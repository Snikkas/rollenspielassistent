// Kompakter, lokaler ISO/IEC-18004 QR-Code-Generator (Byte-Mode UTF-8, ECC-Level M, Version 1–20)
// Keine externen Dienste oder Abhängigkeiten: 2FA-Secrets verlassen niemals den Browser.

const ECC_CODEWORDS_PER_BLOCK_M = [
  0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26,
  30, 22, 22, 24, 24, 28, 28, 26, 26, 26
];

const NUM_ECC_BLOCKS_M = [
  0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5,
  5, 8, 9, 9, 10, 10, 11, 13, 14, 16
];

// ISO/IEC 18004 Format-Info-Bits für Fehlerkorrekturlevel M = 00
const ECC_FORMAT_BITS_M = 0;

function numRawDataModules(ver) {
  let result = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const numAlign = Math.floor(ver / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (ver >= 7) result -= 36;
  }
  return result;
}

function getNumDataCodewords(ver) {
  const rawCodewords = Math.floor(numRawDataModules(ver) / 8);
  return rawCodewords - ECC_CODEWORDS_PER_BLOCK_M[ver] * NUM_ECC_BLOCKS_M[ver];
}

function getAlignmentPatternPositions(ver, size) {
  if (ver === 1) return [];
  const numAlign = Math.floor(ver / 7) + 2;
  const step = Math.ceil((ver * 4 + 4) / (numAlign * 2 - 2)) * 2;
  const result = [6];
  for (let pos = size - 7; result.length < numAlign; pos -= step) {
    result.splice(1, 0, pos);
  }
  return result;
}

function appendBits(val, len, bitBuf) {
  for (let i = len - 1; i >= 0; i -= 1) {
    bitBuf.push((val >>> i) & 1);
  }
}

function gfMultiply(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function reedSolomonComputeDivisor(degree) {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < degree; j += 1) {
      result[j] = gfMultiply(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function reedSolomonComputeRemainder(data, divisor) {
  const result = new Uint8Array(divisor.length);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ result[0];
    result.copyWithin(0, 1);
    result[result.length - 1] = 0;
    for (let j = 0; j < divisor.length; j += 1) {
      result[j] ^= gfMultiply(divisor[j], factor);
    }
  }
  return result;
}

function buildDataCodewords(bytes, ver) {
  const dataCapacityBytes = getNumDataCodewords(ver);
  const dataCapacityBits = dataCapacityBytes * 8;
  const countBits = ver <= 9 ? 8 : 16;
  const bb = [];
  appendBits(0b0100, 4, bb); // Byte-Mode
  appendBits(bytes.length, countBits, bb);
  for (let i = 0; i < bytes.length; i += 1) {
    appendBits(bytes[i], 8, bb);
  }
  appendBits(0, Math.min(4, dataCapacityBits - bb.length), bb);
  appendBits(0, (8 - (bb.length % 8)) % 8, bb);
  for (let padByte = 0xec; bb.length < dataCapacityBits; padByte ^= 0xec ^ 0x11) {
    appendBits(padByte, 8, bb);
  }
  const codewords = new Uint8Array(dataCapacityBytes);
  for (let i = 0; i < bb.length; i += 1) {
    codewords[i >>> 3] |= bb[i] << (7 - (i & 7));
  }
  return codewords;
}

function addEccAndInterleave(data, ver) {
  const numBlocks = NUM_ECC_BLOCKS_M[ver];
  const blockEccLen = ECC_CODEWORDS_PER_BLOCK_M[ver];
  const rawCodewords = Math.floor(numRawDataModules(ver) / 8);
  const numShortBlocks = numBlocks - (rawCodewords % numBlocks);
  const shortBlockLen = Math.floor(rawCodewords / numBlocks);
  const rsDiv = reedSolomonComputeDivisor(blockEccLen);

  const blocks = [];
  for (let i = 0, k = 0; i < numBlocks; i += 1) {
    const dataLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
    const dat = data.subarray(k, k + dataLen);
    k += dataLen;
    const ecc = reedSolomonComputeRemainder(dat, rsDiv);
    blocks.push({ dat, ecc });
  }

  const out = new Uint8Array(rawCodewords);
  let pos = 0;
  const maxDataLen = shortBlockLen - blockEccLen + (numShortBlocks < numBlocks ? 1 : 0);
  for (let i = 0; i < maxDataLen; i += 1) {
    for (let j = 0; j < numBlocks; j += 1) {
      if (i !== shortBlockLen - blockEccLen || j >= numShortBlocks) {
        out[pos] = blocks[j].dat[i];
        pos += 1;
      }
    }
  }
  for (let i = 0; i < blockEccLen; i += 1) {
    for (let j = 0; j < numBlocks; j += 1) {
      out[pos] = blocks[j].ecc[i];
      pos += 1;
    }
  }
  return out;
}

function chooseVersion(byteLen) {
  for (let ver = 1; ver <= 20; ver += 1) {
    const countBits = ver <= 9 ? 8 : 16;
    const neededBits = 4 + countBits + byteLen * 8;
    if (neededBits <= getNumDataCodewords(ver) * 8) {
      return ver;
    }
  }
  throw new Error('Text zu lang für QR-Code (Version 1–20, ECC-M).');
}

function createMatrix(size) {
  return Array.from({ length: size }, () => Array(size).fill(false));
}

function drawFunctionPatterns(modules, isFunc, ver, size) {
  const setFunc = (x, y, dark) => {
    modules[y][x] = Boolean(dark);
    isFunc[y][x] = true;
  };

  // Timing-Patterns (Zeile 6 & Spalte 6)
  for (let i = 0; i < size; i += 1) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Finder-Patterns inkl. weißer Separatoren
  const drawFinder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const xx = cx + dx;
        const yy = cy + dy;
        if (xx < 0 || xx >= size || yy < 0 || yy >= size) continue;
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        setFunc(xx, yy, dist !== 2 && dist !== 4);
      }
    }
  };
  drawFinder(3, 3);
  drawFinder(size - 4, 3);
  drawFinder(3, size - 4);

  // Alignment-Patterns (ab Version 2)
  const alignPos = getAlignmentPatternPositions(ver, size);
  const numAlign = alignPos.length;
  for (let i = 0; i < numAlign; i += 1) {
    for (let j = 0; j < numAlign; j += 1) {
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === numAlign - 1) ||
        (i === numAlign - 1 && j === 0)
      ) {
        continue;
      }
      const cx = alignPos[i];
      const cy = alignPos[j];
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          setFunc(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }

  // Platzhalter für Format-Info (wird pro Maske überschrieben)
  for (let i = 0; i <= 5; i += 1) setFunc(8, i, false);
  setFunc(8, 7, false);
  setFunc(8, 8, false);
  setFunc(7, 8, false);
  for (let i = 9; i < 15; i += 1) setFunc(14 - i, 8, false);
  for (let i = 0; i < 8; i += 1) setFunc(size - 1 - i, 8, false);
  for (let i = 8; i < 15; i += 1) setFunc(8, size - 15 + i, false);
  // Dark Module
  setFunc(8, size - 8, true);

  // Version-Info (ab Version 7)
  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i += 1) {
      rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    }
    const bits = (ver << 12) | rem;
    for (let i = 0; i < 18; i += 1) {
      const bit = ((bits >>> i) & 1) !== 0;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }
}

function drawFormatBits(modules, isFunc, mask, size) {
  const data = (ECC_FORMAT_BITS_M << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i += 1) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  const bits = ((data << 10) | rem) ^ 0x5412;

  const setBit = (x, y, bit) => {
    modules[y][x] = Boolean(bit);
    isFunc[y][x] = true;
  };

  for (let i = 0; i <= 5; i += 1) setBit(8, i, (bits >>> i) & 1);
  setBit(8, 7, (bits >>> 6) & 1);
  setBit(8, 8, (bits >>> 7) & 1);
  setBit(7, 8, (bits >>> 8) & 1);
  for (let i = 9; i < 15; i += 1) setBit(14 - i, 8, (bits >>> i) & 1);

  for (let i = 0; i < 8; i += 1) setBit(size - 1 - i, 8, (bits >>> i) & 1);
  for (let i = 8; i < 15; i += 1) setBit(8, size - 15 + i, (bits >>> i) & 1);
  setBit(8, size - 8, true);
}

function drawCodewords(modules, isFunc, codewords, size) {
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunc[y][x] && bitIdx < totalBits) {
          modules[y][x] = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) !== 0;
          bitIdx += 1;
        }
      }
    }
  }
}

function maskBit(mask, x, y) {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    case 7: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    default: return false;
  }
}

function applyMask(modules, isFunc, mask, size) {
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (!isFunc[y][x] && maskBit(mask, x, y)) {
        modules[y][x] = !modules[y][x];
      }
    }
  }
}

function countPatternPenalty(runHistory, size) {
  const n = runHistory[1];
  const core =
    n > 0 &&
    runHistory[2] === n &&
    runHistory[3] === n * 3 &&
    runHistory[4] === n &&
    runHistory[5] === n;
  return (
    (core && runHistory[0] >= n * 4 && runHistory[6] >= n ? 1 : 0) +
    (core && runHistory[6] >= n * 4 && runHistory[0] >= n ? 1 : 0)
  );
}

function addRunHistory(val, runHistory, size) {
  if (runHistory[0] === 0) val += size;
  runHistory.pop();
  runHistory.unshift(val);
}

function finderPenaltyTerminateAndCount(currentRunColor, currentRunLength, runHistory, size) {
  if (currentRunColor) {
    addRunHistory(currentRunLength, runHistory, size);
    currentRunLength = 0;
  }
  currentRunLength += size;
  addRunHistory(currentRunLength, runHistory, size);
  return countPatternPenalty(runHistory, size);
}

function computePenaltyScore(modules, size) {
  let result = 0;

  // Regel 1 & 3 (Zeilen)
  for (let y = 0; y < size; y += 1) {
    let runColor = false;
    let runX = 0;
    const runHistory = [0, 0, 0, 0, 0, 0, 0];
    for (let x = 0; x < size; x += 1) {
      if (modules[y][x] === runColor) {
        runX += 1;
        if (runX === 5) result += 3;
        else if (runX > 5) result += 1;
      } else {
        addRunHistory(runX, runHistory, size);
        if (!runColor) result += countPatternPenalty(runHistory, size) * 40;
        runColor = modules[y][x];
        runX = 1;
      }
    }
    result += finderPenaltyTerminateAndCount(runColor, runX, runHistory, size) * 40;
  }

  // Regel 1 & 3 (Spalten)
  for (let x = 0; x < size; x += 1) {
    let runColor = false;
    let runY = 0;
    const runHistory = [0, 0, 0, 0, 0, 0, 0];
    for (let y = 0; y < size; y += 1) {
      if (modules[y][x] === runColor) {
        runY += 1;
        if (runY === 5) result += 3;
        else if (runY > 5) result += 1;
      } else {
        addRunHistory(runY, runHistory, size);
        if (!runColor) result += countPatternPenalty(runHistory, size) * 40;
        runColor = modules[y][x];
        runY = 1;
      }
    }
    result += finderPenaltyTerminateAndCount(runColor, runY, runHistory, size) * 40;
  }

  // Regel 2 (2x2-Blöcke)
  for (let y = 0; y < size - 1; y += 1) {
    for (let x = 0; x < size - 1; x += 1) {
      const c = modules[y][x];
      if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) {
        result += 3;
      }
    }
  }

  // Regel 4 (Dunkel-Anteil)
  let dark = 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (modules[y][x]) dark += 1;
    }
  }
  const total = size * size;
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
  result += Math.max(0, k) * 10;

  return result;
}

export function encodeQrMatrix(text) {
  const str = String(text ?? '');
  const bytes = new TextEncoder().encode(str);
  const version = chooseVersion(bytes.length);
  const size = version * 4 + 17;

  const dataCw = buildDataCodewords(bytes, version);
  const allCw = addEccAndInterleave(dataCw, version);

  const modules = createMatrix(size);
  const isFunc = createMatrix(size);
  drawFunctionPatterns(modules, isFunc, version, size);
  drawCodewords(modules, isFunc, allCw, size);

  let bestMask = 0;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    applyMask(modules, isFunc, mask, size);
    drawFormatBits(modules, isFunc, mask, size);
    const score = computePenaltyScore(modules, size);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
    }
    applyMask(modules, isFunc, mask, size);
  }

  applyMask(modules, isFunc, bestMask, size);
  drawFormatBits(modules, isFunc, bestMask, size);
  return { version, size, modules };
}

function escAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function renderQrSvg(
  text,
  {
    margin = 4,
    dark = '#0f172a',
    light = '#ffffff',
    size = 196,
    label = 'QR-Code'
  } = {}
) {
  const qr = encodeQrMatrix(text);
  const pad = margin === undefined || margin === null ? 4 : Math.max(0, Math.floor(Number(margin) || 0));
  const viewSize = qr.size + pad * 2;
  const parts = [];
  for (let y = 0; y < qr.size; y += 1) {
    for (let x = 0; x < qr.size; x += 1) {
      if (qr.modules[y][x]) {
        parts.push(`M${x + pad},${y + pad}h1v1h-1z`);
      }
    }
  }
  const px = Math.max(96, Math.floor(Number(size) || 196));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" width="${px}" height="${px}" role="img" aria-label="${escAttr(label)}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="${escAttr(light)}"/><path d="${parts.join('')}" fill="${escAttr(dark)}"/></svg>`;
}
