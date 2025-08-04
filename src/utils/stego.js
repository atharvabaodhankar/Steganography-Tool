// ==========================
// Utility: Text / Bytes
// ==========================
export function strToUint8(str) {
    return new TextEncoder().encode(str);
  }
  
  export function uint8ToStr(u8) {
    return new TextDecoder().decode(u8);
  }
  
  function concatUint8(...arrays) {
    let total = arrays.reduce((s, a) => s + a.length, 0);
    let out = new Uint8Array(total);
    let offset = 0;
    for (let a of arrays) {
      out.set(a, offset);
      offset += a.length;
    }
    return out;
  }
  
  function numToUint8BE(num, bytes) {
    let out = new Uint8Array(bytes);
    for (let i = bytes - 1; i >= 0; i--) {
      out[i] = num & 0xff;
      num = num >>> 8;
    }
    return out;
  }
  
  function uint8ToBits(u8) {
    let bits = [];
    for (let b of u8) {
      for (let i = 7; i >= 0; i--) bits.push((b >> i) & 1);
    }
    return bits;
  }
  
  function bitsToUint8(bits) {
    const len = Math.ceil(bits.length / 8);
    const out = new Uint8Array(len);
    for (let i = 0; i < bits.length; i++) {
      const byteIndex = Math.floor(i / 8);
      out[byteIndex] = (out[byteIndex] << 1) | bits[i];
    }
    const rem = bits.length % 8;
    if (rem !== 0) {
      out[len - 1] = out[len - 1] << (8 - rem);
    }
    return out;
  }
  
  // ==========================
  // Crypto helpers
  // ==========================
  async function deriveKeyFromPassword(password, salt) {
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      "raw",
      enc.encode(password),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );
    return await window.crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: salt, iterations: 200000, hash: "SHA-256" },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }
  
  function randomBytes(n) {
    let a = new Uint8Array(n);
    window.crypto.getRandomValues(a);
    return a;
  }
  
  async function encryptAESGCM(key, plaintext) {
    const iv = randomBytes(12);
    const ct = await window.crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
    return { iv: iv, ciphertext: new Uint8Array(ct) };
  }
  
  async function decryptAESGCM(key, iv, ciphertext) {
    const pt = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
    return new Uint8Array(pt);
  }
  
  // ==========================
  // LSB embed / extract
  // ==========================
  function embedBitsInImageData(imgData, bits) {
    const data = imgData.data;
    if (bits.length > Math.floor(data.length / 4) * 3) throw new Error("Not enough capacity.");
    let bitIndex = 0;
    for (let i = 0; i < data.length && bitIndex < bits.length; i += 4) {
      for (let c = 0; c < 3 && bitIndex < bits.length; c++) {
        data[i + c] = (data[i + c] & 0xfe) | bits[bitIndex++];
      }
    }
    return imgData;
  }
  
  function extractBitsFromImageData(imgData, bitCount) {
    const data = imgData.data;
    const bits = [];
    for (let i = 0; i < data.length && bits.length < bitCount; i += 4) {
      for (let c = 0; c < 3 && bits.length < bitCount; c++) {
        bits.push(data[i + c] & 1);
      }
    }
    return bits;
  }
  
  // ==========================
  // Header helpers
  // ==========================
  function buildHeader(payloadLenBytes, encrypted = false, iv = null) {
    const magic = new Uint8Array([0x53, 0x54, 0x45, 0x47]); // 'STEG'
    const lenBytes = numToUint8BE(payloadLenBytes, 4);
    const flags = new Uint8Array([encrypted ? 1 : 0]);
    if (encrypted) {
      if (!iv || iv.length !== 12) throw new Error("IV must be 12 bytes for AES-GCM.");
      return concatUint8(magic, lenBytes, flags, iv);
    } else {
      return concatUint8(magic, lenBytes, flags);
    }
  }
  
  function parseHeaderBytes(headerBytes) {
    if (headerBytes.length < 9) throw new Error("Header too small");
    if (
      headerBytes[0] !== 0x53 ||
      headerBytes[1] !== 0x54 ||
      headerBytes[2] !== 0x45 ||
      headerBytes[3] !== 0x47
    )
      throw new Error("No STEG magic found");
    const len =
      (headerBytes[4] << 24) |
      (headerBytes[5] << 16) |
      (headerBytes[6] << 8) |
      headerBytes[7];
    const flags = headerBytes[8];
    const enc = (flags & 1) === 1;
    let iv = null;
    let headerLen = 9;
    if (enc) {
      if (headerBytes.length < 21) throw new Error("Header too small for IV");
      iv = headerBytes.slice(9, 21);
      headerLen += 12;
    }
    return { payloadLen: len, encrypted: enc, iv: iv, headerLength: headerLen };
  }
  
  // ==========================
  // Public API
  // ==========================
  export async function encodeMessage({
    imageElement,
    message,
    password = ""
  }) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = imageElement.width;
    canvas.height = imageElement.height;
    ctx.drawImage(imageElement, 0, 0);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  
    const capacityBits = Math.floor(imgData.data.length / 4) * 3;
  
    let payloadBytes = strToUint8(message);
    let encrypted = false;
    let iv = null;
  
    if (password && password.length > 0) {
      encrypted = true;
      const salt = randomBytes(16);
      const key = await deriveKeyFromPassword(password, salt);
      const encRes = await encryptAESGCM(key, payloadBytes);
      iv = encRes.iv;
      payloadBytes = concatUint8(salt, encRes.ciphertext);
    }
  
    const header = buildHeader(payloadBytes.length, encrypted, iv);
    const totalBits = (header.length + payloadBytes.length) * 8;
  
    if (totalBits > capacityBits) {
      throw new Error(
        `Message too large. Capacity: ${Math.floor(capacityBits / 8)} bytes, needed: ${
          header.length + payloadBytes.length
        } bytes.`
      );
    }
  
    const combined = concatUint8(header, payloadBytes);
    const bits = uint8ToBits(combined);
    embedBitsInImageData(imgData, bits);
    ctx.putImageData(imgData, 0, 0);
  
    return await new Promise((resolve) => {
      canvas.toBlob((blob) => {
        resolve(blob);
      }, "image/png");
    });
  }
  
  export async function decodeMessage({
    imageElement,
    password = ""
  }) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    canvas.width = imageElement.width;
    canvas.height = imageElement.height;
    ctx.drawImage(imageElement, 0, 0);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  
    // Minimal header first
    const minHeaderBytes = 9;
    const headerBits = extractBitsFromImageData(imgData, minHeaderBytes * 8);
    const headerBytes = bitsToUint8(headerBits);
    let parsed = parseHeaderBytes(headerBytes);
  
    // Full header if needed
    const totalHeaderBytes = parsed.headerLength;
    const fullHeaderBits = extractBitsFromImageData(imgData, totalHeaderBytes * 8);
    const fullHeaderBytes = bitsToUint8(fullHeaderBits);
    parsed = parseHeaderBytes(fullHeaderBytes);
  
    const payloadLen = parsed.payloadLen;
    const totalPayloadBits = (totalHeaderBytes + payloadLen) * 8;
    const allBits = extractBitsFromImageData(imgData, totalPayloadBits);
    const allBytes = bitsToUint8(allBits);
  
    const payloadBytes = allBytes.slice(totalHeaderBytes, totalHeaderBytes + payloadLen);
  
    if (!parsed.encrypted) {
      return uint8ToStr(payloadBytes);
    } else {
      if (payloadBytes.length < 17) throw new Error("Encrypted payload too small.");
      const salt = payloadBytes.slice(0, 16);
      const ciphertext = payloadBytes.slice(16);
      if (!password) throw new Error("Password required to decrypt.");
      const key = await deriveKeyFromPassword(password, salt);
      const pt = await decryptAESGCM(key, parsed.iv, ciphertext);
      return uint8ToStr(pt);
    }
  }
  
  // ==========================
  // File → Image helper
  // ==========================
  export function fileToImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        res(img);
      };
      img.onerror = (e) => {
        URL.revokeObjectURL(url);
        rej(e);
      };
      img.src = url;
    });
  }
  