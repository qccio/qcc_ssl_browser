"use strict";
(() => {
  // src/vendor/hashes/utils.ts
  /*! noble-hashes - MIT License (c) 2022 Paul Miller (paulmillr.com) */
  function isBytes(a) {
    return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
  }
  var atitle = (title) => title ? `"${title}" ` : "";
  function anumber(n, title = "") {
    if (typeof n !== "number")
      throw new TypeError(atitle(title) + "expected number, got " + typeof n);
    if (!Number.isSafeInteger(n) || n < 0)
      throw new RangeError(atitle(title) + "expected integer >= 0, got " + n);
    return n;
  }
  function _checkOutputLength(length, title = "outputLen") {
    anumber(length, title);
    if (length >= 2 ** 29) throw new RangeError(atitle(title) + "expected fewer than 2^29 bytes");
    return length;
  }
  function abool(value, title = "") {
    if (typeof value !== "boolean")
      throw new TypeError(atitle(title) + "expected boolean, got type=" + typeof value);
    return value;
  }
  function abytes(value, length, title = "") {
    if (isBytes(value) && (length === void 0 || value.length === length))
      return value;
    if (length !== void 0) anumber(length, "length");
    const bytes = isBytes(value);
    const ofLen = length !== void 0 ? ` of length ${length}` : "";
    const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
    const message = atitle(title) + "expected Uint8Array" + ofLen + ", got " + got;
    if (!bytes) throw new TypeError(message);
    throw new RangeError(message);
  }
  function ahash(h) {
    if (typeof h !== "function" || typeof h.create !== "function")
      throw new TypeError("expected hash wrapped by utils.createHasher");
    if (Object.prototype.hasOwnProperty.call(h, "tupleMode") && h.tupleMode)
      throw new TypeError("expected a byte-stream hash");
    anumber(h.outputLen);
    anumber(h.blockLen);
    if (h.outputLen < 1 || h.blockLen < 1) throw new Error("hash blockLen / outputLen must be >= 1");
  }
  function aexists(instance, checkFinished = true) {
    if (checkFinished !== true && checkFinished !== false)
      throw new TypeError('"checkFinished" expected boolean, got type=' + typeof checkFinished);
    if (instance.destroyed) throw new Error("hash was destroyed");
    if (checkFinished && instance.finished) throw new Error("digest() was already called");
  }
  function aoutput(out, instance) {
    abytes(out, void 0, "output");
    const min = instance.outputLen;
    if (!(out.length >= min)) {
      throw new RangeError('"output" expected length >= ' + min);
    }
  }
  function _i32(arr) {
    return new Int32Array(arr.buffer, arr.byteOffset, Math.floor(arr.byteLength / 4));
  }
  function clean(...arrays) {
    for (let i = 0; i < arrays.length; i++) {
      arrays[i].fill(0);
    }
  }
  var isLE = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)();
  function byteSwap(word) {
    return word << 24 & 4278190080 | word << 8 & 16711680 | word >>> 8 & 65280 | word >>> 24 & 255;
  }
  function byteSwap32(arr) {
    for (let i = 0; i < arr.length; i++) {
      arr[i] = byteSwap(arr[i]);
    }
    return arr;
  }
  var swap32IfBE = isLE ? (u) => u : byteSwap32;
  var hasHexBuiltin = /* @__PURE__ */ (() => (
    // @ts-ignore
    typeof Uint8Array.from([]).toHex === "function" && typeof Uint8Array.fromHex === "function"
  ))();
  var hexes = /* @__PURE__ */ Array.from(
    { length: 256 },
    (_, i) => i.toString(16).padStart(2, "0")
  );
  function bytesToHex(bytes) {
    abytes(bytes);
    if (hasHexBuiltin) return bytes.toHex();
    const batch = [];
    let hex2 = "";
    for (const byte of bytes) {
      batch.push(hexes[byte]);
      if (batch.length === 4096) {
        hex2 += batch.join("");
        batch.length = 0;
      }
    }
    return hex2 + batch.join("");
  }
  function concatBytes(...arrays) {
    let sum = 0;
    for (let i = 0; i < arrays.length; i++) {
      const a = arrays[i];
      abytes(a);
      sum += a.length;
    }
    const res = new Uint8Array(sum);
    for (let i = 0, pad = 0; i < arrays.length; i++) {
      const a = arrays[i];
      res.set(a, pad);
      pad += a.length;
    }
    return res;
  }
  function _hashOnce(hash2, message) {
    try {
      _checkOutputLength(hash2.outputLen);
      return hash2.update(message).digest();
    } catch (error) {
      hash2.destroy();
      throw error;
    }
  }
  function _digestOutput(hash2) {
    let out;
    try {
      out = new Uint8Array(_checkOutputLength(hash2.outputLen));
      hash2.digestInto(out);
      return out;
    } catch (error) {
      if (out) clean(out);
      hash2.destroy();
      throw error;
    }
  }
  function _wrapShortHash(stateful, maxLen, direct, onlyDefaultOpts = false) {
    const U8_PROTOTYPE = Uint8Array.prototype;
    const GET_PROTOTYPE = Object.getPrototypeOf;
    const IS_VIEW = ArrayBuffer.isView;
    const HAS_OWN = Object.prototype.hasOwnProperty;
    const GET_TAG = Object.getOwnPropertyDescriptor(
      GET_PROTOTYPE(U8_PROTOTYPE),
      Symbol.toStringTag
    ).get;
    const oneShot = (msg, opts) => (
      // These intrinsic checks cannot invoke input-controlled code: Proxies fail isView before
      // getPrototypeOf, while subclasses, Buffer, cross-realm views, and forged metadata stay on the
      // stateful path. Passing all checks guarantees a plain Uint8Array, so abytes(msg) is skipped.
      onlyDefaultOpts && opts !== void 0 || !IS_VIEW(msg) || GET_PROTOTYPE(msg) !== U8_PROTOTYPE || GET_TAG.call(msg) !== "Uint8Array" || HAS_OWN.call(msg, "length") || HAS_OWN.call(msg, "buffer") || HAS_OWN.call(msg, "byteOffset") || HAS_OWN.call(msg, "byteLength") || msg.length > maxLen ? stateful(msg, opts) : direct(msg, msg.length)
    );
    return Object.freeze(Object.assign(oneShot, stateful));
  }
  function _initHasher(hashC, hashCons, info2) {
    const tmp = hashCons(void 0);
    hashC.outputLen = tmp.outputLen;
    hashC.blockLen = tmp.blockLen;
    hashC.canXOF = tmp.canXOF;
    hashC.create = (opts) => hashCons(opts);
    if (info2) Object.assign(hashC, info2);
    return Object.freeze(hashC);
  }
  function _createHasher(hashCons, info2) {
    const hashC = (msg, opts) => {
      const h = hashCons(opts);
      try {
        return h.update(msg).digest();
      } catch (error) {
        h.destroy();
        throw error;
      }
    };
    return _initHasher(hashC, hashCons, info2);
  }
  function randomBytes(bytesLength = 32) {
    anumber(bytesLength, "bytesLength");
    const cr = typeof globalThis === "object" ? globalThis.crypto : null;
    if (typeof cr?.getRandomValues !== "function")
      throw new Error("crypto.getRandomValues must be defined");
    if (bytesLength > 65536)
      throw new RangeError(`"bytesLength" expected <= 65536, got ${bytesLength}`);
    return cr.getRandomValues(new Uint8Array(bytesLength));
  }
  var oidNist = (suffix) => ({
    // Current NIST hashAlgs suffixes used here fit in one DER subidentifier octet.
    // Larger suffix values would need base-128 OID encoding and a different length byte.
    oid: Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2, suffix])
  });

  // src/vendor/hashes/hmac.ts
  var _HMAC = class {
    oHash;
    iHash;
    blockLen;
    outputLen;
    canXOF = false;
    finished = false;
    destroyed = false;
    constructor(hash2, key) {
      ahash(hash2);
      abytes(key, void 0, "key");
      this.iHash = hash2.create();
      if (typeof this.iHash.update !== "function") throw new Error("expected Hash instance");
      this.blockLen = this.iHash.blockLen;
      this.outputLen = this.iHash.outputLen;
      const blockLen = this.blockLen;
      const pad = new Uint8Array(blockLen);
      let hashedKey;
      let oHash;
      try {
        if (key.length > blockLen) {
          const keyHash = hash2.create();
          try {
            hashedKey = new Uint8Array(_checkOutputLength(keyHash.outputLen));
            keyHash.update(key).digestInto(hashedKey);
          } finally {
            keyHash.destroy();
          }
        }
        pad.set(hashedKey ?? key);
        for (let i = 0; i < pad.length; i++) pad[i] ^= 54;
        this.iHash.update(pad);
        this.oHash = oHash = hash2.create();
        for (let i = 0; i < pad.length; i++) pad[i] ^= 54 ^ 92;
        oHash.update(pad);
      } catch (error) {
        this.iHash.destroy();
        oHash?.destroy();
        throw error;
      } finally {
        clean(pad);
        if (hashedKey) clean(hashedKey);
      }
    }
    update(buf) {
      aexists(this);
      this.iHash.update(buf);
      return this;
    }
    digestInto(out) {
      aexists(this);
      aoutput(out, this);
      this.finished = true;
      const buf = out.subarray(0, this.outputLen);
      this.iHash.digestInto(buf);
      this.oHash.update(buf);
      this.oHash.digestInto(buf);
      this.destroy();
    }
    digest() {
      aexists(this);
      return _digestOutput(this);
    }
    _cloneInto(to) {
      const existing = to;
      to ||= Object.create(Object.getPrototypeOf(this), {});
      const { oHash, iHash, finished: finished2, destroyed, blockLen, outputLen, canXOF } = this;
      to = to;
      to.finished = finished2;
      to.destroyed = destroyed;
      to.blockLen = blockLen;
      to.outputLen = outputLen;
      to.canXOF = canXOF;
      to.oHash = oHash._cloneInto(existing?.oHash);
      to.iHash = iHash._cloneInto(existing?.iHash);
      return to;
    }
    clone() {
      return this._cloneInto();
    }
    destroy() {
      this.destroyed = true;
      this.oHash.destroy();
      this.iHash.destroy();
    }
  };
  var hmac = /* @__PURE__ */ (() => {
    const hmac_ = ((hash2, key, message) => _hashOnce(new _HMAC(hash2, key), message));
    hmac_.create = (hash2, key) => new _HMAC(hash2, key);
    return hmac_;
  })();

  // src/vendor/hashes/sha3.ts
  var SHA3_IOTA = /* @__PURE__ */ (() => {
    const t2 = new Int32Array(48);
    for (let round = 0, R = 1; round < 24; round++) {
      for (let j = 0; j < 7; j++) {
        R = (R << 1 ^ (R >> 7) * 113) & 255;
        if (R & 2) {
          if (j === 0) t2[round] ^= 1;
          else t2[round + 24] ^= 1 << (1 << j - 1) - 1;
        }
      }
    }
    return t2;
  })();
  var rotl = (x, s) => x << s | x >>> 32 - s;
  function _keccakP1600BI(s, t2, rounds = 24) {
    let v;
    let c0, c1, c2, c3, c4;
    let c5, c6, c7, c8, c9;
    let d0, d1, d2, d3, d4;
    let d5, d6, d7, d8, d9;
    let e0, e1, e2, e3, e4;
    c0 = s[0] ^ s[10] ^ s[20] ^ s[30] ^ s[40];
    c1 = s[1] ^ s[11] ^ s[21] ^ s[31] ^ s[41];
    c2 = s[2] ^ s[12] ^ s[22] ^ s[32] ^ s[42];
    c3 = s[3] ^ s[13] ^ s[23] ^ s[33] ^ s[43];
    c4 = s[4] ^ s[14] ^ s[24] ^ s[34] ^ s[44];
    c5 = s[5] ^ s[15] ^ s[25] ^ s[35] ^ s[45];
    c6 = s[6] ^ s[16] ^ s[26] ^ s[36] ^ s[46];
    c7 = s[7] ^ s[17] ^ s[27] ^ s[37] ^ s[47];
    c8 = s[8] ^ s[18] ^ s[28] ^ s[38] ^ s[48];
    c9 = s[9] ^ s[19] ^ s[29] ^ s[39] ^ s[49];
    const start = 24 - rounds;
    for (let round = start & ~1; round < 24; round++) {
      if (round < start) t2.set(s);
      else {
        const a = s, b = t2;
        d0 = rotl(c3, 1) ^ c8;
        d1 = c2 ^ c9;
        d2 = rotl(c5, 1) ^ c0;
        d3 = c4 ^ c1;
        d4 = rotl(c7, 1) ^ c2;
        d5 = c6 ^ c3;
        d6 = rotl(c9, 1) ^ c4;
        d7 = c8 ^ c5;
        d8 = rotl(c1, 1) ^ c6;
        d9 = c0 ^ c7;
        e0 = a[0] ^ d0;
        e1 = rotl(a[12] ^ d2, 22);
        e2 = rotl(a[25] ^ d5, 22);
        e3 = rotl(a[37] ^ d7, 11);
        e4 = rotl(a[48] ^ d8, 7);
        v = e0 ^ e1 & e2 ^ SHA3_IOTA[round];
        b[0] = v;
        c0 = v;
        v = e1 ^ ~e2 & e3;
        b[2] = v;
        c2 = v;
        v = ~e2 ^ (e3 | e4);
        b[4] = v;
        c4 = v;
        v = e3 ^ e4 & e0;
        b[6] = v;
        c6 = v;
        v = e4 ^ (e0 | e1);
        b[8] = v;
        c8 = v;
        e0 = rotl(a[6] ^ d6, 14);
        e1 = rotl(a[18] ^ d8, 10);
        e2 = rotl(a[21] ^ d1, 2);
        e3 = rotl(a[33] ^ d3, 23);
        e4 = rotl(a[45] ^ d5, 31);
        v = e0 ^ e1 & e2;
        b[10] = v;
        c0 ^= v;
        v = e1 ^ (e2 | e3);
        b[12] = v;
        c2 ^= v;
        v = e2 ^ (~e3 | e4);
        b[14] = v;
        c4 ^= v;
        v = e3 ^ e4 & e0;
        b[16] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[18] = v;
        c8 ^= v;
        e0 = rotl(a[3] ^ d3, 1);
        e1 = rotl(a[14] ^ d4, 3);
        e2 = rotl(a[27] ^ d7, 13);
        e3 = rotl(a[38] ^ d8, 4);
        e4 = rotl(a[40] ^ d0, 9);
        v = e0 ^ e1 & e2;
        b[20] = v;
        c0 ^= v;
        v = e1 ^ (e2 | e3);
        b[22] = v;
        c2 ^= v;
        v = e2 ^ e3 & e4;
        b[24] = v;
        c4 ^= v;
        v = e3 ^ (e4 | ~e0);
        b[26] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[28] = v;
        c8 ^= v;
        e0 = rotl(a[9] ^ d9, 14);
        e1 = rotl(a[10] ^ d0, 18);
        e2 = rotl(a[22] ^ d2, 5);
        e3 = rotl(a[35] ^ d5, 8);
        e4 = rotl(a[46] ^ d6, 28);
        v = e0 ^ (e1 | e2);
        b[30] = v;
        c0 ^= v;
        v = e1 ^ e2 & ~e3;
        b[32] = v;
        c2 ^= v;
        v = e2 ^ e3 & e4;
        b[34] = v;
        c4 ^= v;
        v = e3 ^ (e4 | e0);
        b[36] = v;
        c6 ^= v;
        v = e4 ^ e0 & e1;
        b[38] = v;
        c8 ^= v;
        e0 = rotl(a[4] ^ d4, 31);
        e1 = rotl(a[17] ^ d7, 28);
        e2 = rotl(a[29] ^ d9, 20);
        e3 = rotl(a[31] ^ d1, 21);
        e4 = rotl(a[42] ^ d2, 1);
        v = e0 ^ e1 & e2;
        b[40] = v;
        c0 ^= v;
        v = e1 ^ (e2 | ~e3);
        b[42] = v;
        c2 ^= v;
        v = e2 ^ (e3 | e4);
        b[44] = v;
        c4 ^= v;
        v = e3 ^ e4 & e0;
        b[46] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[48] = v;
        c8 ^= v;
        e0 = a[1] ^ d1;
        e1 = rotl(a[13] ^ d3, 22);
        e2 = rotl(a[24] ^ d4, 21);
        e3 = rotl(a[36] ^ d6, 10);
        e4 = rotl(a[49] ^ d9, 7);
        v = e0 ^ e1 & e2 ^ SHA3_IOTA[round + 24];
        b[1] = v;
        c1 = v;
        v = e1 ^ ~e2 & e3;
        b[3] = v;
        c3 = v;
        v = ~e2 ^ (e3 | e4);
        b[5] = v;
        c5 = v;
        v = e3 ^ e4 & e0;
        b[7] = v;
        c7 = v;
        v = e4 ^ (e0 | e1);
        b[9] = v;
        c9 = v;
        e0 = rotl(a[7] ^ d7, 14);
        e1 = rotl(a[19] ^ d9, 10);
        e2 = rotl(a[20] ^ d0, 1);
        e3 = rotl(a[32] ^ d2, 22);
        e4 = rotl(a[44] ^ d4, 30);
        v = e0 ^ e1 & e2;
        b[11] = v;
        c1 ^= v;
        v = e1 ^ (e2 | e3);
        b[13] = v;
        c3 ^= v;
        v = e2 ^ (~e3 | e4);
        b[15] = v;
        c5 ^= v;
        v = e3 ^ e4 & e0;
        b[17] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[19] = v;
        c9 ^= v;
        e0 = a[2] ^ d2;
        e1 = rotl(a[15] ^ d5, 3);
        e2 = rotl(a[26] ^ d6, 12);
        e3 = rotl(a[39] ^ d9, 4);
        e4 = rotl(a[41] ^ d1, 9);
        v = e0 ^ e1 & e2;
        b[21] = v;
        c1 ^= v;
        v = e1 ^ (e2 | e3);
        b[23] = v;
        c3 ^= v;
        v = e2 ^ e3 & e4;
        b[25] = v;
        c5 ^= v;
        v = e3 ^ (e4 | ~e0);
        b[27] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[29] = v;
        c9 ^= v;
        e0 = rotl(a[8] ^ d8, 13);
        e1 = rotl(a[11] ^ d1, 18);
        e2 = rotl(a[23] ^ d3, 5);
        e3 = rotl(a[34] ^ d4, 7);
        e4 = rotl(a[47] ^ d7, 28);
        v = e0 ^ (e1 | e2);
        b[31] = v;
        c1 ^= v;
        v = e1 ^ e2 & ~e3;
        b[33] = v;
        c3 ^= v;
        v = e2 ^ e3 & e4;
        b[35] = v;
        c5 ^= v;
        v = e3 ^ (e4 | e0);
        b[37] = v;
        c7 ^= v;
        v = e4 ^ e0 & e1;
        b[39] = v;
        c9 ^= v;
        e0 = rotl(a[5] ^ d5, 31);
        e1 = rotl(a[16] ^ d6, 27);
        e2 = rotl(a[28] ^ d8, 19);
        e3 = rotl(a[30] ^ d0, 20);
        e4 = rotl(a[43] ^ d3, 1);
        v = e0 ^ e1 & e2;
        b[41] = v;
        c1 ^= v;
        v = e1 ^ (e2 | ~e3);
        b[43] = v;
        c3 ^= v;
        v = e2 ^ (e3 | e4);
        b[45] = v;
        c5 ^= v;
        v = e3 ^ e4 & e0;
        b[47] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[49] = v;
        c9 ^= v;
      }
      round++;
      {
        const a = t2, b = s;
        d0 = rotl(c3, 1) ^ c8;
        d1 = c2 ^ c9;
        d2 = rotl(c5, 1) ^ c0;
        d3 = c4 ^ c1;
        d4 = rotl(c7, 1) ^ c2;
        d5 = c6 ^ c3;
        d6 = rotl(c9, 1) ^ c4;
        d7 = c8 ^ c5;
        d8 = rotl(c1, 1) ^ c6;
        d9 = c0 ^ c7;
        e0 = a[0] ^ d0;
        e1 = rotl(a[12] ^ d2, 22);
        e2 = rotl(a[25] ^ d5, 22);
        e3 = rotl(a[37] ^ d7, 11);
        e4 = rotl(a[48] ^ d8, 7);
        v = e0 ^ e1 & e2 ^ SHA3_IOTA[round];
        b[0] = v;
        c0 = v;
        v = e1 ^ ~e2 & e3;
        b[2] = v;
        c2 = v;
        v = ~e2 ^ (e3 | e4);
        b[4] = v;
        c4 = v;
        v = e3 ^ e4 & e0;
        b[6] = v;
        c6 = v;
        v = e4 ^ (e0 | e1);
        b[8] = v;
        c8 = v;
        e0 = rotl(a[6] ^ d6, 14);
        e1 = rotl(a[18] ^ d8, 10);
        e2 = rotl(a[21] ^ d1, 2);
        e3 = rotl(a[33] ^ d3, 23);
        e4 = rotl(a[45] ^ d5, 31);
        v = e0 ^ e1 & e2;
        b[10] = v;
        c0 ^= v;
        v = e1 ^ (e2 | e3);
        b[12] = v;
        c2 ^= v;
        v = e2 ^ (~e3 | e4);
        b[14] = v;
        c4 ^= v;
        v = e3 ^ e4 & e0;
        b[16] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[18] = v;
        c8 ^= v;
        e0 = rotl(a[3] ^ d3, 1);
        e1 = rotl(a[14] ^ d4, 3);
        e2 = rotl(a[27] ^ d7, 13);
        e3 = rotl(a[38] ^ d8, 4);
        e4 = rotl(a[40] ^ d0, 9);
        v = e0 ^ e1 & e2;
        b[20] = v;
        c0 ^= v;
        v = e1 ^ (e2 | e3);
        b[22] = v;
        c2 ^= v;
        v = e2 ^ e3 & e4;
        b[24] = v;
        c4 ^= v;
        v = e3 ^ (e4 | ~e0);
        b[26] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[28] = v;
        c8 ^= v;
        e0 = rotl(a[9] ^ d9, 14);
        e1 = rotl(a[10] ^ d0, 18);
        e2 = rotl(a[22] ^ d2, 5);
        e3 = rotl(a[35] ^ d5, 8);
        e4 = rotl(a[46] ^ d6, 28);
        v = e0 ^ (e1 | e2);
        b[30] = v;
        c0 ^= v;
        v = e1 ^ e2 & ~e3;
        b[32] = v;
        c2 ^= v;
        v = e2 ^ e3 & e4;
        b[34] = v;
        c4 ^= v;
        v = e3 ^ (e4 | e0);
        b[36] = v;
        c6 ^= v;
        v = e4 ^ e0 & e1;
        b[38] = v;
        c8 ^= v;
        e0 = rotl(a[4] ^ d4, 31);
        e1 = rotl(a[17] ^ d7, 28);
        e2 = rotl(a[29] ^ d9, 20);
        e3 = rotl(a[31] ^ d1, 21);
        e4 = rotl(a[42] ^ d2, 1);
        v = e0 ^ e1 & e2;
        b[40] = v;
        c0 ^= v;
        v = e1 ^ (e2 | ~e3);
        b[42] = v;
        c2 ^= v;
        v = e2 ^ (e3 | e4);
        b[44] = v;
        c4 ^= v;
        v = e3 ^ e4 & e0;
        b[46] = v;
        c6 ^= v;
        v = e4 ^ (e0 | e1);
        b[48] = v;
        c8 ^= v;
        e0 = a[1] ^ d1;
        e1 = rotl(a[13] ^ d3, 22);
        e2 = rotl(a[24] ^ d4, 21);
        e3 = rotl(a[36] ^ d6, 10);
        e4 = rotl(a[49] ^ d9, 7);
        v = e0 ^ e1 & e2 ^ SHA3_IOTA[round + 24];
        b[1] = v;
        c1 = v;
        v = e1 ^ ~e2 & e3;
        b[3] = v;
        c3 = v;
        v = ~e2 ^ (e3 | e4);
        b[5] = v;
        c5 = v;
        v = e3 ^ e4 & e0;
        b[7] = v;
        c7 = v;
        v = e4 ^ (e0 | e1);
        b[9] = v;
        c9 = v;
        e0 = rotl(a[7] ^ d7, 14);
        e1 = rotl(a[19] ^ d9, 10);
        e2 = rotl(a[20] ^ d0, 1);
        e3 = rotl(a[32] ^ d2, 22);
        e4 = rotl(a[44] ^ d4, 30);
        v = e0 ^ e1 & e2;
        b[11] = v;
        c1 ^= v;
        v = e1 ^ (e2 | e3);
        b[13] = v;
        c3 ^= v;
        v = e2 ^ (~e3 | e4);
        b[15] = v;
        c5 ^= v;
        v = e3 ^ e4 & e0;
        b[17] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[19] = v;
        c9 ^= v;
        e0 = a[2] ^ d2;
        e1 = rotl(a[15] ^ d5, 3);
        e2 = rotl(a[26] ^ d6, 12);
        e3 = rotl(a[39] ^ d9, 4);
        e4 = rotl(a[41] ^ d1, 9);
        v = e0 ^ e1 & e2;
        b[21] = v;
        c1 ^= v;
        v = e1 ^ (e2 | e3);
        b[23] = v;
        c3 ^= v;
        v = e2 ^ e3 & e4;
        b[25] = v;
        c5 ^= v;
        v = e3 ^ (e4 | ~e0);
        b[27] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[29] = v;
        c9 ^= v;
        e0 = rotl(a[8] ^ d8, 13);
        e1 = rotl(a[11] ^ d1, 18);
        e2 = rotl(a[23] ^ d3, 5);
        e3 = rotl(a[34] ^ d4, 7);
        e4 = rotl(a[47] ^ d7, 28);
        v = e0 ^ (e1 | e2);
        b[31] = v;
        c1 ^= v;
        v = e1 ^ e2 & ~e3;
        b[33] = v;
        c3 ^= v;
        v = e2 ^ e3 & e4;
        b[35] = v;
        c5 ^= v;
        v = e3 ^ (e4 | e0);
        b[37] = v;
        c7 ^= v;
        v = e4 ^ e0 & e1;
        b[39] = v;
        c9 ^= v;
        e0 = rotl(a[5] ^ d5, 31);
        e1 = rotl(a[16] ^ d6, 27);
        e2 = rotl(a[28] ^ d8, 19);
        e3 = rotl(a[30] ^ d0, 20);
        e4 = rotl(a[43] ^ d3, 1);
        v = e0 ^ e1 & e2;
        b[41] = v;
        c1 ^= v;
        v = e1 ^ (e2 | ~e3);
        b[43] = v;
        c3 ^= v;
        v = e2 ^ (e3 | e4);
        b[45] = v;
        c5 ^= v;
        v = e3 ^ e4 & e0;
        b[47] = v;
        c7 ^= v;
        v = e4 ^ (e0 | e1);
        b[49] = v;
        c9 ^= v;
      }
    }
  }
  function unshuffle32(x) {
    let t2 = (x ^ x >>> 1) & 572662306;
    x ^= t2 ^ t2 << 1;
    t2 = (x ^ x >>> 2) & 202116108;
    x ^= t2 ^ t2 << 2;
    t2 = (x ^ x >>> 4) & 15728880;
    x ^= t2 ^ t2 << 4;
    t2 = (x ^ x >>> 8) & 65280;
    return x ^ t2 ^ t2 << 8;
  }
  function shuffle32(x) {
    let t2 = (x ^ x >>> 8) & 65280;
    x ^= t2 ^ t2 << 8;
    t2 = (x ^ x >>> 4) & 15728880;
    x ^= t2 ^ t2 << 4;
    t2 = (x ^ x >>> 2) & 202116108;
    x ^= t2 ^ t2 << 2;
    t2 = (x ^ x >>> 1) & 572662306;
    return x ^ t2 ^ t2 << 1;
  }
  function toBI(s, words) {
    for (let i = 0; i < words; i += 2) {
      const lo = unshuffle32(s[i]);
      const hi = unshuffle32(s[i + 1]);
      s[i] = lo & 65535 | hi << 16;
      s[i + 1] = lo >>> 16 | hi & 4294901760;
    }
  }
  function fromBI(s, words) {
    for (let i = 0; i < words; i += 2) {
      const ev = s[i];
      const od = s[i + 1];
      s[i] = shuffle32(ev & 65535 | od << 16);
      s[i + 1] = shuffle32(ev >>> 16 | od & 4294901760);
    }
  }
  function flipLC(s) {
    s[2] = ~s[2];
    s[3] = ~s[3];
    s[14] = ~s[14];
    s[15] = ~s[15];
    s[16] = ~s[16];
    s[17] = ~s[17];
    s[28] = ~s[28];
    s[29] = ~s[29];
    s[34] = ~s[34];
    s[35] = ~s[35];
    s[44] = ~s[44];
    s[45] = ~s[45];
  }
  var SHA3_SCRATCH = /* @__PURE__ */ new Int32Array(50);
  function wipeScratch() {
    for (let i = 0; i < 50; i++) SHA3_SCRATCH[i] = 0;
  }
  function keccakP1600(s, rounds) {
    toBI(s, 50);
    flipLC(s);
    _keccakP1600BI(s, SHA3_SCRATCH, rounds);
    flipLC(s);
    fromBI(s, 50);
    wipeScratch();
  }
  function absorbBlocksBI(s, data, offset, blocks, rateWords, rounds) {
    toBI(s, 50);
    flipLC(s);
    for (let b = 0; b < blocks; b++, offset += rateWords) {
      for (let i = 0; i < rateWords; i += 2) {
        const lo = unshuffle32(data[offset + i]);
        const hi = unshuffle32(data[offset + i + 1]);
        s[i] ^= lo & 65535 | hi << 16;
        s[i + 1] ^= lo >>> 16 | hi & 4294901760;
      }
      _keccakP1600BI(s, SHA3_SCRATCH, rounds);
    }
    flipLC(s);
    fromBI(s, 50);
    wipeScratch();
  }
  var setBytes = Uint8Array.prototype.set;
  function keccakOneShotCore(input, len, suffix, blockLen, outputLen, state, state32, stateI32) {
    for (let i = 0; i < len; i++) state[i] = input[i];
    state[len] ^= suffix;
    const inWords = (len >>> 3) + 1 << 1;
    const lastInTail = len >= blockLen - 8;
    if (lastInTail) state[blockLen - 1] ^= 128;
    swap32IfBE(state32);
    toBI(stateI32, inWords);
    if (!lastInTail) stateI32[(blockLen >>> 2) - 1] = -2147483648;
    flipLC(stateI32);
    _keccakP1600BI(stateI32, SHA3_SCRATCH, 24);
    flipLC(stateI32);
    fromBI(stateI32, outputLen + 7 >>> 3 << 1);
    swap32IfBE(state32);
    wipeScratch();
    const out = new Uint8Array(outputLen);
    for (let i = 0; i < outputLen; i++) out[i] = state[i];
    return out;
  }
  var KeccakFixed = class _KeccakFixed {
    state;
    pos = 0;
    posOut = 0;
    finished = false;
    state32;
    stateI32;
    destroyed = false;
    blockLen;
    suffix;
    outputLen;
    canXOF = false;
    constructor(blockLen, suffix, outputLen) {
      this.blockLen = blockLen;
      this.suffix = suffix;
      this.outputLen = outputLen;
      const buffer = new ArrayBuffer(200);
      this.state = new Uint8Array(buffer);
      this.state32 = new Uint32Array(buffer);
      this.stateI32 = new Int32Array(buffer);
    }
    clone() {
      return this._cloneInto();
    }
    keccak() {
      const { state32 } = this;
      swap32IfBE(state32);
      keccakP1600(this.stateI32, 24);
      swap32IfBE(state32);
      this.posOut = 0;
      this.pos = 0;
    }
    update(data) {
      aexists(this);
      abytes(data);
      const { blockLen, state, stateI32 } = this;
      const len = data.length;
      const blockLen32 = blockLen >>> 2;
      const dataI32 = data.byteOffset % 4 === 0 && len >= blockLen ? _i32(data) : void 0;
      for (let pos = 0; pos < len; ) {
        if (dataI32 !== void 0 && this.pos === 0 && pos % 4 === 0 && len - pos >= blockLen) {
          const blocks = Math.floor((len - pos) / blockLen);
          if (isLE && blocks >= 2) {
            absorbBlocksBI(stateI32, dataI32, pos / 4, blocks, blockLen32, 24);
            pos += blocks * blockLen;
            this.posOut = 0;
            continue;
          }
          for (let i = 0, o = pos / 4; i < blockLen32; i++) stateI32[i] ^= dataI32[o + i];
          pos += blockLen;
          this.keccak();
          continue;
        }
        const take = Math.min(blockLen - this.pos, len - pos);
        for (let i = 0; i < take; i++) state[this.pos++] ^= data[pos++];
        if (this.pos === blockLen) this.keccak();
      }
      return this;
    }
    digestInto(out) {
      aexists(this);
      aoutput(out, this);
      this.finished = true;
      const { state, suffix, pos, blockLen, outputLen } = this;
      state[pos] ^= suffix;
      state[blockLen - 1] ^= 128;
      this.keccak();
      for (let i = 0; i < outputLen; i++) out[i] = state[i];
      this.destroy();
    }
    digest() {
      aexists(this);
      const out = new Uint8Array(this.outputLen);
      this.digestInto(out);
      return out;
    }
    destroy() {
      this.destroyed = true;
      this.state.fill(0);
    }
    _cloneInto(to) {
      const { blockLen, suffix, outputLen } = this;
      to ||= new _KeccakFixed(blockLen, suffix, outputLen);
      to.blockLen = blockLen;
      to.state32.set(this.state32);
      to.pos = this.pos;
      to.posOut = this.posOut;
      to.finished = this.finished;
      to.suffix = suffix;
      to.outputLen = outputLen;
      to.destroyed = this.destroyed;
      return to;
    }
  };
  var genKeccak = (suffix, blockLen, outputLen, info2) => {
    const stateful = _createHasher(() => new KeccakFixed(blockLen, suffix, outputLen), info2);
    const buf = new ArrayBuffer(200);
    const sharedState = new Uint8Array(buf);
    const sharedState32 = new Uint32Array(buf);
    const sharedStateI32 = new Int32Array(buf);
    let busy = false;
    const hashOneShot = (input, len) => {
      const shared = !busy;
      const b = shared ? buf : new ArrayBuffer(200);
      const state = shared ? sharedState : new Uint8Array(b);
      const state32 = shared ? sharedState32 : new Uint32Array(b);
      const stateI32 = shared ? sharedStateI32 : new Int32Array(b);
      if (shared) busy = true;
      try {
        return keccakOneShotCore(input, len, suffix, blockLen, outputLen, state, state32, stateI32);
      } finally {
        for (let i = 0; i < 50; i++) stateI32[i] = 0;
        if (shared) busy = false;
      }
    };
    return _wrapShortHash(stateful, blockLen - 1, hashOneShot);
  };
  var sha3_256 = /* @__PURE__ */ genKeccak(
    6,
    136,
    32,
    /* @__PURE__ */ oidNist(8)
  );

  // src/vendor/post-quantum/_hashes.ts
  /*! noble-post-quantum - MIT License (c) 2024 Paul Miller (paulmillr.com) */
  var KECCAK_LC_MASK = 4342146;
  function unshuffle322(x) {
    let t2 = (x ^ x >>> 1) & 572662306;
    x ^= t2 ^ t2 << 1;
    t2 = (x ^ x >>> 2) & 202116108;
    x ^= t2 ^ t2 << 2;
    t2 = (x ^ x >>> 4) & 15728880;
    x ^= t2 ^ t2 << 4;
    t2 = (x ^ x >>> 8) & 65280;
    return x ^ t2 ^ t2 << 8;
  }
  function shuffle322(x) {
    let t2 = (x ^ x >>> 8) & 65280;
    x ^= t2 ^ t2 << 8;
    t2 = (x ^ x >>> 4) & 15728880;
    x ^= t2 ^ t2 << 4;
    t2 = (x ^ x >>> 2) & 202116108;
    x ^= t2 ^ t2 << 2;
    t2 = (x ^ x >>> 1) & 572662306;
    return x ^ t2 ^ t2 << 1;
  }
  function initLCState(s) {
    s.fill(0);
    s[2] = -1;
    s[3] = -1;
    s[14] = -1;
    s[15] = -1;
    s[16] = -1;
    s[17] = -1;
    s[28] = -1;
    s[29] = -1;
    s[34] = -1;
    s[35] = -1;
    s[44] = -1;
    s[45] = -1;
  }
  function xorBytesBI(s, dstWord, src, srcOff, lanes) {
    for (let i = 0; i < lanes; i++, dstWord += 2, srcOff += 8) {
      const lo = unshuffle322(
        src[srcOff] | src[srcOff + 1] << 8 | src[srcOff + 2] << 16 | src[srcOff + 3] << 24
      );
      const hi = unshuffle322(
        src[srcOff + 4] | src[srcOff + 5] << 8 | src[srcOff + 6] << 16 | src[srcOff + 7] << 24
      );
      s[dstWord] ^= lo & 65535 | hi << 16;
      s[dstWord + 1] ^= lo >>> 16 | hi & 4294901760;
    }
  }
  function writeBILane(dst, dstOff, ev, od) {
    const lo = shuffle322(ev & 65535 | od << 16);
    const hi = shuffle322(ev >>> 16 | od & 4294901760);
    dst[dstOff] = lo;
    dst[dstOff + 1] = lo >>> 8;
    dst[dstOff + 2] = lo >>> 16;
    dst[dstOff + 3] = lo >>> 24;
    dst[dstOff + 4] = hi;
    dst[dstOff + 5] = hi >>> 8;
    dst[dstOff + 6] = hi >>> 16;
    dst[dstOff + 7] = hi >>> 24;
  }
  function writeBIState(dst, dstOff, s, nLanes) {
    writeBILane(dst, dstOff, s[0], s[1]);
    writeBILane(dst, dstOff + 8, ~s[2], ~s[3]);
    if (nLanes >= 3) writeBILane(dst, dstOff + 16, s[4], s[5]);
    if (nLanes === 4) writeBILane(dst, dstOff + 24, s[6], s[7]);
  }
  function unpackBILanes(dst, dstOff, s, lanes) {
    for (let lane = 0; lane < lanes; lane++) {
      const m = KECCAK_LC_MASK >>> lane & 1 ? -1 : 0;
      writeBILane(dst, dstOff + (lane << 3), s[lane << 1] ^ m, s[(lane << 1) + 1] ^ m);
    }
  }
  function keccakAbsorbBI(s, t2, buf, rate, ds, in1, in2 = null, in3 = null) {
    const rateLanes = rate >>> 3;
    initLCState(s);
    let pos = 0;
    const absorb = (src) => {
      let off = 0;
      const len = src.length;
      if (pos > 0) {
        const need = rate - pos;
        if (len < need) {
          buf.set(src, pos);
          pos += len;
          return;
        }
        buf.set(src.subarray(0, need), pos);
        xorBytesBI(s, 0, buf, 0, rateLanes);
        _keccakP1600BI(s, t2);
        off = need;
        pos = 0;
      }
      while (off + rate <= len) {
        xorBytesBI(s, 0, src, off, rateLanes);
        _keccakP1600BI(s, t2);
        off += rate;
      }
      if (off < len) {
        buf.set(src.subarray(off), 0);
        pos = len - off;
      }
    };
    absorb(in1);
    if (in2 !== null) absorb(in2);
    if (in3 !== null) absorb(in3);
    const tailLanes = pos + 8 >>> 3;
    buf.fill(0, pos, tailLanes << 3);
    buf[pos] = pos === rate - 1 ? ds | 128 : ds;
    xorBytesBI(s, 0, buf, 0, tailLanes);
    if (pos < rate - 1) s[(rateLanes << 1) - 1] ^= 2147483648 | 0;
    _keccakP1600BI(s, t2);
  }
  function keccakSqueezeBytesBI(s, t2, rateLanes, out) {
    let pos = 0;
    const len = out.length;
    while (pos < len) {
      if (pos > 0) _keccakP1600BI(s, t2);
      for (let lane = 0; lane < rateLanes && pos < len; lane++) {
        const m = KECCAK_LC_MASK >>> lane & 1 ? -1 : 0;
        const ev = s[lane << 1] ^ m;
        const od = s[(lane << 1) + 1] ^ m;
        if (len - pos >= 8) {
          writeBILane(out, pos, ev, od);
          pos += 8;
        } else {
          const lo = shuffle322(ev & 65535 | od << 16);
          const hi = shuffle322(ev >>> 16 | od & 4294901760);
          for (let b = 0; pos < len; b++, pos++) {
            out[pos] = b < 4 ? lo >>> (b << 3) : hi >>> (b - 4 << 3);
          }
        }
      }
    }
  }

  // src/vendor/post-quantum/utils.ts
  /*! noble-post-quantum - MIT License (c) 2024 Paul Miller (paulmillr.com) */
  var abytesDoc = abytes;
  var randomBytes2 = randomBytes;
  function aobject(value, title = "object") {
    if (value === null || typeof value !== "object" || Array.isArray(value) || Object.prototype.toString.call(value) !== "[object Object]")
      throw new TypeError(
        title === "object" ? "expected valid options object" : `"${title}" expected object, got type=${typeof value}`
      );
    return value;
  }
  function equalBytes(a, b) {
    a = abytes(a);
    b = abytes(b);
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
    return diff === 0;
  }
  function copyBytes(bytes) {
    return new Uint8Array(abytes(bytes));
  }
  function validateOpts(opts) {
    if (isBytes(opts)) throw new TypeError('"opts" expected object, got Uint8Array');
    if (ArrayBuffer.isView(opts)) throw new TypeError('"opts" expected object, got ArrayBuffer view');
    aobject(opts, "opts");
  }
  var hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function getOwnOption(opts, key) {
    if (hasOwn(opts, key)) return opts[key];
    if (!(key in opts)) return void 0;
    for (let p = Object.getPrototypeOf(opts); p !== null; p = Object.getPrototypeOf(p)) {
      if (!hasOwn(p, key)) continue;
      if (p === Object.prototype) return void 0;
      throw new TypeError(`"${key}" option must be an own property`);
    }
    return void 0;
  }
  var VER_OPT_KEYS = /* @__PURE__ */ Object.freeze([
    "context"
  ]);
  var SIG_OPT_KEYS = /* @__PURE__ */ Object.freeze([
    "context",
    "extraEntropy"
  ]);
  function checkOptKeys(opts, allowed) {
    validateOpts(opts);
    for (const k of Object.keys(opts)) {
      if (allowed.includes(k)) continue;
      if (opts[k] === void 0) continue;
      throw new TypeError(
        'unexpected option "' + String(k) + '"; expected one of: ' + allowed.join(", ")
      );
    }
    const normalized = /* @__PURE__ */ Object.create(null);
    for (const k of allowed) {
      const v = getOwnOption(opts, k);
      if (v !== void 0) normalized[k] = v;
    }
    return Object.freeze(normalized);
  }
  function validateVerOpts(opts, allowed = VER_OPT_KEYS) {
    const normalized = checkOptKeys(opts, allowed);
    if (normalized.context !== void 0) abytes(normalized.context, void 0, "opts.context");
    return normalized;
  }
  function validateSigOpts(opts, allowed = SIG_OPT_KEYS) {
    const normalized = checkOptKeys(opts, allowed);
    if (normalized.context !== void 0) abytes(normalized.context, void 0, "opts.context");
    if (normalized.extraEntropy !== false && normalized.extraEntropy !== void 0)
      abytes(normalized.extraEntropy, void 0, "opts.extraEntropy");
    return normalized;
  }
  function cleanBytes(...list) {
    for (const t2 of list) {
      if (Array.isArray(t2)) for (const b of t2) b.fill(0);
      else if (t2) t2.fill(0);
    }
  }
  var EMPTY = /* @__PURE__ */ Uint8Array.of();
  function getMessage(msg, ctx = EMPTY) {
    abytes(msg, void 0, "msg");
    abytes(ctx, void 0, "ctx");
    if (ctx.length > 255) throw new RangeError("context should be 255 bytes or less");
    return concatBytes(new Uint8Array([0, ctx.length]), ctx, msg);
  }
  var oidNistP = /* @__PURE__ */ Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2]);
  var XOF_OID_OUTPUT_LEN = /* @__PURE__ */ (() => ({
    "060960864801650304020b": 32,
    // id-shake128, SHAKE128(M, 256)
    "060960864801650304020c": 64
    // id-shake256, SHAKE256(M, 512)
  }))();
  function checkHash(hash2, requiredStrength = 0) {
    if (typeof hash2 !== "function" || typeof hash2.create !== "function")
      throw new TypeError('"hash" expected hash function, got type=' + typeof hash2);
    ahash(hash2);
    anumber(requiredStrength, "requiredStrength");
    const oid = hash2.oid;
    abytes(oid, void 0, "hash.oid");
    if (!equalBytes(oid.subarray(0, 10), oidNistP))
      throw new Error('"hash.oid" is invalid: expected NIST hash');
    const xofLen = XOF_OID_OUTPUT_LEN[bytesToHex(oid)];
    if (xofLen !== void 0 && hash2.outputLen !== xofLen) {
      throw new Error(
        "Pre-hash XOF output length must be " + xofLen + " bytes for this OID, got: " + hash2.outputLen
      );
    }
    const collisionResistance = hash2.outputLen * 8 / 2;
    if (requiredStrength > collisionResistance) {
      throw new Error(
        "Pre-hash security strength too low: " + collisionResistance + ", required: " + requiredStrength
      );
    }
  }
  function getMessagePrehash(hash2, msg, ctx = EMPTY) {
    checkHash(hash2);
    abytes(msg, void 0, "msg");
    abytes(ctx, void 0, "ctx");
    if (ctx.length > 255) throw new RangeError("context should be 255 bytes or less");
    const { outputLen, oid } = hash2;
    const hashed = abytes(hash2(msg), outputLen, "hash(msg)");
    return concatBytes(new Uint8Array([1, ctx.length]), ctx, oid, hashed);
  }

  // src/vendor/post-quantum/ml-dsa.ts
  /*! noble-post-quantum - MIT License (c) 2024 Paul Miller (paulmillr.com) */
  var INTERNAL_SIG_OPT_KEYS = /* @__PURE__ */ Object.freeze([
    "extraEntropy",
    "externalMu"
  ]);
  var INTERNAL_VER_OPT_KEYS = /* @__PURE__ */ Object.freeze(["externalMu"]);
  function validateInternalOpts(opts, allowed) {
    const normalized = checkOptKeys(opts, allowed);
    if (normalized.externalMu !== void 0) abool(normalized.externalMu, "opts.externalMu");
    return normalized;
  }
  var N = 256;
  var Q = 8380417;
  var Q_HALF = 4190208;
  var ROOT_OF_UNITY = 1753;
  var F = 8347681;
  var F_S = -32736;
  var D = 13;
  var T0_BIAS = 4096;
  var GAMMA1_17 = 131072;
  var GAMMA1_19 = 524288;
  var GAMMA2_1 = Math.floor((Q - 1) / 88) | 0;
  var GAMMA2_2 = Math.floor((Q - 1) / 32) | 0;
  var PARAMS = /* @__PURE__ */ (() => Object.freeze({
    2: Object.freeze({
      K: 4,
      L: 4,
      D,
      GAMMA1: 2 ** 17,
      GAMMA2: GAMMA2_1,
      TAU: 39,
      ETA: 2,
      OMEGA: 80
    }),
    3: Object.freeze({
      K: 6,
      L: 5,
      D,
      GAMMA1: 2 ** 19,
      GAMMA2: GAMMA2_2,
      TAU: 49,
      ETA: 4,
      OMEGA: 55
    }),
    5: Object.freeze({
      K: 8,
      L: 7,
      D,
      GAMMA1: 2 ** 19,
      GAMMA2: GAMMA2_2,
      TAU: 60,
      ETA: 2,
      OMEGA: 75
    })
  }))();
  var NTT_TABLES = /* @__PURE__ */ (() => {
    const pows = new Int32Array(N);
    pows[0] = 1;
    for (let i = 1; i < N; i++) pows[i] = pows[i - 1] * ROOT_OF_UNITY % Q;
    const zetasS = new Int32Array(N);
    const zetasF = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      let brv = 0;
      for (let b = 0, x = i; b < 8; b++, x >>= 1) brv = brv << 1 | x & 1;
      const z = pows[brv];
      const zs = z > Q_HALF ? z - Q : z;
      zetasS[i] = zs;
      zetasF[i] = zs / Q;
    }
    const z1Raw = pows[128];
    const z1fRaw = z1Raw * F % Q;
    const z1fS = z1fRaw > Q_HALF ? z1fRaw - Q : z1fRaw;
    return { zetasS, zetasF, z1fS, z1fF: z1fS / Q, invQ: 1 / Q, fF: F_S / Q };
  })();
  function nttForward(a, off) {
    const { zetasS, zetasF } = NTT_TABLES;
    let k = 0;
    for (let len = 128; len >= 2; len >>= 2) {
      const half = len >> 1, step = len << 1;
      for (let start = 0; start < N; start += step) {
        const z0 = zetasS[++k], z0F = zetasF[k], k1 = k << 1;
        const z1 = zetasS[k1], z1F = zetasF[k1], z2 = zetasS[k1 + 1], z2F = zetasF[k1 + 1];
        for (let j = off + start, end = off + start + half; j < end; j++) {
          const j1 = j + half, j2 = j + len, j3 = j2 + half;
          const x0 = a[j], x1 = a[j1], x2 = a[j2], x3 = a[j3];
          const t2 = Math.imul(x2, z0) - Math.imul(x2 * z0F | 0, Q) | 0;
          const t3 = Math.imul(x3, z0) - Math.imul(x3 * z0F | 0, Q) | 0;
          const y0 = x0 + t2 | 0, y2 = x0 - t2 | 0, y1 = x1 + t3 | 0, y3 = x1 - t3 | 0;
          const u1 = Math.imul(y1, z1) - Math.imul(y1 * z1F | 0, Q) | 0;
          const u3 = Math.imul(y3, z2) - Math.imul(y3 * z2F | 0, Q) | 0;
          a[j] = y0 + u1 | 0;
          a[j1] = y0 - u1 | 0;
          a[j2] = y2 + u3 | 0;
          a[j3] = y2 - u3 | 0;
        }
      }
      k += N / len;
    }
  }
  function nttInverse(a, off) {
    const { zetasS, zetasF, z1fS, z1fF, fF } = NTT_TABLES;
    for (let len = 1; len < 64; len <<= 2) {
      const dbl = len << 1, step = len << 2;
      for (let start = 0, kp = 128 / len - 1; start < N; start += step, kp--) {
        const kR = kp << 1, kL = kR + 1;
        const zL2 = zetasS[kL], zLF2 = zetasF[kL], zR2 = zetasS[kR], zRF2 = zetasF[kR];
        const zP = zetasS[kp], zPF = zetasF[kp];
        for (let j = off + start, end = off + start + len; j < end; j++) {
          const j1 = j + len, j2 = j + dbl, j3 = j2 + len;
          const x0 = a[j], x1 = a[j1], x2 = a[j2], x3 = a[j3];
          const y0 = x0 + x1 | 0, d0 = x1 - x0 | 0;
          const y1 = Math.imul(d0, zL2) - Math.imul(d0 * zLF2 | 0, Q) | 0;
          const y2 = x2 + x3 | 0, d1 = x3 - x2 | 0;
          const y3 = Math.imul(d1, zR2) - Math.imul(d1 * zRF2 | 0, Q) | 0;
          a[j] = y0 + y2 | 0;
          const d2 = y2 - y0 | 0;
          a[j2] = Math.imul(d2, zP) - Math.imul(d2 * zPF | 0, Q) | 0;
          a[j1] = y1 + y3 | 0;
          const d3 = y3 - y1 | 0;
          a[j3] = Math.imul(d3, zP) - Math.imul(d3 * zPF | 0, Q) | 0;
        }
      }
    }
    const zL = zetasS[3], zLF = zetasF[3], zR = zetasS[2], zRF = zetasF[2];
    for (let j = off, end = off + 64; j < end; j++) {
      const j1 = j + 64, j2 = j + 128, j3 = j + 192;
      const x0 = a[j], x1 = a[j1], x2 = a[j2], x3 = a[j3];
      const y0 = x0 + x1 | 0, d0 = x1 - x0 | 0;
      const y1 = Math.imul(d0, zL) - Math.imul(d0 * zLF | 0, Q) | 0;
      const y2 = x2 + x3 | 0, d1 = x3 - x2 | 0;
      const y3 = Math.imul(d1, zR) - Math.imul(d1 * zRF | 0, Q) | 0;
      const s0 = y0 + y2 | 0, d2 = y2 - y0 | 0;
      a[j] = Math.imul(s0, F_S) - Math.imul(s0 * fF | 0, Q) | 0;
      a[j2] = Math.imul(d2, z1fS) - Math.imul(d2 * z1fF | 0, Q) | 0;
      const s1 = y1 + y3 | 0, d3 = y3 - y1 | 0;
      a[j1] = Math.imul(s1, F_S) - Math.imul(s1 * fF | 0, Q) | 0;
      a[j3] = Math.imul(d3, z1fS) - Math.imul(d3 * z1fF | 0, Q) | 0;
    }
  }
  function mulNTTInto(dst, a, aOff, b) {
    const { invQ } = NTT_TABLES;
    for (let i = 0; i < N; i++) {
      const ai = a[aOff + i];
      const bi = b[i];
      const q = ai * bi * invQ | 0;
      dst[i] = Math.imul(ai, bi) - Math.imul(q, Q) | 0;
    }
  }
  function polyChknormCentered(p, off, B) {
    let bad = 0;
    for (let i = off; i < off + N; i++) {
      const v = p[i];
      const m = v >> 31;
      const abs = (v ^ m) - m;
      bad |= B - 1 - abs >> 31;
    }
    return bad !== 0;
  }
  function centerQ(v) {
    v = v + (v >> 31 & Q) | 0;
    return v - (Q_HALF - v >> 31 & Q) | 0;
  }
  function power2RoundInto(t1, t0, t2, s2, s2Off) {
    for (let c = 0; c < N; c++) {
      let v = t2[c] + s2[s2Off + c] | 0;
      v = v + (v >> 31 & Q) | 0;
      v = v + (v >> 31 & Q) | 0;
      v = v - (Q - 1 - v >> 31 & Q) | 0;
      const r1 = v + 4095 >> D;
      t1[c] = r1;
      t0[c] = v - (r1 << D);
    }
  }
  function packT1(out, outOff, p) {
    for (let i = 0; i < 64; i++) {
      const j = i << 2, o = outOff + i * 5;
      const t0 = p[j], t1 = p[j + 1], t2 = p[j + 2], t3 = p[j + 3];
      out[o] = t0;
      out[o + 1] = t0 >> 8 | t1 << 2;
      out[o + 2] = t1 >> 6 | t2 << 4;
      out[o + 3] = t2 >> 4 | t3 << 6;
      out[o + 4] = t3 >> 2;
    }
  }
  function unpackT1(out, src, srcOff) {
    for (let i = 0; i < 64; i++) {
      const j = i << 2, o = srcOff + i * 5;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2], b3 = src[o + 3], b4 = src[o + 4];
      out[j] = b0 | (b1 & 3) << 8;
      out[j + 1] = b1 >> 2 | (b2 & 15) << 6;
      out[j + 2] = b2 >> 4 | (b3 & 63) << 4;
      out[j + 3] = b3 >> 6 | b4 << 2;
    }
  }
  function packT0(out, outOff, p) {
    for (let i = 0; i < 32; i++) {
      const j = i << 3, o = outOff + i * 13;
      const t0 = T0_BIAS - p[j], t1 = T0_BIAS - p[j + 1], t2 = T0_BIAS - p[j + 2], t3 = T0_BIAS - p[j + 3], t4 = T0_BIAS - p[j + 4], t5 = T0_BIAS - p[j + 5], t6 = T0_BIAS - p[j + 6], t7 = T0_BIAS - p[j + 7];
      out[o] = t0;
      out[o + 1] = t0 >> 8 | t1 << 5;
      out[o + 2] = t1 >> 3;
      out[o + 3] = t1 >> 11 | t2 << 2;
      out[o + 4] = t2 >> 6 | t3 << 7;
      out[o + 5] = t3 >> 1;
      out[o + 6] = t3 >> 9 | t4 << 4;
      out[o + 7] = t4 >> 4;
      out[o + 8] = t4 >> 12 | t5 << 1;
      out[o + 9] = t5 >> 7 | t6 << 6;
      out[o + 10] = t6 >> 2;
      out[o + 11] = t6 >> 10 | t7 << 3;
      out[o + 12] = t7 >> 5;
    }
  }
  function unpackT0(out, outOff, src, srcOff) {
    for (let i = 0; i < 32; i++) {
      const j = outOff + (i << 3), o = srcOff + i * 13;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2], b3 = src[o + 3], b4 = src[o + 4], b5 = src[o + 5], b6 = src[o + 6], b7 = src[o + 7], b8 = src[o + 8], b9 = src[o + 9], b10 = src[o + 10], b11 = src[o + 11], b12 = src[o + 12];
      out[j] = T0_BIAS - (b0 | (b1 & 31) << 8);
      out[j + 1] = T0_BIAS - (b1 >> 5 | b2 << 3 | (b3 & 3) << 11);
      out[j + 2] = T0_BIAS - (b3 >> 2 | (b4 & 127) << 6);
      out[j + 3] = T0_BIAS - (b4 >> 7 | b5 << 1 | (b6 & 15) << 9);
      out[j + 4] = T0_BIAS - (b6 >> 4 | b7 << 4 | (b8 & 1) << 12);
      out[j + 5] = T0_BIAS - (b8 >> 1 | (b9 & 63) << 7);
      out[j + 6] = T0_BIAS - (b9 >> 6 | b10 << 2 | (b11 & 7) << 10);
      out[j + 7] = T0_BIAS - (b11 >> 3 | b12 << 5);
    }
  }
  function packEta2(out, outOff, p, pOff) {
    for (let i = 0; i < 32; i++) {
      const j = pOff + (i << 3), o = outOff + i * 3;
      const t0 = 2 - p[j], t1 = 2 - p[j + 1], t2 = 2 - p[j + 2], t3 = 2 - p[j + 3], t4 = 2 - p[j + 4], t5 = 2 - p[j + 5], t6 = 2 - p[j + 6], t7 = 2 - p[j + 7];
      out[o] = t0 | t1 << 3 | t2 << 6;
      out[o + 1] = t2 >> 2 | t3 << 1 | t4 << 4 | t5 << 7;
      out[o + 2] = t5 >> 1 | t6 << 2 | t7 << 5;
    }
  }
  function unpackEta2(out, outOff, src, srcOff) {
    for (let i = 0; i < 32; i++) {
      const j = outOff + (i << 3), o = srcOff + i * 3;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2];
      const t0 = b0 & 7, t1 = b0 >> 3 & 7, t2 = b0 >> 6 | (b1 & 1) << 2, t3 = b1 >> 1 & 7, t4 = b1 >> 4 & 7, t5 = b1 >> 7 | (b2 & 3) << 1, t6 = b2 >> 2 & 7, t7 = b2 >> 5;
      if ((t0 | t1 | t2 | t3 | t4 | t5 | t6 | t7) > 4 && (t0 > 4 || t1 > 4 || t2 > 4 || t3 > 4 || t4 > 4 || t5 > 4 || t6 > 4 || t7 > 4)) throw new Error("malformed key s1/s2 outside of ETA range [-2, 2]");
      out[j] = 2 - t0;
      out[j + 1] = 2 - t1;
      out[j + 2] = 2 - t2;
      out[j + 3] = 2 - t3;
      out[j + 4] = 2 - t4;
      out[j + 5] = 2 - t5;
      out[j + 6] = 2 - t6;
      out[j + 7] = 2 - t7;
    }
  }
  function packZ20(out, outOff, p, pOff) {
    for (let i = 0; i < 128; i++) {
      const j = pOff + (i << 1), o = outOff + i * 5;
      const t0 = GAMMA1_19 - p[j], t1 = GAMMA1_19 - p[j + 1];
      out[o] = t0;
      out[o + 1] = t0 >> 8;
      out[o + 2] = t0 >> 16 | t1 << 4;
      out[o + 3] = t1 >> 4;
      out[o + 4] = t1 >> 12;
    }
  }
  function unpackZ20(out, outOff, src, srcOff) {
    for (let i = 0; i < 128; i++) {
      const j = outOff + (i << 1), o = srcOff + i * 5;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2], b3 = src[o + 3], b4 = src[o + 4];
      out[j] = GAMMA1_19 - (b0 | b1 << 8 | (b2 & 15) << 16);
      out[j + 1] = GAMMA1_19 - (b2 >> 4 | b3 << 4 | b4 << 12);
    }
  }
  function newSponge() {
    return {
      s: new Int32Array(50),
      t: new Int32Array(50),
      tpl: new Int32Array(50),
      buf: new Uint8Array(136)
    };
  }
  function cleanSponge(sp) {
    cleanBytes(sp.s, sp.t, sp.tpl, sp.buf);
  }
  function shake256Fixed(sp, in1, in2, in3, out) {
    keccakAbsorbBI(sp.s, sp.t, sp.buf, 136, 31, in1, in2, in3);
    keccakSqueezeBytesBI(sp.s, sp.t, 17, out);
  }
  function initRhoTpl(tpl, rho) {
    initLCState(tpl);
    xorBytesBI(tpl, 0, rho, 0, 4);
    tpl[41] ^= 2147483648 | 0;
  }
  function initRhoPrimeTpl(tpl, rhoPrime) {
    initLCState(tpl);
    xorBytesBI(tpl, 0, rhoPrime, 0, 8);
    tpl[33] ^= 2147483648 | 0;
  }
  function expandPolyA(sp, tpl, j, i, out, outOff) {
    const { s, t: t2 } = sp;
    s.set(tpl);
    const lo4 = unshuffle322(j | i << 8 | 2031616);
    s[8] ^= lo4 & 65535;
    s[9] ^= lo4 >>> 16;
    let cnt = 0;
    while (cnt < N) {
      _keccakP1600BI(s, t2);
      for (let lane = 0; lane < 21 && cnt < N; lane += 3) {
        const i0 = lane << 1;
        const m0 = KECCAK_LC_MASK >>> lane & 1 ? -1 : 0;
        const e0 = s[i0] ^ m0, o0 = s[i0 + 1] ^ m0;
        const w0 = shuffle322(e0 & 65535 | o0 << 16);
        const w1 = shuffle322(e0 >>> 16 | o0 & 4294901760);
        const m1 = KECCAK_LC_MASK >>> lane + 1 & 1 ? -1 : 0;
        const e1 = s[i0 + 2] ^ m1, o1 = s[i0 + 3] ^ m1;
        const w2 = shuffle322(e1 & 65535 | o1 << 16);
        const w3 = shuffle322(e1 >>> 16 | o1 & 4294901760);
        const m2 = KECCAK_LC_MASK >>> lane + 2 & 1 ? -1 : 0;
        const e2 = s[i0 + 4] ^ m2, o2 = s[i0 + 5] ^ m2;
        const w4 = shuffle322(e2 & 65535 | o2 << 16);
        const w5 = shuffle322(e2 >>> 16 | o2 & 4294901760);
        let v;
        v = w0 & 8388607;
        if (v < Q) out[outOff + cnt++] = v;
        if (cnt >= N) break;
        v = (w0 >>> 24 | w1 << 8) & 8388607;
        if (v < Q) out[outOff + cnt++] = v;
        if (cnt >= N) break;
        v = (w1 >>> 16 | w2 << 16) & 8388607;
        if (v < Q) out[outOff + cnt++] = v;
        if (cnt >= N) break;
        v = w2 >>> 8 & 8388607;
        if (v < Q) out[outOff + cnt++] = v;
        if (cnt >= N) break;
        v = w3 & 8388607;
        if (v < Q) out[outOff + cnt++] = v;
        if (cnt >= N) break;
        v = (w3 >>> 24 | w4 << 8) & 8388607;
        if (v < Q) out[outOff + cnt++] = v;
        if (cnt >= N) break;
        v = (w4 >>> 16 | w5 << 16) & 8388607;
        if (v < Q) out[outOff + cnt++] = v;
        if (cnt >= N) break;
        v = w5 >>> 8 & 8388607;
        if (v < Q) out[outOff + cnt++] = v;
      }
    }
  }
  function expandPolyAMAC(sp, tpl, j, i, acc, sHat, sOff) {
    const { s, t: t2 } = sp;
    s.set(tpl);
    const lo4 = unshuffle322(j | i << 8 | 2031616);
    s[8] ^= lo4 & 65535;
    s[9] ^= lo4 >>> 16;
    let cnt = 0;
    while (cnt < N) {
      _keccakP1600BI(s, t2);
      for (let lane = 0; lane < 21 && cnt < N; lane += 3) {
        const i0 = lane << 1;
        const m0 = KECCAK_LC_MASK >>> lane & 1 ? -1 : 0;
        const e0 = s[i0] ^ m0, o0 = s[i0 + 1] ^ m0;
        const w0 = shuffle322(e0 & 65535 | o0 << 16);
        const w1 = shuffle322(e0 >>> 16 | o0 & 4294901760);
        const m1 = KECCAK_LC_MASK >>> lane + 1 & 1 ? -1 : 0;
        const e1 = s[i0 + 2] ^ m1, o1 = s[i0 + 3] ^ m1;
        const w2 = shuffle322(e1 & 65535 | o1 << 16);
        const w3 = shuffle322(e1 >>> 16 | o1 & 4294901760);
        const m2 = KECCAK_LC_MASK >>> lane + 2 & 1 ? -1 : 0;
        const e2 = s[i0 + 4] ^ m2, o2 = s[i0 + 5] ^ m2;
        const w4 = shuffle322(e2 & 65535 | o2 << 16);
        const w5 = shuffle322(e2 >>> 16 | o2 & 4294901760);
        let v;
        v = w0 & 8388607;
        if (v < Q) {
          acc[cnt] += v * sHat[sOff + cnt];
          cnt++;
        }
        if (cnt >= N) break;
        v = (w0 >>> 24 | w1 << 8) & 8388607;
        if (v < Q) {
          acc[cnt] += v * sHat[sOff + cnt];
          cnt++;
        }
        if (cnt >= N) break;
        v = (w1 >>> 16 | w2 << 16) & 8388607;
        if (v < Q) {
          acc[cnt] += v * sHat[sOff + cnt];
          cnt++;
        }
        if (cnt >= N) break;
        v = w2 >>> 8 & 8388607;
        if (v < Q) {
          acc[cnt] += v * sHat[sOff + cnt];
          cnt++;
        }
        if (cnt >= N) break;
        v = w3 & 8388607;
        if (v < Q) {
          acc[cnt] += v * sHat[sOff + cnt];
          cnt++;
        }
        if (cnt >= N) break;
        v = (w3 >>> 24 | w4 << 8) & 8388607;
        if (v < Q) {
          acc[cnt] += v * sHat[sOff + cnt];
          cnt++;
        }
        if (cnt >= N) break;
        v = (w4 >>> 16 | w5 << 16) & 8388607;
        if (v < Q) {
          acc[cnt] += v * sHat[sOff + cnt];
          cnt++;
        }
        if (cnt >= N) break;
        v = w5 >>> 8 & 8388607;
        if (v < Q) {
          acc[cnt] += v * sHat[sOff + cnt];
          cnt++;
        }
      }
    }
  }
  function expandEta2(sp, tpl, nonce, out, outOff) {
    const { s, t: t2 } = sp;
    s.set(tpl);
    const lo8 = unshuffle322(nonce & 65535 | 2031616);
    s[16] ^= lo8 & 65535;
    s[17] ^= lo8 >>> 16;
    let cnt = 0;
    while (cnt < N) {
      _keccakP1600BI(s, t2);
      for (let lane = 0; lane < 17 && cnt < N; lane++) {
        const m = KECCAK_LC_MASK >>> lane & 1 ? -1 : 0;
        const ev = s[lane << 1] ^ m;
        const od = s[(lane << 1) + 1] ^ m;
        let w = shuffle322(ev & 65535 | od << 16);
        for (let k = 0; k < 8 && cnt < N; k++, w >>>= 4) {
          const nib = w & 15;
          if (nib < 15) out[outOff + cnt++] = 2 - (nib - (205 * nib >> 10) * 5);
        }
        if (cnt >= N) break;
        w = shuffle322(ev >>> 16 | od & 4294901760);
        for (let k = 0; k < 8 && cnt < N; k++, w >>>= 4) {
          const nib = w & 15;
          if (nib < 15) out[outOff + cnt++] = 2 - (nib - (205 * nib >> 10) * 5);
        }
      }
    }
  }
  function sampleInBall(sp, seed, tau, out) {
    out.fill(0);
    const { s, t: t2, buf } = sp;
    keccakAbsorbBI(s, t2, buf, 136, 31, seed);
    unpackBILanes(buf, 0, s, 17);
    let signsLo = (buf[0] | buf[1] << 8 | buf[2] << 16 | buf[3] << 24) >>> 0;
    let signsHi = (buf[4] | buf[5] << 8 | buf[6] << 16 | buf[7] << 24) >>> 0;
    let pos = 8;
    const start = N - tau;
    for (let i = start; i < N; i++) {
      let b;
      do {
        if (pos >= 136) {
          _keccakP1600BI(s, t2);
          unpackBILanes(buf, 0, s, 17);
          pos = 0;
        }
        b = buf[pos++];
      } while (b > i);
      out[i] = out[b];
      const bit = i - start < 32 ? signsLo & 1 : signsHi & 1;
      if (i - start < 32) signsLo >>>= 1;
      else signsHi >>>= 1;
      out[b] = 1 - (bit << 1);
    }
  }
  var ALPHA_1 = 2 * GAMMA2_1;
  var ALPHA_2 = 2 * GAMMA2_2;
  var ROUNDING_2 = /* @__PURE__ */ (() => ({
    highBitsAndPackW1(w, wOff, w1, w1Out, w1PackOff) {
      for (let c = 0; c < N; c += 2) {
        let v0 = w[wOff + c];
        v0 = v0 + (v0 >> 31 & Q) | 0;
        v0 = v0 - (Q - 1 - v0 >> 31 & Q) | 0;
        w[wOff + c] = v0;
        const h0 = Math.imul(v0 + 127 >> 7, 1025) + (1 << 21) >> 22 & 15;
        w1[wOff + c] = h0;
        let v1 = w[wOff + c + 1];
        v1 = v1 + (v1 >> 31 & Q) | 0;
        v1 = v1 - (Q - 1 - v1 >> 31 & Q) | 0;
        w[wOff + c + 1] = v1;
        const h1 = Math.imul(v1 + 127 >> 7, 1025) + (1 << 21) >> 22 & 15;
        w1[wOff + c + 1] = h1;
        w1Out[w1PackOff++] = h0 | h1 << 4;
      }
    },
    useHintAndPackW1(wApprox, hRow, w1Out, w1PackOff) {
      for (let c = 0; c < N; c += 2) {
        let v0 = wApprox[c];
        v0 = v0 + (v0 >> 31 & Q) | 0;
        v0 = v0 - (Q - 1 - v0 >> 31 & Q) | 0;
        let a10 = Math.imul(v0 + 127 >> 7, 1025) + (1 << 21) >> 22 & 15;
        if (hRow[c]) {
          let a00 = v0 - Math.imul(a10, ALPHA_2) | 0;
          a00 = a00 - (Q_HALF - a00 >> 31 & Q) | 0;
          a10 = a00 > 0 ? a10 + 1 & 15 : a10 - 1 & 15;
        }
        let v1 = wApprox[c + 1];
        v1 = v1 + (v1 >> 31 & Q) | 0;
        v1 = v1 - (Q - 1 - v1 >> 31 & Q) | 0;
        let a11 = Math.imul(v1 + 127 >> 7, 1025) + (1 << 21) >> 22 & 15;
        if (hRow[c + 1]) {
          let a01 = v1 - Math.imul(a11, ALPHA_2) | 0;
          a01 = a01 - (Q_HALF - a01 >> 31 & Q) | 0;
          a11 = a01 > 0 ? a11 + 1 & 15 : a11 - 1 & 15;
        }
        w1Out[w1PackOff++] = a10 | a11 << 4;
      }
    },
    lowBitsSubCheck(r0All, rOff, w, cs2, bound) {
      const b1 = bound - 1;
      let bad = 0;
      for (let c = 0; c < N; c++) {
        let v = w[rOff + c] - centerQ(cs2[c]) | 0;
        v = v + (v >> 31 & Q) | 0;
        v = v - (Q - 1 - v >> 31 & Q) | 0;
        const a1 = Math.imul(v + 127 >> 7, 1025) + (1 << 21) >> 22 & 15;
        let a0 = v - Math.imul(a1, ALPHA_2) | 0;
        a0 = a0 - (Q_HALF - a0 >> 31 & Q) | 0;
        bad |= b1 - a0 | b1 + a0;
        r0All[rOff + c] = a0;
      }
      return bad < 0;
    }
  }))();
  var INV_Q = 1 / Q;
  function matRowMul7(w, wOff, A, aRow, z) {
    const a0 = aRow, a1 = aRow + 256, a2 = aRow + 512, a3 = aRow + 768, a4 = aRow + 1024, a5 = aRow + 1280, a6 = aRow + 1536;
    for (let c = 0; c < N; c++) {
      const sum = A[a0 + c] * z[c] + A[a1 + c] * z[256 + c] + A[a2 + c] * z[512 + c] + A[a3 + c] * z[768 + c] + A[a4 + c] * z[1024 + c] + A[a5 + c] * z[1280 + c] + A[a6 + c] * z[1536 + c];
      w[wOff + c] = sum - (sum * INV_Q | 0) * Q | 0;
    }
  }
  function getDilithium(opts_, coders) {
    const opts = opts_;
    const { K, L, GAMMA1, GAMMA2, TAU, ETA, OMEGA } = opts;
    const { CRH_BYTES, TR_BYTES, C_TILDE_BYTES, securityLevel } = opts;
    const { packEta, unpackEta, expandEta, packZ, unpackZ, rounding, matRowMul } = coders;
    const { highBitsAndPackW1, lowBitsSubCheck, useHintAndPackW1 } = rounding;
    const BETA = TAU * ETA;
    const ETA_POLY_BYTES = ETA === 2 ? 96 : 128;
    const Z_POLY_BYTES = GAMMA1 === GAMMA1_17 ? 576 : 640;
    const W1_POLY_BYTES = GAMMA2 === GAMMA2_2 ? 128 : 192;
    const PK_LEN = 32 + K * 320;
    const SK_LEN = 32 + 32 + TR_BYTES + (L + K) * ETA_POLY_BYTES + K * 416;
    const SIG_LEN = C_TILDE_BYTES + L * Z_POLY_BYTES + OMEGA + K;
    const tailMaskLanes = Z_POLY_BYTES - 544 >>> 3;
    const expandMask = (sp, tpl, kappa, maskBuf, out, outOff) => {
      const { s, t: t2 } = sp;
      s.set(tpl);
      const lo8 = unshuffle322(kappa & 65535 | 2031616);
      s[16] ^= lo8 & 65535;
      s[17] ^= lo8 >>> 16;
      let off = 0;
      for (let b = 0; b < 5; b++) {
        _keccakP1600BI(s, t2);
        const nLanes = b < 4 ? 17 : tailMaskLanes;
        unpackBILanes(maskBuf, off, s, nLanes);
        off += nLanes << 3;
      }
      unpackZ(out, outOff, maskBuf, 0);
    };
    const signRandBytes = 32;
    const internal = Object.freeze({
      info: Object.freeze({ type: "internal-ml-dsa" }),
      lengths: Object.freeze({
        secretKey: SK_LEN,
        publicKey: PK_LEN,
        seed: 32,
        signature: SIG_LEN,
        signRand: signRandBytes
      }),
      keygen: (seed) => {
        const seedDst = new Uint8Array(32 + 2);
        const randSeed = seed === void 0;
        if (randSeed) seed = randomBytes2(32);
        abytesDoc(seed, 32, "seed");
        seedDst.set(seed);
        if (randSeed) cleanBytes(seed);
        seedDst[32] = K;
        seedDst[33] = L;
        const sp = newSponge();
        const seedExpanded = new Uint8Array(128);
        const s1 = new Int32Array(L * N);
        const s2 = new Int32Array(K * N);
        const s1Hat = new Int32Array(L * N);
        const acc = new Float64Array(N);
        const t2 = new Int32Array(N);
        const t0 = new Int32Array(N);
        const t1 = new Int32Array(N);
        try {
          shake256Fixed(sp, seedDst, null, null, seedExpanded);
          const rho = seedExpanded.subarray(0, 32);
          const rhoPrime = seedExpanded.subarray(32, 96);
          const K_ = seedExpanded.subarray(96, 128);
          initRhoPrimeTpl(sp.tpl, rhoPrime);
          for (let i = 0; i < L; i++) expandEta(sp, sp.tpl, i, s1, i * N);
          for (let i = 0; i < K; i++) expandEta(sp, sp.tpl, L + i, s2, i * N);
          s1Hat.set(s1);
          for (let i = 0; i < L; i++) nttForward(s1Hat, i * N);
          const publicKey = new Uint8Array(PK_LEN);
          publicKey.set(rho, 0);
          const secretKey = new Uint8Array(SK_LEN);
          secretKey.set(rho, 0);
          secretKey.set(K_, 32);
          let skOff = 64 + TR_BYTES;
          for (let i = 0; i < L; i++, skOff += ETA_POLY_BYTES) packEta(secretKey, skOff, s1, i * N);
          for (let i = 0; i < K; i++, skOff += ETA_POLY_BYTES) packEta(secretKey, skOff, s2, i * N);
          initRhoTpl(sp.tpl, rho);
          for (let i = 0, pkOff = 32; i < K; i++, pkOff += 320, skOff += 416) {
            acc.fill(0);
            for (let j = 0; j < L; j++) expandPolyAMAC(sp, sp.tpl, j, i, acc, s1Hat, j * N);
            for (let c = 0; c < N; c++) {
              const s = acc[c];
              t2[c] = s - (s * INV_Q | 0) * Q | 0;
            }
            nttInverse(t2, 0);
            power2RoundInto(t1, t0, t2, s2, i * N);
            packT1(publicKey, pkOff, t1);
            packT0(secretKey, skOff, t0);
          }
          shake256Fixed(sp, publicKey, null, null, secretKey.subarray(64, 64 + TR_BYTES));
          return { publicKey, secretKey };
        } finally {
          cleanSponge(sp);
          cleanBytes(seedDst, seedExpanded, s1, s2, s1Hat, t2, t0, t1, acc);
        }
      },
      getPublicKey: (secretKey) => {
        abytesDoc(secretKey, SK_LEN, "secretKey");
        const rho = secretKey.subarray(0, 32);
        const sp = newSponge();
        const s1Hat = new Int32Array(L * N);
        const s2 = new Int32Array(K * N);
        const acc = new Float64Array(N);
        const tmp = new Int32Array(N);
        const t1 = new Int32Array(N);
        try {
          let off = 64 + TR_BYTES;
          for (let i = 0; i < L; i++, off += ETA_POLY_BYTES) {
            unpackEta(s1Hat, i * N, secretKey, off);
            nttForward(s1Hat, i * N);
          }
          for (let i = 0; i < K; i++, off += ETA_POLY_BYTES) {
            unpackEta(s2, i * N, secretKey, off);
          }
          const publicKey = new Uint8Array(PK_LEN);
          publicKey.set(rho, 0);
          initRhoTpl(sp.tpl, rho);
          for (let i = 0, pkOff = 32; i < K; i++, pkOff += 320) {
            acc.fill(0);
            for (let j = 0; j < L; j++) expandPolyAMAC(sp, sp.tpl, j, i, acc, s1Hat, j * N);
            for (let c = 0; c < N; c++) {
              const s = acc[c];
              tmp[c] = s - (s * INV_Q | 0) * Q | 0;
            }
            nttInverse(tmp, 0);
            power2RoundInto(t1, tmp, tmp, s2, i * N);
            packT1(publicKey, pkOff, t1);
          }
          return publicKey;
        } finally {
          cleanSponge(sp);
          cleanBytes(s1Hat, s2, tmp, t1, acc);
        }
      },
      // NOTE: random is optional.
      sign: (msg, secretKey, opts2 = {}) => {
        opts2 = validateSigOpts(opts2, INTERNAL_SIG_OPT_KEYS);
        opts2 = validateInternalOpts(opts2, INTERNAL_SIG_OPT_KEYS);
        const { extraEntropy: random, externalMu = false } = opts2;
        if (externalMu) abytesDoc(msg, CRH_BYTES, "mu");
        else abytesDoc(msg, void 0, "msg");
        const ownRnd = random === false || random === void 0;
        const rnd = random === false ? new Uint8Array(32) : random === void 0 ? randomBytes2(signRandBytes) : random;
        abytesDoc(rnd, 32, "extraEntropy");
        const s1Hat = new Int32Array(L * N);
        const s2Hat = new Int32Array(K * N);
        const t0Hat = new Int32Array(K * N);
        try {
          abytesDoc(secretKey, SK_LEN, "secretKey");
          let off = 64 + TR_BYTES;
          for (let i = 0; i < L; i++, off += ETA_POLY_BYTES) {
            unpackEta(s1Hat, i * N, secretKey, off);
            nttForward(s1Hat, i * N);
          }
          for (let i = 0; i < K; i++, off += ETA_POLY_BYTES) {
            unpackEta(s2Hat, i * N, secretKey, off);
            nttForward(s2Hat, i * N);
          }
          for (let i = 0; i < K; i++, off += 416) {
            unpackT0(t0Hat, i * N, secretKey, off);
            nttForward(t0Hat, i * N);
          }
        } catch (error) {
          cleanBytes(s1Hat, s2Hat, t0Hat);
          if (ownRnd) cleanBytes(rnd);
          throw error;
        }
        const rho = secretKey.subarray(0, 32);
        const _K = secretKey.subarray(32, 64);
        const tr = secretKey.subarray(64, 64 + TR_BYTES);
        const sp = newSponge();
        const aLen = K * L * N;
        const lLen = L * N;
        const kLen = K * N;
        const slab = new Int32Array(aLen + 3 * lLen + 2 * kLen + 2 * N);
        let sOff = 0;
        const A = slab.subarray(sOff, sOff += aLen);
        const y = slab.subarray(sOff, sOff += lLen);
        const zNtt = slab.subarray(sOff, sOff += lLen);
        const w = slab.subarray(sOff, sOff += kLen);
        const cHat = slab.subarray(sOff, sOff += N);
        const zOut = slab.subarray(sOff, sOff += lLen);
        const tmp = slab.subarray(sOff, sOff += N);
        const r0All = slab.subarray(sOff, sOff += kLen);
        const mu = externalMu ? msg : new Uint8Array(CRH_BYTES);
        const rhoprime = new Uint8Array(CRH_BYTES);
        const maskBuf = new Uint8Array(Z_POLY_BYTES);
        const w1 = new Uint8Array(kLen);
        const cTildeIn = new Uint8Array(CRH_BYTES + K * W1_POLY_BYTES);
        const cTilde = new Uint8Array(C_TILDE_BYTES);
        const hintBuf = new Uint8Array(OMEGA + K);
        const zBound1 = GAMMA1 - BETA - 1;
        const r0Bound = GAMMA2 - BETA;
        const gamma2_1 = GAMMA2 - 1;
        try {
          initRhoTpl(sp.tpl, rho);
          for (let i = 0; i < K; i++) {
            for (let j = 0; j < L; j++) expandPolyA(sp, sp.tpl, j, i, A, (i * L + j) * N);
          }
          if (!externalMu) shake256Fixed(sp, tr, msg, null, mu);
          shake256Fixed(sp, _K, rnd, mu, rhoprime);
          if (ownRnd) cleanBytes(rnd);
          cTildeIn.set(mu, 0);
          initRhoPrimeTpl(sp.tpl, rhoprime);
          main_loop: for (let kappa = 0; ; ) {
            for (let i = 0; i < L; i++, kappa++) {
              expandMask(sp, sp.tpl, kappa, maskBuf, y, i * N);
            }
            zNtt.set(y);
            for (let i = 0; i < L; i++) nttForward(zNtt, i * N);
            for (let i = 0, w1PackOff = CRH_BYTES; i < K; i++, w1PackOff += W1_POLY_BYTES) {
              const wOff = i * N;
              matRowMul(w, wOff, A, i * L * N, zNtt);
              nttInverse(w, wOff);
              highBitsAndPackW1(w, wOff, w1, cTildeIn, w1PackOff);
            }
            shake256Fixed(sp, cTildeIn, null, null, cTilde);
            sampleInBall(sp, cTilde, TAU, cHat);
            nttForward(cHat, 0);
            for (let i = 0; i < L; i++) {
              const zOff = i * N;
              mulNTTInto(tmp, s1Hat, zOff, cHat);
              nttInverse(tmp, 0);
              let bad = 0;
              for (let c = 0; c < N; c++) {
                const zc = centerQ(tmp[c]) + y[zOff + c] | 0;
                bad |= zBound1 - zc | zBound1 + zc;
                zOut[zOff + c] = zc;
              }
              if (bad < 0) continue main_loop;
            }
            for (let i = 0; i < K; i++) {
              const rOff = i * N;
              mulNTTInto(tmp, s2Hat, rOff, cHat);
              nttInverse(tmp, 0);
              if (lowBitsSubCheck(r0All, rOff, w, tmp, r0Bound)) continue main_loop;
            }
            let cnt = 0;
            hintBuf.fill(0);
            for (let i = 0; i < K; i++) {
              const hOff = i * N;
              mulNTTInto(tmp, t0Hat, hOff, cHat);
              nttInverse(tmp, 0);
              let bad = 0;
              for (let c = 0; c < N; c++) {
                const v = centerQ(tmp[c]);
                bad |= gamma2_1 - v | gamma2_1 + v;
                const zSigned = r0All[hOff + c] + v | 0;
                if (zSigned > GAMMA2 || zSigned < -GAMMA2 || zSigned === -GAMMA2 && w1[hOff + c] !== 0) {
                  if (cnt >= OMEGA) bad = -1;
                  else hintBuf[cnt++] = c;
                }
              }
              if (bad < 0) continue main_loop;
              hintBuf[OMEGA + i] = cnt;
            }
            const res = new Uint8Array(SIG_LEN);
            res.set(cTilde, 0);
            let sigOff = C_TILDE_BYTES;
            for (let i = 0; i < L; i++, sigOff += Z_POLY_BYTES) packZ(res, sigOff, zOut, i * N);
            res.set(hintBuf, sigOff);
            return res;
          }
        } finally {
          cleanSponge(sp);
          cleanBytes(slab, s1Hat, s2Hat, t0Hat, rhoprime, maskBuf, w1, cTildeIn, cTilde, hintBuf);
          if (ownRnd) cleanBytes(rnd);
          if (!externalMu) cleanBytes(mu);
        }
      },
      verify: (sig, msg, publicKey, opts2 = {}) => {
        opts2 = validateInternalOpts(opts2, INTERNAL_VER_OPT_KEYS);
        const { externalMu = false } = opts2;
        if (externalMu) abytesDoc(msg, CRH_BYTES, "mu");
        else abytesDoc(msg, void 0, "msg");
        abytesDoc(publicKey, PK_LEN, "publicKey");
        abytesDoc(sig, SIG_LEN, "signature");
        const sigCopy = copyBytes(sig);
        const cTilde = sigCopy.subarray(0, C_TILDE_BYTES);
        const hintOff = C_TILDE_BYTES + L * Z_POLY_BYTES;
        let prevK = 0;
        for (let i = 0; i < K; i++) {
          const ki = sigCopy[hintOff + OMEGA + i];
          if (ki < prevK || ki > OMEGA) return false;
          for (let j = prevK + 1; j < ki; j++) {
            if (sigCopy[hintOff + j] <= sigCopy[hintOff + j - 1]) return false;
          }
          prevK = ki;
        }
        for (let j = prevK; j < OMEGA; j++) if (sigCopy[hintOff + j] !== 0) return false;
        const z = new Int32Array(L * N);
        for (let i = 0; i < L; i++) {
          unpackZ(z, i * N, sigCopy, C_TILDE_BYTES + i * Z_POLY_BYTES);
          if (polyChknormCentered(z, i * N, GAMMA1 - BETA)) return false;
          nttForward(z, i * N);
        }
        const sp = newSponge();
        const rho = publicKey.subarray(0, 32);
        const tr = new Uint8Array(TR_BYTES);
        shake256Fixed(sp, publicKey, null, null, tr);
        const mu = externalMu ? msg : new Uint8Array(CRH_BYTES);
        if (!externalMu) shake256Fixed(sp, tr, msg, null, mu);
        const cHat = new Int32Array(N);
        sampleInBall(sp, cTilde, TAU, cHat);
        nttForward(cHat, 0);
        const c2In = new Uint8Array(CRH_BYTES + K * W1_POLY_BYTES);
        c2In.set(mu, 0);
        const acc = new Float64Array(N);
        const wApprox = new Int32Array(N);
        const t1Poly = new Int32Array(N);
        const hRow = new Uint8Array(N);
        initRhoTpl(sp.tpl, rho);
        for (let i = 0, hStart = 0, w1PackOff = CRH_BYTES; i < K; i++, w1PackOff += W1_POLY_BYTES) {
          unpackT1(t1Poly, publicKey, 32 + i * 320);
          for (let c = 0; c < N; c++) t1Poly[c] <<= D;
          nttForward(t1Poly, 0);
          acc.fill(0);
          for (let j = 0; j < L; j++) expandPolyAMAC(sp, sp.tpl, j, i, acc, z, j * N);
          for (let c = 0; c < N; c++) {
            const ti = t1Poly[c];
            const ci = cHat[c];
            const ct = Math.imul(ti, ci) - Math.imul(ti * ci * INV_Q | 0, Q) | 0;
            const sum = acc[c] - ct;
            wApprox[c] = sum - (sum * INV_Q | 0) * Q | 0;
          }
          nttInverse(wApprox, 0);
          const hEnd = sigCopy[hintOff + OMEGA + i];
          for (let j = hStart; j < hEnd; j++) hRow[sigCopy[hintOff + j]] = 1;
          useHintAndPackW1(wApprox, hRow, c2In, w1PackOff);
          for (let j = hStart; j < hEnd; j++) hRow[sigCopy[hintOff + j]] = 0;
          hStart = hEnd;
        }
        const c2 = new Uint8Array(C_TILDE_BYTES);
        shake256Fixed(sp, c2In, null, null, c2);
        return equalBytes(cTilde, c2);
      }
    });
    return Object.freeze({
      info: Object.freeze({ type: "ml-dsa" }),
      internal,
      securityLevel,
      keygen: internal.keygen,
      lengths: internal.lengths,
      getPublicKey: internal.getPublicKey,
      sign: (msg, secretKey, opts2 = {}) => {
        opts2 = validateSigOpts(opts2);
        const M = getMessage(msg, opts2.context);
        const res = internal.sign(M, secretKey, {
          extraEntropy: opts2.extraEntropy,
          externalMu: false
        });
        cleanBytes(M);
        return res;
      },
      verify: (sig, msg, publicKey, opts2 = {}) => {
        opts2 = validateVerOpts(opts2);
        abytesDoc(sig, void 0, "signature");
        return internal.verify(sig, getMessage(msg, opts2.context), publicKey, { externalMu: false });
      },
      prehash: (hash2) => {
        checkHash(hash2, securityLevel);
        const rawHash = hash2;
        return Object.freeze({
          info: Object.freeze({ type: "hashml-dsa" }),
          securityLevel,
          lengths: internal.lengths,
          keygen: internal.keygen,
          getPublicKey: internal.getPublicKey,
          sign: (msg, secretKey, opts2 = {}) => {
            opts2 = validateSigOpts(opts2);
            const M = getMessagePrehash(rawHash, msg, opts2.context);
            const res = internal.sign(M, secretKey, {
              extraEntropy: opts2.extraEntropy,
              externalMu: false
            });
            cleanBytes(M);
            return res;
          },
          verify: (sig, msg, publicKey, opts2 = {}) => {
            opts2 = validateVerOpts(opts2);
            abytesDoc(sig, void 0, "signature");
            return internal.verify(sig, getMessagePrehash(rawHash, msg, opts2.context), publicKey, {
              externalMu: false
            });
          }
        });
      }
    });
  }
  var ml_dsa87 = /* @__PURE__ */ (() => getDilithium(
    {
      ...PARAMS[5],
      CRH_BYTES: 64,
      TR_BYTES: 64,
      C_TILDE_BYTES: 64,
      securityLevel: 256
    },
    {
      packEta: packEta2,
      unpackEta: unpackEta2,
      expandEta: expandEta2,
      packZ: packZ20,
      unpackZ: unpackZ20,
      rounding: ROUNDING_2,
      matRowMul: matRowMul7
    }
  ))();

  // src/vendor/post-quantum/ml-kem.ts
  /*! noble-post-quantum - MIT License (c) 2024 Paul Miller (paulmillr.com) */
  var N2 = 256;
  var Q2 = 3329;
  var Q_HALF2 = 1664;
  var F2 = 3303;
  var ROOT_OF_UNITY2 = 17;
  var QINV = -3327;
  var F_MONT = 512;
  var PARAMS2 = /* @__PURE__ */ (() => Object.freeze({
    512: Object.freeze({ N: N2, Q: Q2, K: 2, ETA1: 3, ETA2: 2, du: 10, dv: 4, RBGstrength: 128 }),
    768: Object.freeze({ N: N2, Q: Q2, K: 3, ETA1: 2, ETA2: 2, du: 10, dv: 4, RBGstrength: 192 }),
    1024: Object.freeze({ N: N2, Q: Q2, K: 4, ETA1: 2, ETA2: 2, du: 11, dv: 5, RBGstrength: 256 })
  }))();
  var NTT_TABLES2 = /* @__PURE__ */ (() => {
    const cmodQ = (x) => {
      const r = (x % Q2 + Q2) % Q2;
      return r > Q_HALF2 ? r - Q2 : r;
    };
    const pows = new Uint16Array(128);
    let p = 1;
    for (let i = 0; i < 128; i++) {
      pows[i] = p;
      p = p * ROOT_OF_UNITY2 % Q2;
    }
    const zetasMont = new Int16Array(128);
    let z1 = 0;
    for (let i = 0; i < 128; i++) {
      let brv = 0;
      for (let b = 0, x = i; b < 7; b++, x >>= 1) brv = brv << 1 | x & 1;
      const z = pows[brv];
      if (i === 1) z1 = z;
      zetasMont[i] = cmodQ(z * 65536);
    }
    const gammasMont = new Int16Array(128);
    for (let i = 0; i < 128; i++) {
      const zm = zetasMont[64 + (i >> 1)];
      gammasMont[i] = i & 1 ? -zm : zm;
    }
    const z1fMont = cmodQ(z1 * F2 * 65536);
    return { zetasMont, gammasMont, z1fMont };
  })();
  function nttForward2(a, off) {
    const { zetasMont } = NTT_TABLES2;
    let k = 0;
    for (let len = 128; len >= 8; len >>= 2) {
      const half = len >> 1, step = len << 1;
      for (let start = 0; start < N2; start += step) {
        const z0 = zetasMont[++k], k1 = k << 1;
        const z1 = zetasMont[k1], z2 = zetasMont[k1 + 1];
        for (let j = off + start, end = off + start + half; j < end; j++) {
          const j1 = j + half, j2 = j + len, j3 = j2 + half;
          const x0 = a[j], x1 = a[j1], x2 = a[j2], x3 = a[j3];
          const p2 = Math.imul(x2, z0);
          const t2 = p2 - Math.imul(Math.imul(p2, QINV) << 16 >> 16, Q2) >> 16;
          const p3 = Math.imul(x3, z0);
          const t3 = p3 - Math.imul(Math.imul(p3, QINV) << 16 >> 16, Q2) >> 16;
          const y0 = x0 + t2 | 0, y2 = x0 - t2 | 0, y1 = x1 + t3 | 0, y3 = x1 - t3 | 0;
          const q1 = Math.imul(y1, z1);
          const u1 = q1 - Math.imul(Math.imul(q1, QINV) << 16 >> 16, Q2) >> 16;
          const q3 = Math.imul(y3, z2);
          const u3 = q3 - Math.imul(Math.imul(q3, QINV) << 16 >> 16, Q2) >> 16;
          a[j] = y0 + u1 | 0;
          a[j1] = y0 - u1 | 0;
          a[j2] = y2 + u3 | 0;
          a[j3] = y2 - u3 | 0;
        }
      }
      k += N2 / len;
    }
    for (let start = 0; start < N2; start += 4) {
      const z = zetasMont[++k], j = off + start;
      const x0 = a[j], x2 = a[j + 2], p0 = Math.imul(x2, z);
      const t0 = p0 - Math.imul(Math.imul(p0, QINV) << 16 >> 16, Q2) >> 16;
      a[j] = x0 + t0 | 0;
      a[j + 2] = x0 - t0 | 0;
      const x1 = a[j + 1], x3 = a[j + 3], p1 = Math.imul(x3, z);
      const t1 = p1 - Math.imul(Math.imul(p1, QINV) << 16 >> 16, Q2) >> 16;
      a[j + 1] = x1 + t1 | 0;
      a[j + 3] = x1 - t1 | 0;
    }
  }
  function nttInverse2(a, off) {
    const { zetasMont, z1fMont } = NTT_TABLES2;
    let k = 127;
    for (let start = 0; start < N2; start += 4) {
      const z = zetasMont[k--], j = off + start;
      const x0 = a[j], x2 = a[j + 2], d0 = x2 - x0 | 0, p0 = Math.imul(d0, z);
      a[j] = x0 + x2 | 0;
      a[j + 2] = p0 - Math.imul(Math.imul(p0, QINV) << 16 >> 16, Q2) >> 16;
      const x1 = a[j + 1], x3 = a[j + 3], d1 = x3 - x1 | 0, p1 = Math.imul(d1, z);
      a[j + 1] = x1 + x3 | 0;
      a[j + 3] = p1 - Math.imul(Math.imul(p1, QINV) << 16 >> 16, Q2) >> 16;
    }
    for (let len = 4; len <= 16; len <<= 2) {
      const dbl = len << 1, step = len << 2;
      for (let start = 0, kp = 128 / len - 1; start < N2; start += step, kp--) {
        const kR = kp << 1, kL = kR + 1;
        const zL2 = zetasMont[kL], zR2 = zetasMont[kR], zP = zetasMont[kp];
        for (let j = off + start, end = off + start + len; j < end; j++) {
          const j1 = j + len, j2 = j + dbl, j3 = j2 + len;
          const x0 = a[j], x1 = a[j1], x2 = a[j2], x3 = a[j3];
          const y0 = x0 + x1 | 0, d0 = x1 - x0 | 0, p0 = Math.imul(d0, zL2);
          const y1 = p0 - Math.imul(Math.imul(p0, QINV) << 16 >> 16, Q2) >> 16;
          const y2 = x2 + x3 | 0, d1 = x3 - x2 | 0, p1 = Math.imul(d1, zR2);
          const y3 = p1 - Math.imul(Math.imul(p1, QINV) << 16 >> 16, Q2) >> 16;
          a[j] = y0 + y2 | 0;
          const d2 = y2 - y0 | 0, p2 = Math.imul(d2, zP);
          a[j2] = p2 - Math.imul(Math.imul(p2, QINV) << 16 >> 16, Q2) >> 16;
          a[j1] = y1 + y3 | 0;
          const d3 = y3 - y1 | 0, p3 = Math.imul(d3, zP);
          a[j3] = p3 - Math.imul(Math.imul(p3, QINV) << 16 >> 16, Q2) >> 16;
        }
      }
    }
    const zL = zetasMont[3], zR = zetasMont[2];
    for (let j = off, end = off + 64; j < end; j++) {
      const j1 = j + 64, j2 = j + 128, j3 = j + 192;
      const x0 = a[j], x1 = a[j1], x2 = a[j2], x3 = a[j3];
      const y0 = x0 + x1 | 0, d0 = x1 - x0 | 0, p0 = Math.imul(d0, zL);
      const y1 = p0 - Math.imul(Math.imul(p0, QINV) << 16 >> 16, Q2) >> 16;
      const y2 = x2 + x3 | 0, d1 = x3 - x2 | 0, p1 = Math.imul(d1, zR);
      const y3 = p1 - Math.imul(Math.imul(p1, QINV) << 16 >> 16, Q2) >> 16;
      const s0 = y0 + y2 | 0, pS0 = Math.imul(s0, F_MONT);
      a[j] = pS0 - Math.imul(Math.imul(pS0, QINV) << 16 >> 16, Q2) >> 16;
      const d2 = y2 - y0 | 0, pD2 = Math.imul(d2, z1fMont);
      a[j2] = pD2 - Math.imul(Math.imul(pD2, QINV) << 16 >> 16, Q2) >> 16;
      const s1 = y1 + y3 | 0, pS1 = Math.imul(s1, F_MONT);
      a[j1] = pS1 - Math.imul(Math.imul(pS1, QINV) << 16 >> 16, Q2) >> 16;
      const d3 = y3 - y1 | 0, pD3 = Math.imul(d3, z1fMont);
      a[j3] = pD3 - Math.imul(Math.imul(pD3, QINV) << 16 >> 16, Q2) >> 16;
    }
  }
  function pack12(out, outOff, p, pOff) {
    for (let i = 0; i < 128; i++) {
      const j = pOff + (i << 1), o = outOff + i * 3;
      const t0 = p[j], t1 = p[j + 1];
      out[o] = t0;
      out[o + 1] = t0 >> 8 | t1 << 4;
      out[o + 2] = t1 >> 4;
    }
  }
  function unpack12(out, outOff, src, srcOff) {
    for (let i = 0; i < 128; i++) {
      const j = outOff + (i << 1), o = srcOff + i * 3;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2];
      const d0 = (b0 | (b1 & 15) << 8) - Q2, d1 = (b1 >> 4 | b2 << 4) - Q2;
      out[j] = d0 + (d0 >> 31 & Q2);
      out[j + 1] = d1 + (d1 >> 31 & Q2);
    }
  }
  function unpack12Checked(out, outOff, src, srcOff, fn) {
    for (let i = 0; i < 128; i++) {
      const j = outOff + (i << 1), o = srcOff + i * 3;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2];
      const t0 = b0 | (b1 & 15) << 8, t1 = b1 >> 4 | b2 << 4;
      if (t0 >= Q2 || t1 >= Q2) throw new Error(`ML-KEM.${fn}: wrong publicKey modulus`);
      out[j] = t0;
      out[j + 1] = t1;
    }
  }
  function compressPack1(out, outOff, p) {
    for (let i = 0; i < 32; i++) {
      const j = i << 3, o = outOff + i;
      const t0 = (p[j] - 833 ^ p[j] - 2497) >>> 31, t1 = (p[j + 1] - 833 ^ p[j + 1] - 2497) >>> 31, t2 = (p[j + 2] - 833 ^ p[j + 2] - 2497) >>> 31, t3 = (p[j + 3] - 833 ^ p[j + 3] - 2497) >>> 31, t4 = (p[j + 4] - 833 ^ p[j + 4] - 2497) >>> 31, t5 = (p[j + 5] - 833 ^ p[j + 5] - 2497) >>> 31, t6 = (p[j + 6] - 833 ^ p[j + 6] - 2497) >>> 31, t7 = (p[j + 7] - 833 ^ p[j + 7] - 2497) >>> 31;
      out[o] = t0 | t1 << 1 | t2 << 2 | t3 << 3 | t4 << 4 | t5 << 5 | t6 << 6 | t7 << 7;
    }
  }
  function unpackDecompress1(out, src, srcOff) {
    for (let i = 0; i < 32; i++) {
      const j = i << 3, o = srcOff + i;
      const b0 = src[o];
      out[j] = -(b0 & 1) & 1665;
      out[j + 1] = -(b0 >> 1 & 1) & 1665;
      out[j + 2] = -(b0 >> 2 & 1) & 1665;
      out[j + 3] = -(b0 >> 3 & 1) & 1665;
      out[j + 4] = -(b0 >> 4 & 1) & 1665;
      out[j + 5] = -(b0 >> 5 & 1) & 1665;
      out[j + 6] = -(b0 >> 6 & 1) & 1665;
      out[j + 7] = -(b0 >> 7) & 1665;
    }
  }
  function compressPack5(out, outOff, p) {
    for (let i = 0; i < 32; i++) {
      const j = i << 3, o = outOff + i * 5;
      const t0 = Math.imul(p[j], 2520) + 131068 >>> 18 & 31, t1 = Math.imul(p[j + 1], 2520) + 131068 >>> 18 & 31, t2 = Math.imul(p[j + 2], 2520) + 131068 >>> 18 & 31, t3 = Math.imul(p[j + 3], 2520) + 131068 >>> 18 & 31, t4 = Math.imul(p[j + 4], 2520) + 131068 >>> 18 & 31, t5 = Math.imul(p[j + 5], 2520) + 131068 >>> 18 & 31, t6 = Math.imul(p[j + 6], 2520) + 131068 >>> 18 & 31, t7 = Math.imul(p[j + 7], 2520) + 131068 >>> 18 & 31;
      out[o] = t0 | t1 << 5;
      out[o + 1] = t1 >> 3 | t2 << 2 | t3 << 7;
      out[o + 2] = t3 >> 1 | t4 << 4;
      out[o + 3] = t4 >> 4 | t5 << 1 | t6 << 6;
      out[o + 4] = t6 >> 2 | t7 << 3;
    }
  }
  function unpackDecompress5(out, src, srcOff) {
    for (let i = 0; i < 32; i++) {
      const j = i << 3, o = srcOff + i * 5;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2], b3 = src[o + 3], b4 = src[o + 4];
      out[j] = Math.imul(b0 & 31, Q2) + 16 >>> 5;
      out[j + 1] = Math.imul(b0 >> 5 | (b1 & 3) << 3, Q2) + 16 >>> 5;
      out[j + 2] = Math.imul(b1 >> 2 & 31, Q2) + 16 >>> 5;
      out[j + 3] = Math.imul(b1 >> 7 | (b2 & 15) << 1, Q2) + 16 >>> 5;
      out[j + 4] = Math.imul(b2 >> 4 | (b3 & 1) << 4, Q2) + 16 >>> 5;
      out[j + 5] = Math.imul(b3 >> 1 & 31, Q2) + 16 >>> 5;
      out[j + 6] = Math.imul(b3 >> 6 | (b4 & 7) << 2, Q2) + 16 >>> 5;
      out[j + 7] = Math.imul(b4 >> 3, Q2) + 16 >>> 5;
    }
  }
  function compress11(x) {
    const u = (x << 11) + 1664, q = Math.imul(u >> 8, 20158) >> 18;
    return q + (3328 - (u - Math.imul(q, Q2)) >>> 31) & 2047;
  }
  function compressPack11(out, outOff, p) {
    for (let i = 0; i < 32; i++) {
      const j = i << 3, o = outOff + i * 11;
      const t0 = compress11(p[j]), t1 = compress11(p[j + 1]), t2 = compress11(p[j + 2]), t3 = compress11(p[j + 3]), t4 = compress11(p[j + 4]), t5 = compress11(p[j + 5]), t6 = compress11(p[j + 6]), t7 = compress11(p[j + 7]);
      out[o] = t0;
      out[o + 1] = t0 >> 8 | t1 << 3;
      out[o + 2] = t1 >> 5 | t2 << 6;
      out[o + 3] = t2 >> 2;
      out[o + 4] = t2 >> 10 | t3 << 1;
      out[o + 5] = t3 >> 7 | t4 << 4;
      out[o + 6] = t4 >> 4 | t5 << 7;
      out[o + 7] = t5 >> 1;
      out[o + 8] = t5 >> 9 | t6 << 2;
      out[o + 9] = t6 >> 6 | t7 << 5;
      out[o + 10] = t7 >> 3;
    }
  }
  function unpackDecompress11(out, src, srcOff) {
    for (let i = 0; i < 32; i++) {
      const j = i << 3, o = srcOff + i * 11;
      const b0 = src[o], b1 = src[o + 1], b2 = src[o + 2], b3 = src[o + 3], b4 = src[o + 4], b5 = src[o + 5], b6 = src[o + 6], b7 = src[o + 7], b8 = src[o + 8], b9 = src[o + 9], b10 = src[o + 10];
      out[j] = Math.imul(b0 | (b1 & 7) << 8, Q2) + 1024 >>> 11;
      out[j + 1] = Math.imul(b1 >> 3 | (b2 & 63) << 5, Q2) + 1024 >>> 11;
      out[j + 2] = Math.imul(b2 >> 6 | b3 << 2 | (b4 & 1) << 10, Q2) + 1024 >>> 11;
      out[j + 3] = Math.imul(b4 >> 1 | (b5 & 15) << 7, Q2) + 1024 >>> 11;
      out[j + 4] = Math.imul(b5 >> 4 | (b6 & 127) << 4, Q2) + 1024 >>> 11;
      out[j + 5] = Math.imul(b6 >> 7 | b7 << 1 | (b8 & 3) << 9, Q2) + 1024 >>> 11;
      out[j + 6] = Math.imul(b8 >> 2 | (b9 & 31) << 6, Q2) + 1024 >>> 11;
      out[j + 7] = Math.imul(b9 >> 5 | b10 << 3, Q2) + 1024 >>> 11;
    }
  }
  function barrettCanon(v) {
    const q = Math.imul(v, 20159) + 33554432 >> 26;
    const r = v - Math.imul(q, Q2) | 0;
    return r + (r >> 31 & Q2) | 0;
  }
  function barrettLarge(v) {
    const q1 = Math.imul(v >> 14, 20159) + 2048 >> 12;
    const r1 = v - Math.imul(q1, Q2) | 0;
    const q2 = Math.imul(r1, 20159) + 33554432 >> 26;
    return r1 - Math.imul(q2, Q2) | 0;
  }
  function canonModQ(v) {
    const r = barrettLarge(v);
    return r + (r >> 31 & Q2) | 0;
  }
  function baseMulAccum(acc, a, aOff, b, bOff) {
    const { gammasMont } = NTT_TABLES2;
    for (let i = 0; i < 128; i++) {
      const i2 = i << 1;
      const a0 = a[aOff + i2];
      const a1 = a[aOff + i2 + 1];
      const b0 = b[bOff + i2];
      const b1 = b[bOff + i2 + 1];
      const p1 = Math.imul(a1, b1);
      const t1 = p1 - Math.imul(Math.imul(p1, QINV) << 16 >> 16, Q2) >> 16;
      acc[i2] = acc[i2] + Math.imul(a0, b0) + Math.imul(t1, gammasMont[i]) | 0;
      acc[i2 + 1] = acc[i2 + 1] + Math.imul(a0, b1) + Math.imul(a1, b0) | 0;
    }
  }
  function precomputeBaseMulG(vec, outG, K) {
    const { gammasMont } = NTT_TABLES2;
    for (let j = 0; j < K; j++) {
      const vOff = j * N2;
      const gOff = j * 128;
      for (let i = 0; i < 128; i++) {
        const p = Math.imul(vec[vOff + (i << 1) + 1], gammasMont[i]);
        outG[gOff + i] = p - Math.imul(Math.imul(p, QINV) << 16 >> 16, Q2) >> 16;
      }
    }
  }
  function baseMulAccumG(acc, a, b, bOff, bG, bGOff) {
    for (let i = 0; i < 128; i++) {
      const i2 = i << 1;
      const a0 = a[i2];
      const a1 = a[i2 + 1];
      const b0 = b[bOff + i2];
      const b1 = b[bOff + i2 + 1];
      acc[i2] = acc[i2] + Math.imul(a0, b0) + Math.imul(a1, bG[bGOff + i]) | 0;
      acc[i2 + 1] = acc[i2 + 1] + Math.imul(a0, b1) + Math.imul(a1, b0) | 0;
    }
  }
  function baseMulDotG(out, a, aBase, b, bG, K) {
    for (let i = 0; i < 128; i++) {
      const i2 = i << 1;
      let c0 = 0;
      let c1 = 0;
      for (let j = 0; j < K; j++) {
        const aj = aBase + j * N2 + i2;
        const bj = j * N2 + i2;
        const a0 = a[aj];
        const a1 = a[aj + 1];
        const b0 = b[bj];
        const b1 = b[bj + 1];
        c0 = c0 + Math.imul(a0, b0) + Math.imul(a1, bG[j * 128 + i]) | 0;
        c1 = c1 + Math.imul(a0, b1) + Math.imul(a1, b0) | 0;
      }
      out[i2] = barrettLarge(c0);
      out[i2 + 1] = barrettLarge(c1);
    }
  }
  function reducePolyForINTT(acc) {
    for (let i = 0; i < N2; i++) acc[i] = barrettLarge(acc[i]);
  }
  function newSponge2() {
    return {
      s: new Int32Array(50),
      t: new Int32Array(50),
      tpl: new Int32Array(50),
      b: new Uint8Array(192)
    };
  }
  function cleanSponge2(sp) {
    cleanBytes(sp.s, sp.t, sp.tpl, sp.b);
  }
  function writeBIState64(dst, s) {
    writeBILane(dst, 0, s[0], s[1]);
    writeBILane(dst, 8, ~s[2], ~s[3]);
    writeBILane(dst, 16, s[4], s[5]);
    writeBILane(dst, 24, s[6], s[7]);
    writeBILane(dst, 32, s[8], s[9]);
    writeBILane(dst, 40, s[10], s[11]);
    writeBILane(dst, 48, s[12], s[13]);
    writeBILane(dst, 56, ~s[14], ~s[15]);
  }
  function hashG33(sp, seed, k, out) {
    const { s, t: t2 } = sp;
    initLCState(s);
    xorBytesBI(s, 0, seed, 0, 4);
    const lo4 = unshuffle322(k | 1536);
    s[8] ^= lo4 & 65535;
    s[9] ^= lo4 >>> 16;
    s[17] ^= 2147483648 | 0;
    _keccakP1600BI(s, t2);
    writeBIState64(out, s);
  }
  function hashG64(sp, m, h, out) {
    const { s, t: t2 } = sp;
    initLCState(s);
    xorBytesBI(s, 0, m, 0, 4);
    xorBytesBI(s, 8, h, 0, 4);
    s[16] ^= 2;
    s[17] ^= 2147483649 | 0;
    _keccakP1600BI(s, t2);
    writeBIState64(out, s);
  }
  function hashH(sp, ek, out) {
    keccakAbsorbBI(sp.s, sp.t, sp.b, 136, 6, ek);
    writeBIState(out, 0, sp.s, 4);
  }
  function hashJ(sp, z, ct, out) {
    keccakAbsorbBI(sp.s, sp.t, sp.b, 136, 31, z, ct);
    writeBIState(out, 0, sp.s, 4);
  }
  function initTpl32(tpl, seed, endWord) {
    initLCState(tpl);
    xorBytesBI(tpl, 0, seed, 0, 4);
    tpl[endWord] ^= 2147483648 | 0;
  }
  function sampleNTTFromTpl(sp, tpl, out, off, x, y) {
    const { s, t: t2 } = sp;
    s.set(tpl);
    const lo4 = unshuffle322(x | y << 8 | 2031616);
    s[8] ^= lo4 & 65535;
    s[9] ^= lo4 >>> 16;
    let j = 0;
    while (j < N2) {
      _keccakP1600BI(s, t2);
      for (let lane = 0; lane < 21 && j < N2; lane += 3) {
        const i0 = lane << 1;
        const m0 = KECCAK_LC_MASK >>> lane & 1 ? -1 : 0;
        const e0 = s[i0] ^ m0, o0 = s[i0 + 1] ^ m0;
        const m1 = KECCAK_LC_MASK >>> lane + 1 & 1 ? -1 : 0;
        const e1 = s[i0 + 2] ^ m1, o1 = s[i0 + 3] ^ m1;
        const m2 = KECCAK_LC_MASK >>> lane + 2 & 1 ? -1 : 0;
        const e2 = s[i0 + 4] ^ m2, o2 = s[i0 + 5] ^ m2;
        if (j <= 240) {
          const w0 = shuffle322(e0 & 65535 | o0 << 16);
          const w1 = shuffle322(e0 >>> 16 | o0 & 4294901760);
          const w2 = shuffle322(e1 & 65535 | o1 << 16);
          const w3 = shuffle322(e1 >>> 16 | o1 & 4294901760);
          const w4 = shuffle322(e2 & 65535 | o2 << 16);
          const w5 = shuffle322(e2 >>> 16 | o2 & 4294901760);
          let d;
          d = w0 & 4095;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = w0 >>> 12 & 4095;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = (w0 >>> 24 | w1 << 8) & 4095;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = w1 >>> 4 & 4095;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = w1 >>> 16 & 4095;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = (w1 >>> 28 | w2 << 4) & 4095;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = w2 >>> 8 & 4095;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = w2 >>> 20;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = w3 & 4095;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = w3 >>> 12 & 4095;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = (w3 >>> 24 | w4 << 8) & 4095;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = w4 >>> 4 & 4095;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = w4 >>> 16 & 4095;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = (w4 >>> 28 | w5 << 4) & 4095;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = w5 >>> 8 & 4095;
          out[off + j] = d;
          j += d - Q2 >>> 31;
          d = w5 >>> 20;
          out[off + j] = d;
          j += d - Q2 >>> 31;
        } else {
          const b = sp.b;
          writeBILane(b, 0, e0, o0);
          writeBILane(b, 8, e1, o1);
          writeBILane(b, 16, e2, o2);
          for (let p = 0; p < 24 && j < N2; p += 3) {
            const d1 = b[p] | (b[p + 1] & 15) << 8;
            if (d1 < Q2) out[off + j++] = d1;
            const d2 = b[p + 1] >> 4 | b[p + 2] << 4;
            if (d2 < Q2 && j < N2) out[off + j++] = d2;
          }
        }
      }
    }
  }
  function cbd2(out, off, buf) {
    for (let i = 0; i < 32; i++) {
      const o = i << 2, j = off + (i << 3);
      const t2 = buf[o] | buf[o + 1] << 8 | buf[o + 2] << 16 | buf[o + 3] << 24;
      const d = (t2 & 1431655765) + (t2 >>> 1 & 1431655765);
      out[j] = (d & 3) - (d >>> 2 & 3);
      out[j + 1] = (d >>> 4 & 3) - (d >>> 6 & 3);
      out[j + 2] = (d >>> 8 & 3) - (d >>> 10 & 3);
      out[j + 3] = (d >>> 12 & 3) - (d >>> 14 & 3);
      out[j + 4] = (d >>> 16 & 3) - (d >>> 18 & 3);
      out[j + 5] = (d >>> 20 & 3) - (d >>> 22 & 3);
      out[j + 6] = (d >>> 24 & 3) - (d >>> 26 & 3);
      out[j + 7] = (d >>> 28 & 3) - (d >>> 30 & 3);
    }
  }
  function sampleCBD2(sp, tpl, out, off, nonce) {
    const { s, t: t2, b } = sp;
    s.set(tpl);
    const lo4 = unshuffle322(nonce | 7936);
    s[8] ^= lo4 & 65535;
    s[9] ^= lo4 >>> 16;
    _keccakP1600BI(s, t2);
    unpackBILanes(b, 0, s, 16);
    cbd2(out, off, b);
  }
  function selectKey(cipherText, cipherText2, Khat, Kbar) {
    let diff = 0;
    for (let i = 0; i < cipherText.length; i++) diff |= cipherText[i] ^ cipherText2[i];
    const mask = diff - 1 >> 31 & 255;
    const out = new Uint8Array(32);
    for (let i = 0; i < 32; i++) out[i] = Kbar[i] ^ mask & (Khat[i] ^ Kbar[i]);
    return out;
  }
  function createKyber(params, coders) {
    const { K, du, dv } = params;
    const { cPackU, uDecompU, cPackV, uDecompV, cbd1 } = coders;
    const dkPkeLen = 384 * K;
    const pkLen = dkPkeLen + 32;
    const skLen = 2 * dkPkeLen + 96;
    const duBytes = 32 * du;
    const dvBytes = 32 * dv;
    const ctLen = K * duBytes + dvBytes;
    const msgLen = 32;
    const seedLen = 64;
    const encryptCore = (tHat, A, rho, msg, seed, sponge) => {
      const rHatLen = K * N2;
      const rHatGLen = K * 128;
      const baseTmp = rHatLen + rHatGLen;
      const basePolyE = baseTmp + N2;
      const baseTplSeed = basePolyE + N2;
      const slabLen = A === null ? baseTplSeed + 50 + N2 + 50 : baseTplSeed + 50;
      const slab = new Int32Array(slabLen);
      const rHat = slab.subarray(0, rHatLen);
      const rHatG = slab.subarray(rHatLen, baseTmp);
      const tmp = slab.subarray(baseTmp, basePolyE);
      const polyE = slab.subarray(basePolyE, baseTplSeed);
      const tplSeed = slab.subarray(baseTplSeed, baseTplSeed + 50);
      const polyA = A === null ? slab.subarray(baseTplSeed + 50, baseTplSeed + 50 + N2) : null;
      const tplA = A === null ? slab.subarray(baseTplSeed + 50 + N2, slabLen) : null;
      try {
        initTpl32(tplSeed, seed, 33);
        if (tplA !== null) initTpl32(tplA, rho, 41);
        for (let i = 0; i < K; i++) {
          cbd1(sponge, tplSeed, rHat, i * N2, i);
          nttForward2(rHat, i * N2);
        }
        precomputeBaseMulG(rHat, rHatG, K);
        const cipherText = new Uint8Array(ctLen);
        for (let i = 0; i < K; i++) {
          if (A !== null) {
            baseMulDotG(tmp, A, i * K * N2, rHat, rHatG, K);
          } else {
            tmp.fill(0);
            for (let j = 0; j < K; j++) {
              sampleNTTFromTpl(sponge, tplA, polyA, 0, i, j);
              baseMulAccumG(tmp, polyA, rHat, j * N2, rHatG, j * 128);
            }
            reducePolyForINTT(tmp);
          }
          nttInverse2(tmp, 0);
          sampleCBD2(sponge, tplSeed, polyE, 0, K + i);
          for (let m = 0; m < N2; m++) tmp[m] = barrettCanon(tmp[m] + polyE[m] | 0);
          cPackU(cipherText, i * duBytes, tmp);
        }
        baseMulDotG(tmp, tHat, 0, rHat, rHatG, K);
        nttInverse2(tmp, 0);
        sampleCBD2(sponge, tplSeed, polyE, 0, 2 * K);
        for (let m = 0; m < N2; m++) tmp[m] = tmp[m] + polyE[m] | 0;
        unpackDecompress1(polyE, msg, 0);
        for (let m = 0; m < N2; m++) tmp[m] = barrettCanon(tmp[m] + polyE[m] | 0);
        cPackV(cipherText, K * duBytes, tmp);
        return cipherText;
      } finally {
        slab.fill(0);
      }
    };
    const decryptCore = (cipherText, privateKey) => {
      const slab = new Int32Array(3 * N2);
      const tmp = slab.subarray(0, N2);
      const polyU = slab.subarray(N2, 2 * N2);
      const polyS = slab.subarray(2 * N2, 3 * N2);
      try {
        for (let i = 0; i < K; i++) {
          uDecompU(polyU, cipherText, i * duBytes);
          nttForward2(polyU, 0);
          unpack12(polyS, 0, privateKey, i * 384);
          baseMulAccum(tmp, polyS, 0, polyU, 0);
        }
        reducePolyForINTT(tmp);
        nttInverse2(tmp, 0);
        uDecompV(polyU, cipherText, K * duBytes);
        for (let m = 0; m < N2; m++) polyU[m] = barrettCanon(polyU[m] - tmp[m] | 0);
        const msg = new Uint8Array(msgLen);
        compressPack1(msg, 0, polyU);
        return msg;
      } finally {
        slab.fill(0);
      }
    };
    const decapsCore = (cipherText, secretKey, tHat, A, rho, pkHash, sponge) => {
      const z = secretKey.subarray(skLen - 32, skLen);
      const kr = new Uint8Array(64);
      const Kbar = new Uint8Array(32);
      let msg;
      let cipherText2;
      try {
        msg = decryptCore(cipherText, secretKey);
        hashG64(sponge, msg, pkHash, kr);
        cipherText2 = encryptCore(tHat, A, rho, msg, kr.subarray(32, 64), sponge);
        hashJ(sponge, z, cipherText, Kbar);
        return selectKey(cipherText, cipherText2, kr.subarray(0, 32), Kbar);
      } finally {
        cleanBytes(kr, Kbar, msg, cipherText2);
      }
    };
    const kemLengths = Object.freeze({
      secretKey: skLen,
      publicKey: pkLen,
      cipherText: ctLen,
      seed: seedLen,
      msg: msgLen,
      msgRand: msgLen
    });
    return Object.freeze({
      info: Object.freeze({ type: "ml-kem" }),
      lengths: kemLengths,
      keygen: (seed) => {
        const ownSeed = seed === void 0;
        const s = ownSeed ? randomBytes2(seedLen) : seed;
        const sponge = newSponge2();
        const seedHash = new Uint8Array(64);
        const sHatLen = K * N2;
        const sHatGLen = K * 128;
        const slab = new Int32Array(sHatLen + sHatGLen + 3 * N2 + 100);
        const sHat = slab.subarray(0, sHatLen);
        const sHatG = slab.subarray(sHatLen, sHatLen + sHatGLen);
        const polyE = slab.subarray(sHatLen + sHatGLen, sHatLen + sHatGLen + N2);
        const polyA = slab.subarray(sHatLen + sHatGLen + N2, sHatLen + sHatGLen + 2 * N2);
        const acc = slab.subarray(sHatLen + sHatGLen + 2 * N2, sHatLen + sHatGLen + 3 * N2);
        const tplSigma = slab.subarray(sHatLen + sHatGLen + 3 * N2, sHatLen + sHatGLen + 3 * N2 + 50);
        const tplRho = slab.subarray(sHatLen + sHatGLen + 3 * N2 + 50);
        const publicKeyHash = new Uint8Array(32);
        try {
          abytesDoc(s, seedLen, "seed");
          hashG33(sponge, s.subarray(0, 32), K, seedHash);
          const rho = seedHash.subarray(0, 32);
          const sigma = seedHash.subarray(32, 64);
          initTpl32(tplSigma, sigma, 33);
          initTpl32(tplRho, rho, 41);
          const publicKey = new Uint8Array(pkLen);
          const secretKey = new Uint8Array(skLen);
          for (let i = 0; i < K; i++) {
            cbd1(sponge, tplSigma, sHat, i * N2, i);
            nttForward2(sHat, i * N2);
            const base = i * N2;
            for (let m = 0; m < N2; m++) sHat[base + m] = barrettCanon(sHat[base + m]);
            pack12(secretKey, i * 384, sHat, base);
          }
          precomputeBaseMulG(sHat, sHatG, K);
          for (let i = 0; i < K; i++) {
            cbd1(sponge, tplSigma, polyE, 0, K + i);
            nttForward2(polyE, 0);
            acc.fill(0);
            for (let j = 0; j < K; j++) {
              sampleNTTFromTpl(sponge, tplRho, polyA, 0, j, i);
              baseMulAccumG(acc, polyA, sHat, j * N2, sHatG, j * 128);
            }
            for (let m = 0; m < N2; m++) acc[m] = canonModQ(acc[m] + polyE[m] | 0);
            pack12(publicKey, i * 384, acc, 0);
          }
          publicKey.set(rho, dkPkeLen);
          hashH(sponge, publicKey, publicKeyHash);
          secretKey.set(publicKey, dkPkeLen);
          secretKey.set(publicKeyHash, dkPkeLen + pkLen);
          secretKey.set(s.subarray(32, 64), skLen - 32);
          return { publicKey, secretKey };
        } finally {
          cleanSponge2(sponge);
          cleanBytes(seedHash, slab, publicKeyHash);
          if (ownSeed) s.fill(0);
        }
      },
      getPublicKey: (secretKey) => {
        abytesDoc(secretKey, skLen, "secretKey");
        return Uint8Array.from(secretKey.subarray(dkPkeLen, dkPkeLen + pkLen));
      },
      encapsulate: (publicKey, msg) => {
        const ownMsg = msg === void 0;
        const m = ownMsg ? randomBytes2(msgLen) : msg;
        const sponge = newSponge2();
        const kr = new Uint8Array(64);
        const pkHash = new Uint8Array(32);
        const tHat = new Int32Array(K * N2);
        try {
          publicKey = copyBytes(abytesDoc(publicKey, pkLen, "publicKey"));
          abytesDoc(m, msgLen, "message");
          for (let i = 0; i < K; i++) unpack12Checked(tHat, i * N2, publicKey, i * 384, "encapsulate");
          hashH(sponge, publicKey, pkHash);
          hashG64(sponge, m, pkHash, kr);
          const cipherText = encryptCore(
            tHat,
            null,
            publicKey.subarray(dkPkeLen),
            m,
            kr.subarray(32, 64),
            sponge
          );
          return {
            cipherText,
            sharedSecret: copyBytes(kr.subarray(0, 32))
          };
        } finally {
          cleanSponge2(sponge);
          cleanBytes(kr, pkHash, tHat);
          if (ownMsg) m.fill(0);
        }
      },
      decapsulate: (cipherText, secretKey) => {
        abytesDoc(secretKey, skLen, "secretKey");
        cipherText = copyBytes(abytesDoc(cipherText, ctLen, "cipherText"));
        const ek = secretKey.subarray(dkPkeLen, dkPkeLen + pkLen);
        const storedHash = secretKey.subarray(dkPkeLen + pkLen, skLen - 32);
        const sponge = newSponge2();
        const ekHash = new Uint8Array(32);
        const tHat = new Int32Array(K * N2);
        try {
          hashH(sponge, ek, ekHash);
          if (!equalBytes(ekHash, storedHash))
            throw new Error("invalid secretKey: hash check failed");
          for (let i = 0; i < K; i++) unpack12(tHat, i * N2, ek, i * 384);
          return decapsCore(
            cipherText,
            secretKey,
            tHat,
            null,
            ek.subarray(dkPkeLen),
            storedHash,
            sponge
          );
        } finally {
          cleanSponge2(sponge);
          cleanBytes(ekHash, tHat);
        }
      },
      /**
       * Experimental prototype: pre-expand a public key so repeated encapsulate/decapsulate
       * against the same key skip re-validation, H(ek), t̂ decoding and the K² SampleNTT
       * XOF expansions of Â. Only public data is cached; see {@link KEMPrepared}.
       */
      prepare: (publicKey) => {
        abytesDoc(publicKey, pkLen, "publicKey");
        const ek = copyBytes(publicKey);
        const tHat = new Int32Array(K * N2);
        for (let i = 0; i < K; i++) unpack12Checked(tHat, i * N2, ek, i * 384, "prepare");
        const publicKeyHash = new Uint8Array(32);
        const A = new Int32Array(K * K * N2);
        const rho = ek.subarray(dkPkeLen);
        const prepSponge = newSponge2();
        try {
          hashH(prepSponge, ek, publicKeyHash);
          initTpl32(prepSponge.tpl, rho, 41);
          for (let i = 0; i < K; i++)
            for (let j = 0; j < K; j++)
              sampleNTTFromTpl(prepSponge, prepSponge.tpl, A, (i * K + j) * N2, i, j);
        } finally {
          cleanSponge2(prepSponge);
        }
        let cleaned = false;
        return Object.freeze({
          publicKey: ek,
          encapsulate: (msg) => {
            if (cleaned) throw new Error("ML-KEM.encapsulate: prepared key used after clean()");
            const ownMsg = msg === void 0;
            const m = ownMsg ? randomBytes2(msgLen) : msg;
            const sponge = newSponge2();
            const kr = new Uint8Array(64);
            try {
              abytesDoc(m, msgLen, "message");
              hashG64(sponge, m, publicKeyHash, kr);
              const cipherText = encryptCore(tHat, A, null, m, kr.subarray(32, 64), sponge);
              return {
                cipherText,
                sharedSecret: copyBytes(kr.subarray(0, 32))
              };
            } finally {
              cleanSponge2(sponge);
              kr.fill(0);
              if (ownMsg) m.fill(0);
            }
          },
          decapsulate: (cipherText, secretKey) => {
            if (cleaned) throw new Error("ML-KEM.decapsulate: prepared key used after clean()");
            abytesDoc(secretKey, skLen, "secretKey");
            cipherText = copyBytes(abytesDoc(cipherText, ctLen, "cipherText"));
            const ekEmbedded = secretKey.subarray(dkPkeLen, dkPkeLen + pkLen);
            const storedHash = secretKey.subarray(dkPkeLen + pkLen, skLen - 32);
            if (!equalBytes(ekEmbedded, ek) || !equalBytes(storedHash, publicKeyHash))
              throw new Error("ML-KEM.decapsulate: secretKey does not match prepared publicKey");
            const sponge = newSponge2();
            try {
              return decapsCore(cipherText, secretKey, tHat, A, null, publicKeyHash, sponge);
            } finally {
              cleanSponge2(sponge);
            }
          },
          clean: () => {
            if (!cleaned) {
              cleanBytes(tHat, A);
              cleaned = true;
            }
          }
        });
      }
    });
  }
  var ml_kem1024 = /* @__PURE__ */ (() => createKyber(PARAMS2[1024], {
    cPackU: compressPack11,
    uDecompU: unpackDecompress11,
    cPackV: compressPack5,
    uDecompV: unpackDecompress5,
    cbd1: sampleCBD2
  }))();

  // src/qssl.ts
  var QError = class extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  };
  var MAGIC = "QSSL1";
  var SUITE = "QSSL1-MLKEM1024-MLDSA87-AES256GCM-SHA3256";
  var CLIENT_HELLO = 1;
  var SERVER_HELLO = 2;
  var RECORD = 16;
  var ERROR = 127;
  var OPEN = 1;
  var OPENED = 2;
  var RESET = 3;
  var DATA = 4;
  var EOF = 5;
  var WINDOW = 6;
  var CTRL = 7;
  var PING = 16;
  var PONG = 17;
  var REKEY = 18;
  var GOAWAY = 19;
  var AUTH = 20;
  var AUTH_OK = 21;
  var MAX_DATA = 32 * 1024;
  var MAX_JSON = 64 * 1024;
  var WIN = 256 * 1024;
  var MAX_WIN = 4 << 20;
  var MAX_OUTER = 1 + 25 + 32 + 7 + MAX_JSON + 65535 + 16;
  var utf8 = new TextEncoder();
  var text = new TextDecoder();
  var u32 = (n) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, n);
    return b;
  };
  function concat(...a) {
    const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
    let p = 0;
    for (const x of a) {
      o.set(x, p);
      p += x.length;
    }
    return o;
  }
  var lp = (b) => {
    const x = typeof b === "string" ? utf8.encode(b) : b;
    return concat(u32(x.length), x);
  };
  var equal = (a, b) => {
    let d = a.length ^ b.length;
    for (let i = 0; i < a.length && i < b.length; i++) d |= a[i] ^ b[i];
    return d === 0;
  };
  function b64(b) {
    let s = "";
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
    return btoa(s);
  }
  var b64u = (b) => b64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  var unb64u = (s) => {
    if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new QError(14, "bad base64url");
    return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  };
  var json = (o) => utf8.encode(JSON.stringify(o));
  var parse = (b) => {
    try {
      const o = JSON.parse(text.decode(b));
      if (o && typeof o === "object") return o;
    } catch {
    }
    throw new QError(14, "bad JSON");
  };
  var errorOf = (m) => new QError(typeof m.error === "number" ? m.error : 14, String(m.message ?? m.name ?? "refused"));
  function addressOf(pk) {
    const abc = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
    const p = concat(new Uint8Array([58]), sha3_256(pk).subarray(0, 20)), raw = concat(p, sha3_256(sha3_256(p)).subarray(0, 4));
    let n = 0n, s = "";
    for (const b of raw) n = n << 8n | BigInt(b);
    while (n > 0n) {
      s = abc[Number(n % 58n)] + s;
      n /= 58n;
    }
    return s;
  }
  function expand(prk, label, n) {
    let t2 = new Uint8Array(0), out = new Uint8Array(0);
    for (let i = 1; out.length < n; i++) {
      t2 = hmac(sha3_256, prk, concat(t2, utf8.encode(label), new Uint8Array([i])));
      out = concat(out, t2);
    }
    return out.slice(0, n);
  }
  var finished = (key, th) => hmac(sha3_256, key, concat(utf8.encode("QSSL1 stream finished"), th));
  function helloClient(nodeId) {
    const k = ml_kem1024.keygen(), cr = crypto.getRandomValues(new Uint8Array(32));
    return {
      hello: JSON.stringify({ v: MAGIC, suite: SUITE, cr: b64u(cr), id: nodeId, idType: "node", ek: b64u(k.publicKey) }),
      finish(j) {
        const f = (n, len) => {
          const b = typeof j[n] === "string" ? unb64u(j[n]) : new Uint8Array(0);
          if (b.length !== len) throw new QError(14, "bad field " + n);
          return b;
        };
        const sr = f("sr", 32), sid = f("sid", 16), ct = f("ct", 1568), pk = f("pk", 2592), sig = f("sig", 4627);
        if (j.addr !== nodeId || addressOf(pk) !== nodeId) throw new QError(3, "identity mismatch");
        const th = sha3_256(concat(utf8.encode("QSSL1 transcript"), lp(MAGIC), lp(SUITE), cr, lp(nodeId), lp("node"), lp(k.publicKey), sr, sid, lp(ct), lp(nodeId), lp(pk), new Uint8Array([j.public === true ? 1 : 0]), lp(String(j.ref ?? ""))));
        if (!ml_dsa87.verify(sig, concat(utf8.encode("QSSL1 server signature"), th), pk)) throw new QError(3, "bad signature");
        const ss = ml_kem1024.decapsulate(ct, k.secretKey);
        k.secretKey.fill(0);
        return { sid, th, ss };
      }
    };
  }
  var u64 = (n) => {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setBigUint64(0, BigInt(n));
    return b;
  };
  async function gcm(key, iv, sid, dir, seq, flags) {
    const n = iv.slice(), s = u64(seq);
    for (let i = 0; i < 8; i++) n[4 + i] ^= s[i];
    return [await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt", "decrypt"]), { name: "AES-GCM", iv: n, additionalData: concat(utf8.encode("QSSL1 record"), sid, new Uint8Array([dir]), s, new Uint8Array([flags])) }];
  }
  async function sealRecord(key, iv, sid, dir, seq, plain, cf) {
    const [k, p] = await gcm(key, iv, sid, dir, seq, cf ? 1 : 0);
    return concat(sid, u64(seq), new Uint8Array([cf ? 1 : 0]), cf ?? new Uint8Array(0), new Uint8Array(await crypto.subtle.encrypt(p, k, plain)));
  }
  async function openRecord(key, iv, sid, dir, seq, w) {
    if (w.length < 41 || !equal(w.subarray(0, 16), sid) || !equal(w.subarray(16, 24), u64(seq)) || w[24] !== 0) throw new QError(14, "bad record");
    const [k, p] = await gcm(key, iv, sid, dir, seq, 0);
    try {
      return new Uint8Array(await crypto.subtle.decrypt(p, k, w.subarray(25)));
    } catch {
      throw new QError(14, "decryption failed");
    }
  }
  var Direction = class {
    constructor(sid, dir, secret) {
      this.sid = sid;
      this.dir = dir;
      this.secret = secret;
    }
    seq = 0;
    records = 0;
    bytes = 0;
    since = Date.now();
    key;
    iv = new Uint8Array(12);
    get needRekey() {
      return this.records >= 9e5 || this.bytes >= 900 * 1024 * 1024 || Date.now() - this.since >= 50 * 6e4;
    }
    async cipher() {
      if (!this.key) {
        const k = expand(this.secret, "QSSL1 stream key", 32);
        this.key = await crypto.subtle.importKey("raw", k, "AES-GCM", false, ["encrypt", "decrypt"]);
        k.fill(0);
        this.iv = expand(this.secret, "QSSL1 stream iv", 12);
      }
      return this.key;
    }
    params(flags) {
      const s = new Uint8Array(8);
      new DataView(s.buffer).setBigUint64(0, BigInt(this.seq));
      const n = this.iv.slice();
      for (let i = 0; i < 8; i++) n[4 + i] ^= s[i];
      return { name: "AES-GCM", iv: n, additionalData: concat(utf8.encode("QSSL1 record"), this.sid, new Uint8Array([this.dir]), s, new Uint8Array([flags])) };
    }
    advance(type, n) {
      this.seq++;
      this.records++;
      this.bytes += n;
      if (type !== REKEY) return;
      const next = expand(this.secret, "QSSL1 stream next", 32);
      this.secret.fill(0);
      this.secret = next;
      this.key = void 0;
      this.records = this.bytes = 0;
      this.since = Date.now();
    }
    async seal(type, stream, payload, cf) {
      const k = await this.cipher(), flags = cf ? 1 : 0, s = new Uint8Array(8);
      new DataView(s.buffer).setBigUint64(0, BigInt(this.seq));
      const plain = concat(new Uint8Array([type]), u32(stream), new Uint8Array(2), payload);
      const ct = new Uint8Array(await crypto.subtle.encrypt(this.params(flags), k, plain));
      this.advance(type, plain.length);
      return outer(RECORD, concat(this.sid, s, new Uint8Array([flags]), cf ?? new Uint8Array(0), ct));
    }
    async open(w, cf) {
      const k = await this.cipher(), first = this.seq === 0, p = first ? 57 : 25;
      if (w.length < p + 16 || !equal(w.subarray(0, 16), this.sid) || new DataView(w.buffer, w.byteOffset).getBigUint64(16) !== BigInt(this.seq) || w[24] !== (first ? 1 : 0)) throw new QError(14, "record out of order");
      if (first && (!cf || !equal(w.subarray(25, 57), cf))) throw new QError(14, "finished mismatch");
      if (this.records >= 1 << 20 || this.bytes >= 1 << 30) throw new QError(14, "peer did not rekey");
      let x;
      try {
        x = new Uint8Array(await crypto.subtle.decrypt(this.params(w[24]), k, w.subarray(p)));
      } catch {
        throw new QError(14, "decryption failed");
      }
      const d = new DataView(x.buffer), type = x[0], pad = x.length < 7 ? 1e9 : d.getUint16(5), n = x.length - 7 - pad;
      if (n < 0 || n > (type === DATA ? MAX_DATA : MAX_JSON) || x.subarray(x.length - pad).some((b) => b !== 0)) throw new QError(14, "bad frame");
      this.advance(type, x.length);
      return { type, stream: d.getUint32(1), payload: x.subarray(7, 7 + n) };
    }
  };
  var outer = (type, body) => concat(u32(1 + body.length), new Uint8Array([type]), body);
  var Wire = class _Wire {
    constructor(ws) {
      this.ws = ws;
      ws.onmessage = (e) => {
        if (!this.error) this.feed(new Uint8Array(e.data));
      };
      ws.onclose = () => this.fail(new QError(0, "connection closed"));
      ws.onerror = () => this.fail(new QError(0, "connection failed"));
    }
    buf = new Uint8Array(0);
    queue = [];
    want;
    error;
    static dial(url) {
      return new Promise((ok, no) => {
        const ws = new WebSocket(url);
        ws.binaryType = "arraybuffer";
        const t2 = setTimeout(() => {
          no(new QError(0, "connect timeout"));
          ws.close();
        }, 12e3);
        ws.onopen = () => {
          clearTimeout(t2);
          ok(new _Wire(ws));
        };
        ws.onerror = ws.onclose = () => {
          clearTimeout(t2);
          no(new QError(0, "cannot connect"));
        };
      });
    }
    feed(d) {
      this.buf = this.buf.length ? concat(this.buf, d) : d;
      let p = 0;
      while (this.buf.length - p >= 5) {
        const n = new DataView(this.buf.buffer, this.buf.byteOffset).getUint32(p);
        if (n < 1 || n > MAX_OUTER) return this.fail(new QError(14, "bad frame length"));
        if (this.buf.length - p < 4 + n) break;
        this.queue.push([this.buf[p + 4], this.buf.slice(p + 5, p + 4 + n)]);
        p += 4 + n;
      }
      this.buf = this.buf.subarray(p);
      this.wake();
    }
    wake() {
      const w = this.want;
      this.want = void 0;
      w?.();
    }
    fail(e) {
      if (this.error) return;
      this.error = e;
      this.ws.close();
      this.wake();
    }
    async next() {
      while (!this.queue.length) {
        if (this.error) throw this.error;
        await new Promise((r) => {
          this.want = r;
        });
      }
      return this.queue.shift();
    }
    send(b) {
      if (!this.error) this.ws.send(b);
    }
  };
  var Stream = class {
    constructor(c, id) {
      this.c = c;
      this.id = id;
    }
    /** 收到的数据块；undefined = 结束。 */
    q = [];
    wakeUp;
    window = WIN;
    consumed = 0;
    recvLeft = WIN;
    sendLeft = WIN;
    opened = false;
    ended = false;
    error;
    push(b) {
      this.q.push(b);
      this.notify();
    }
    notify() {
      const w = this.wakeUp;
      this.wakeUp = void 0;
      w?.();
    }
    wait() {
      return new Promise((r) => {
        this.wakeUp = r;
      });
    }
    async ready() {
      while (!this.opened) {
        if (this.error) throw this.error;
        await this.wait();
      }
    }
    async read() {
      while (!this.q.length) {
        if (this.error) throw this.error;
        if (this.ended) return void 0;
        await this.wait();
      }
      const b = this.q.shift();
      this.consumed += b.length;
      if (this.consumed >= this.window / 4 && !this.ended) {
        let give = this.consumed;
        this.consumed = 0;
        if (!this.q.length && this.window < MAX_WIN) {
          give += this.window;
          this.window *= 2;
        }
        this.recvLeft += give;
        this.c.send(WINDOW, this.id, u32(give));
      }
      return b;
    }
    async write(b) {
      for (let off = 0; off < b.length; ) {
        while (this.sendLeft <= 0) {
          if (this.error) throw this.error;
          await this.wait();
        }
        if (this.error) throw this.error;
        const n = Math.min(16384, b.length - off, this.sendLeft);
        this.sendLeft -= n;
        this.c.send(DATA, this.id, b.slice(off, off + n));
        off += n;
      }
    }
    eof() {
      this.c.send(EOF, this.id, new Uint8Array(0));
    }
    reset() {
      if (this.ended || this.error) return;
      this.error = new QError(19, "cancelled");
      this.c.streams.delete(this.id);
      this.c.send(RESET, this.id, json({ error: 19, message: "cancelled" }));
      this.notify();
    }
  };
  var Conn = class _Conn {
    constructor(w, tx2, rx, nodeId, expiresAt) {
      this.w = w;
      this.tx = tx2;
      this.rx = rx;
      this.nodeId = nodeId;
      this.expiresAt = expiresAt;
      this.beat = setInterval(() => {
        const idle = Date.now() - this.last;
        if (idle > 6e4) this.close(new QError(0, "connection lost"));
        else if (idle > 2e4) this.send(PING, 0, new Uint8Array(8));
      }, 5e3);
      void this.loop();
    }
    streams = /* @__PURE__ */ new Map();
    nextId = 1;
    tail = Promise.resolve();
    beat;
    last = Date.now();
    why;
    /** nodeId = 期望的网关身份；对方不能证明自己持有它的私钥时抛错，不会发送任何请求。 */
    static async connect(host, port, nodeId) {
      const w = await Wire.dial(`ws://${host}:${port}/qssl`);
      const timer = setTimeout(() => w.fail(new QError(0, "handshake timeout")), 3e4);
      try {
        const h = helloClient(nodeId);
        w.send(utf8.encode("QSSLS/1\n"));
        w.send(outer(CLIENT_HELLO, utf8.encode(h.hello)));
        const { sid, th, ss } = h.finish(parse(await expect(w, SERVER_HELLO))), prk = hmac(sha3_256, th, ss);
        ss.fill(0);
        const tx2 = new Direction(sid, 0, expand(prk, "QSSL1 stream c2s", 32)), rx = new Direction(sid, 1, expand(prk, "QSSL1 stream s2c", 32));
        w.send(await tx2.seal(AUTH, 0, json({ anonymous: true }), finished(expand(prk, "QSSL1 stream client finished", 32), th)));
        const a = await rx.open(await expect(w, RECORD), finished(expand(prk, "QSSL1 stream server finished", 32), th)), m = parse(a.payload);
        prk.fill(0);
        if (a.type !== AUTH_OK) throw errorOf(m);
        return new _Conn(w, tx2, rx, nodeId, Number(m.expiresAt));
      } catch (e) {
        w.fail(e instanceof QError ? e : new QError(14, String(e)));
        throw e;
      } finally {
        clearTimeout(timer);
      }
    }
    get closed() {
      return !!this.why;
    }
    send(type, stream, p) {
      this.tail = this.tail.then(async () => {
        if (this.why) return;
        if (this.tx.needRekey) this.w.send(await this.tx.seal(REKEY, 0, new Uint8Array(0)));
        this.w.send(await this.tx.seal(type, stream, p));
      }).catch((e) => this.close(e instanceof QError ? e : new QError(14, String(e))));
    }
    async open(req) {
      if (this.why) throw this.why;
      const s = new Stream(this, this.nextId);
      this.nextId += 2;
      this.streams.set(s.id, s);
      this.send(OPEN, s.id, json(req));
      await s.ready();
      return s;
    }
    async loop() {
      try {
        while (!this.why) {
          const [t2, b] = await this.w.next();
          if (t2 !== RECORD) throw new QError(14, "unexpected frame");
          const f = await this.rx.open(b);
          this.last = Date.now();
          this.handle(f);
        }
      } catch (e) {
        this.close(e instanceof QError ? e : new QError(14, String(e)));
      }
    }
    handle(f) {
      if (f.type === PING) return this.send(PONG, 0, f.payload);
      if (f.type === PONG || f.type === REKEY) return;
      if (f.type === GOAWAY) throw errorOf(parse(f.payload));
      if (![OPENED, RESET, DATA, EOF, WINDOW, CTRL].includes(f.type)) throw new QError(14, "unknown frame");
      const s = this.streams.get(f.stream);
      if (!s) {
        if (f.stream % 2 === 0 || f.stream >= this.nextId) throw new QError(14, "unknown stream");
        return;
      }
      if (f.type === OPENED) s.opened = true;
      else if (f.type === DATA) {
        if (s.ended || (s.recvLeft -= f.payload.length) < 0) throw new QError(14, "window exceeded");
        if (f.payload.length) return s.push(f.payload);
      } else if (f.type === EOF) {
        s.ended = true;
        this.streams.delete(s.id);
      } else if (f.type === WINDOW) {
        if (f.payload.length !== 4) throw new QError(14, "bad window");
        s.sendLeft += new DataView(f.payload.buffer, f.payload.byteOffset).getUint32(0);
        if (s.sendLeft > MAX_WIN) throw new QError(14, "bad window");
      } else if (f.type === RESET) {
        s.error = errorOf(parse(f.payload));
        this.streams.delete(s.id);
      }
      s.notify();
    }
    close(why = new QError(0, "closed")) {
      if (this.why) return;
      this.why = why;
      clearInterval(this.beat);
      this.w.fail(why);
      for (const s of this.streams.values()) {
        s.error ??= why;
        s.notify();
      }
      this.streams.clear();
    }
  };
  async function expect(w, type) {
    const [t2, b] = await w.next();
    if (t2 === ERROR) throw errorOf(parse(b));
    if (t2 !== type) throw new QError(14, "unexpected frame");
    return b;
  }

  // src/config.ts
  var CHAIN = ["http://45.92.158.123:9080", "http://192.131.142.226:9080", "http://23.238.114.155:9080", "http://104.128.190.31:9080", "http://104.223.85.211:9080"];
  var DOMAINS = { "qccio.com": "qccio", "osnsg.com": "osnsg" };

  // src/site.ts
  function parseAddress(s) {
    const m = /^(?:httpqs:\/\/)?(?:(Q[1-9A-HJ-NP-Za-km-z]{30,36})@)?(\[[0-9a-fA-F:.]+\]|[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?)(?::(\d{1,5}))?(\/[^\s]*)?$/.exec(s.trim());
    if (!m) return null;
    const host = m[2].toLowerCase(), path = m[4] ?? "/", port = m[3] ? Number(m[3]) : 8443;
    if (!m[1] && !m[3] && !host.startsWith("[") && !/^[\d.]+$/.test(host)) {
      const p = host.split(".");
      if (p.length === 2) return { host: "", port: 0, node: "", path, name: host, alias: "" };
      const tag = DOMAINS[p.slice(1).join(".")];
      if (tag) return { host: "", port: 0, node: "", path, name: `${p[0]}.${tag}`, alias: host };
      return null;
    }
    return port < 1 || port > 65535 ? null : { host, port, node: m[1] ?? "", path, name: "", alias: "" };
  }
  var formatAddress = (a) => a.name ? `httpqs://${a.alias || a.name}${a.path}` : `httpqs://${a.node ? a.node + "@" : ""}${a.host}:${a.port}${a.path}`;
  var MAX_BODY = 300 * 1024 * 1024;
  var ascii = new TextEncoder();
  var latin = new TextDecoder("latin1");
  var Site = class {
    constructor(host, port, node, vhost = "") {
      this.host = host;
      this.port = port;
      this.node = node;
      this.vhost = vhost;
    }
    conn;
    opening;
    bytes = 0;
    connectMs = 0;
    /** 断开后下次请求自动重连，每次都重新核对身份。 */
    async connect() {
      if (this.conn && !this.conn.closed) return this.conn;
      this.opening ??= (async () => {
        const t2 = performance.now();
        try {
          this.conn = await Conn.connect(this.host, this.port, this.node);
          this.connectMs = Math.round(performance.now() - t2);
          return this.conn;
        } finally {
          this.opening = void 0;
        }
      })();
      return this.opening;
    }
    close() {
      this.conn?.close();
    }
    async request(path, init = {}, progress) {
      const method = init.method ?? "GET";
      if (!/^(GET|HEAD|POST|PUT|PATCH|DELETE)$/.test(method) || !/^\/[\x21-\x7e]*$/.test(path)) throw new QError(5, "bad request");
      const s = await (await this.connect()).open({ kind: "http" });
      try {
        let head = `${method} ${path} HTTP/1.1\r
Host: ${this.vhost || `${this.host}:${this.port}`}\r
Accept: */*\r
Accept-Language: ${navigator.language}\r
User-Agent: ${navigator.userAgent}\r
`;
        for (const [k, v] of Object.entries(init.headers ?? {})) if (/^(content-type|accept|x-[a-z0-9-]+)$/i.test(k) && !/[\r\n\0]/.test(v)) head += `${k}: ${v}\r
`;
        if (init.body) head += `Content-Length: ${init.body.length}\r
`;
        await s.write(ascii.encode(head + "\r\n"));
        if (init.body) await s.write(init.body);
        s.eof();
        const parts = [];
        let n = 0, total = 0;
        for (let b; b = await s.read(); ) {
          parts.push(b);
          n += b.length;
          this.bytes += b.length;
          if (n > MAX_BODY) throw new QError(15, "response too large");
          if (!total) {
            const m = /\r\ncontent-length:[ \t]*(\d+)/i.exec(latin.decode(parts[0]));
            total = m ? Number(m[1]) : -1;
          }
          progress?.(n, total);
        }
        return decode(concat(...parts), method === "HEAD");
      } finally {
        s.reset();
      }
    }
  };
  function decode(raw, noBody) {
    let e = -1;
    for (let i = 0; i + 3 < raw.length && i < 65536; i++) if (raw[i] === 13 && raw[i + 1] === 10 && raw[i + 2] === 13 && raw[i + 3] === 10) {
      e = i;
      break;
    }
    const lines = e < 0 ? [] : latin.decode(raw.subarray(0, e)).split("\r\n"), m = /^HTTP\/1\.[01] (\d{3})/.exec(lines[0] ?? "");
    if (!m) throw new QError(17, "bad response");
    const headers = /* @__PURE__ */ new Map();
    for (const l of lines.slice(1)) {
      const p = l.indexOf(":");
      if (p > 0) headers.set(l.slice(0, p).toLowerCase(), l.slice(p + 1).trim());
    }
    let body = raw.slice(e + 4);
    if (noBody) body = new Uint8Array(0);
    else if (/chunked/i.test(headers.get("transfer-encoding") ?? "")) body = unchunk(body);
    else if (headers.has("content-length") && Number(headers.get("content-length")) !== body.length) throw new QError(17, "incomplete response");
    return { status: Number(m[1]), headers, body, type: (headers.get("content-type") ?? "application/octet-stream").split(";")[0].trim().toLowerCase() };
  }
  function unchunk(b) {
    const out = [];
    for (let p = 0; ; ) {
      let q = p;
      while (q < b.length && b[q] !== 13) q++;
      const size = latin.decode(b.subarray(p, q)).split(";")[0].trim(), n = /^[0-9a-f]{1,8}$/i.test(size) ? parseInt(size, 16) : -1;
      if (n < 0 || q + 2 + n > b.length) throw new QError(17, "incomplete response");
      if (n === 0) return concat(...out);
      out.push(b.subarray(q + 2, q + 2 + n));
      p = q + 2 + n + 2;
    }
  }

  // src/page.ts
  var BASE = "http://qcc-site.invalid";
  var dec = new TextDecoder();
  var local = (ref, base) => {
    try {
      const u = new URL(ref, base);
      return u.origin === BASE ? u.pathname + u.search : null;
    } catch {
      return null;
    }
  };
  var dataUrl = (r) => `data:${r.type};base64,${b64(r.body)}`;
  var Loader = class {
    constructor(site) {
      this.site = site;
    }
    cache = /* @__PURE__ */ new Map();
    /** 没有取到或被阻止的资源。 */
    problems = [];
    get(path) {
      let p = this.cache.get(path);
      if (!p) {
        p = this.site.request(path);
        this.cache.set(path, p);
        p.catch(() => this.cache.delete(path));
      }
      return p;
    }
    async asset(ref, base) {
      if (/^(data|blob|about|javascript):/i.test(ref) || ref.startsWith("#") || !ref.trim()) return null;
      const path = local(ref, base);
      try {
        if (!path) throw 0;
        const r = await this.get(path);
        if (r.status === 200) return r;
      } catch {
      }
      this.problems.push(path ?? ref);
      return null;
    }
    async image(ref, base) {
      const r = await this.asset(ref, base);
      return r && /^(image|font|audio|video)\//.test(r.type) ? dataUrl(r) : null;
    }
    /** 样式里的 @import 与 url(...)。 */
    async css(text2, base, depth = 0) {
      if (depth < 4) text2 = await replace(text2, /@import\s+(?:url\()?\s*["']?([^"')\s;]+)["']?\s*\)?([^;]*);/g, async (m) => {
        const r = await this.asset(m[1], base);
        if (!r) return "";
        const t2 = await this.css(dec.decode(r.body), new URL(m[1], base).href, depth + 1);
        return m[2].trim() ? `@media ${m[2].trim()}{${t2}}` : t2;
      });
      return replace(text2, /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]*))\s*\)/g, async (m) => {
        const ref = m[1] ?? m[2] ?? m[3];
        if (/^data:/i.test(ref) || ref.startsWith("#")) return m[0];
        const r = await this.asset(ref, base);
        return r ? `url("${dataUrl(r)}")` : 'url("data:,")';
      });
    }
    async html(source, path, shim) {
      const doc = new DOMParser().parseFromString(source, "text/html"), base = new URL(doc.querySelector("base[href]")?.getAttribute("href") ?? "", BASE + path).href, jobs = [];
      const each = (sel, f) => doc.querySelectorAll(sel).forEach((e) => {
        jobs.push(f(e));
      });
      doc.querySelectorAll("base,meta[http-equiv],link[rel~=preload],link[rel~=modulepreload],link[rel~=prefetch],link[rel~=preconnect],link[rel~=dns-prefetch],link[rel~=manifest]").forEach((e) => e.remove());
      each("link[rel~=stylesheet][href]", async (e) => {
        const ref = e.getAttribute("href"), r = await this.asset(ref, base), s2 = doc.createElement("style");
        if (r) s2.textContent = (await this.css(dec.decode(r.body), new URL(ref, base).href)).replace(/<\/style/gi, "<\\/style");
        if (e.hasAttribute("media")) s2.setAttribute("media", e.getAttribute("media"));
        e.replaceWith(s2);
      });
      each("link[rel~=icon],link[rel=apple-touch-icon]", async (e) => e.remove());
      each("style", async (e) => {
        e.textContent = await this.css(e.textContent ?? "", base);
      });
      each('[style*="url("]', async (e) => e.setAttribute("style", await this.css(e.getAttribute("style"), base)));
      each("script[src]", async (e) => {
        const r = await this.asset(e.getAttribute("src"), base);
        if (r) e.setAttribute("src", `data:text/javascript;charset=utf-8;base64,${b64(r.body)}`);
        else e.removeAttribute("src");
        e.removeAttribute("integrity");
        e.removeAttribute("crossorigin");
      });
      each("img[src],source[src],video[src],audio[src],video[poster],image[href]", async (e) => {
        for (const a of ["src", "poster", "href"]) if (e.hasAttribute(a) && !/^data:/i.test(e.getAttribute(a))) {
          const u = await this.image(e.getAttribute(a), base);
          if (u) e.setAttribute(a, u);
          else e.removeAttribute(a);
        }
        e.removeAttribute("srcset");
      });
      each("source[srcset]", async (e) => e.remove());
      each("iframe,object,embed", async (e) => {
        this.problems.push(e.getAttribute("src") ?? e.tagName);
        e.remove();
      });
      await Promise.all(jobs);
      const s = doc.createElement("script");
      s.textContent = shim;
      doc.head.prepend(s);
      return "<!DOCTYPE html>\n" + doc.documentElement.outerHTML;
    }
  };
  async function replace(s, re, f) {
    const ms = [...s.matchAll(re)], rs = await Promise.all(ms.map(f));
    let o = "", p = 0;
    ms.forEach((m, i) => {
      o += s.slice(p, m.index) + rs[i];
      p = m.index + m[0].length;
    });
    return o + s.slice(p);
  }

  // src/oldssl.ts
  var ascii2 = new TextEncoder();
  var dec2 = new TextDecoder();
  async function getJson(base, nodeId, path, ms = 1e4) {
    const post = async (p, body, type) => {
      let r;
      try {
        r = await fetch(base + p, { method: "POST", body, headers: { "Content-Type": type }, signal: AbortSignal.timeout(ms), credentials: "omit", cache: "no-store", redirect: "error" });
      } catch {
        throw new QError(0, "cannot reach " + base);
      }
      if (!r.ok) throw new QError(r.status === 429 ? 11 : 14, "HTTP " + r.status);
      return new Uint8Array(await r.arrayBuffer());
    };
    const h = helloClient(nodeId), { sid, th, ss } = h.finish(JSON.parse(dec2.decode(await post("/v1/qssl/hello", h.hello, "application/json"))));
    const prk = hmac(sha3_256, th, ss), k = (l, n) => expand(prk, l, n);
    ss.fill(0);
    const cf = hmac(sha3_256, k("QSSL1 finished", 32), concat(ascii2.encode("QSSL1 client finished"), th));
    const wire = await sealRecord(k("QSSL1 c2s key", 32), k("QSSL1 c2s iv", 12), sid, 0, 0, ascii2.encode(`GET ${path} HTTP/1.1\r
\r
`), cf);
    const plain = await openRecord(k("QSSL1 s2c key", 32), k("QSSL1 s2c iv", 12), sid, 1, 0, await post("/v1/qssl/rec", wire, "application/octet-stream"));
    const t2 = dec2.decode(plain), i = t2.indexOf("\r\n\r\n");
    if (i < 0 || !/^HTTP\/1\.1 200/.test(t2)) throw new QError(17, "namespace node: " + t2.slice(0, 60));
    return JSON.parse(t2.slice(i + 4));
  }

  // src/chain.ts
  var ChainError = class extends Error {
    constructor(kind, message) {
      super(message);
      this.kind = kind;
    }
  };
  var dec3 = new TextDecoder();
  var HEX = /^[0-9a-f]{64}$/;
  var ADDR = /^Q[1-9A-HJ-NP-Za-km-z]{33}$/;
  var V4 = /^(\d{1,3}\.){3}\d{1,3}$/;
  var hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  var cache = /* @__PURE__ */ new Map();
  var entries = /* @__PURE__ */ new Map();
  function chainEntry(s) {
    if (/^httpqs:/.test(s) || s.includes("@")) {
      const a = parseAddress(s);
      return a && !a.name && a.node ? `httpqs://${a.node}@${a.host}:${a.port}/` : null;
    }
    const m = /^(?:http:\/\/)?(\[[0-9a-fA-F:]+\]|[A-Za-z0-9.-]+)(?::(\d{1,5}))?\/?$/.exec(s), port = Number(m?.[2] ?? 9080);
    return m && port > 0 && port < 65536 ? `http://${m[1].toLowerCase()}:${port}` : null;
  }
  function gather(jobs, enough, grace = 1e3) {
    return new Promise((done) => {
      const got = [];
      let left = jobs.length, t2;
      const end = () => {
        clearTimeout(t2);
        done([...got]);
      }, step = () => {
        if (--left === 0) end();
        else if (got.length >= enough && !t2) t2 = setTimeout(end, grace);
      };
      if (!left) end();
      for (const j of jobs) j.then((v) => {
        got.push(v);
        step();
      }, step);
    });
  }
  var within = (p, ms) => new Promise((ok, no) => {
    const t2 = setTimeout(() => no(new QError(0, "timeout")), ms);
    p.then((v) => {
      clearTimeout(t2);
      ok(v);
    }, (e) => {
      clearTimeout(t2);
      no(e);
    });
  });
  async function fetchChain(u, path) {
    if (u.startsWith("http:")) {
      const r2 = await fetch(u + path, { signal: AbortSignal.timeout(8e3), credentials: "omit", cache: "no-store", redirect: "error" });
      if (!r2.ok) throw new QError(17, "HTTP " + r2.status);
      return r2.json();
    }
    let s = entries.get(u);
    if (!s) {
      const a = parseAddress(u);
      entries.set(u, s = new Site(a.host, a.port, a.node));
    }
    const r = await within(s.request(path), 12e3);
    if (r.status !== 200) throw new QError(17, "HTTP " + r.status);
    return JSON.parse(dec3.decode(r.body));
  }
  async function ask(chain, path) {
    const ok = await gather(chain.map((u) => fetchChain(u, path)), quorum(chain));
    if (ok.length < quorum(chain)) throw new ChainError("offline", `${ok.length}/${chain.length}`);
    return ok;
  }
  var quorum = (chain) => Math.floor(chain.length / 2) + 1;
  function count(items, key) {
    const m = /* @__PURE__ */ new Map();
    for (const v of items) {
      const k = key(v), e = m.get(k);
      if (e) e.n++;
      else m.set(k, { n: 1, v });
    }
    return m;
  }
  async function tx(chain, hash2) {
    if (!HEX.test(hash2)) throw new ChainError("disagree", "bad tx hash");
    const open = (v) => typeof v === "string" ? JSON.parse(v) : v, got = [];
    for (const r of await ask(chain, "/v1/hash/" + hash2)) {
      if (r.ok !== true) continue;
      const t2 = open(open(r.data).tx);
      if (t2.txHash !== hash2 || typeof t2.from !== "string" || !Array.isArray(t2.payload)) continue;
      const raw = Uint8Array.from(t2.payload, (b) => b & 255), p = String(t2.payloadForHash).split("|");
      if (p.length !== 5 || p[0] !== "QCCData" || p[1] !== t2.from || p[3] !== hex(sha3_256(raw)) || hex(sha3_256(new TextEncoder().encode(t2.payloadForHash))) !== hash2) continue;
      got.push({ from: t2.from, text: dec3.decode(raw) });
    }
    const best = [...count(got, (g) => g.from + "\n" + g.text).values()].find((e) => e.n >= quorum(chain));
    if (!best) throw new ChainError("disagree", "transaction " + hash2.slice(0, 8));
    return { from: best.v.from, doc: JSON.parse(best.v.text) };
  }
  async function nodeList(chain, hash2, appId, publisher) {
    const t2 = await tx(chain, hash2);
    if (t2.from !== publisher || t2.doc.protocol !== "qcc-name-nodes" || t2.doc.appId !== appId || !Array.isArray(t2.doc.nodes)) throw new ChainError("nodes", appId);
    const nodes = [];
    for (const n of t2.doc.nodes) {
      if (!ADDR.test(n?.nodeId) || typeof n.ip !== "string" || !Number.isInteger(n.port) || n.port < 1 || n.port > 65535) continue;
      if (V4.test(n.ip)) nodes.push({ nodeId: n.nodeId, host: n.ip, port: n.port, role: String(n.role), priority: Number.isInteger(n.priority) ? n.priority : 100 });
      else if (/^[0-9a-fA-F:]+$/.test(n.ip)) nodes.push({ nodeId: n.nodeId, host: `[${n.ip}]`, port: n.port, role: String(n.role), priority: Number.isInteger(n.priority) ? n.priority : 100 });
    }
    return { ttl: Number.isInteger(t2.doc.ttlSeconds) ? t2.doc.ttlSeconds : 600, nodes };
  }
  async function resolve(chain, name, alias = "", fresh = false) {
    if (!chain.length) throw new ChainError("setup", "");
    const old = cache.get(name);
    let r = !fresh && old && Date.now() < old.until ? old : await lookup(chain, name);
    if (alias && !r.domains.includes(alias)) throw new ChainError("alias", alias);
    return r;
  }
  async function lookup(chain, name) {
    const tag = name.slice(name.indexOf(".") + 1), need = quorum(chain);
    const [apps, spaces] = await Promise.all([ask(chain, "/v1/dns/app/" + name), ask(chain, "/v1/dns/namespace/" + tag)]);
    const cands = apps.flatMap((a) => a.found === true && Array.isArray(a.data?.candidates) ? a.data.candidates : []);
    const agreed = [...count(cands, (c2) => `${c2.from}|${c2.appTx}|${c2.nodesTx}`).values()].filter((e) => e.n >= need);
    if (!agreed.length) {
      if (apps.filter((a) => a.ok === true && a.found === false).length >= need) throw new ChainError("unknown", name);
      throw new ChainError("disagree", name);
    }
    const ns = [...count(spaces.filter((s) => s.found === true), (s) => `${s.data.tagOwner}|${s.data.namespace?.from}|${s.data.namespace?.nodesTx}`).values()].find((e) => e.n >= need);
    if (!ns || ns.v.data.namespace.from !== ns.v.data.tagOwner) throw new ChainError("disagree", "namespace." + tag);
    const tagOwner = ns.v.data.tagOwner;
    const registry = (await nodeList(chain, ns.v.data.namespace.nodesTx, "namespace." + tag, tagOwner)).nodes.filter((n) => n.role === "name");
    const verify = async (address) => (await gather(registry.map((n) => getJson(`http://${n.host}:${n.port}`, n.nodeId, `/v1/verify?name=${encodeURIComponent(name)}&address=${address}`)), Math.floor(registry.length / 2) + 1)).filter((a) => a.name === name);
    const answers = await verify(agreed[0].v.from);
    const holders = count(answers, (a) => a.status === "NOT_FOUND" ? "" : String(a.address)), min = Math.min(2, registry.length), top = [...holders.entries()].sort((a, b) => b[1].n - a[1].n)[0];
    if (!top || top[1].n < min) throw new ChainError("offline", `namespace ${top?.[1].n ?? 0}/${registry.length}`);
    if (holders.size > 1 && top[1].n < Math.floor(registry.length / 2) + 1) throw new ChainError("disagree", "namespace." + tag);
    if (!top[0]) throw new ChainError("unregistered", name);
    const mine = agreed.find((c2) => c2.v.from === top[0]);
    if (!mine) throw new ChainError("owner", top[0]);
    const valid = mine === agreed[0] ? answers.filter((a) => a.match === true).length : (await verify(top[0])).filter((a) => a.match === true).length;
    if (valid < min) throw answers.some((a) => a.status === "UNVERIFIED") ? new ChainError("offline", "namespace") : new ChainError("unregistered", name);
    const owner = top[0], c = mine.v;
    const app = await tx(chain, c.appTx);
    if (app.from !== owner || app.doc.protocol !== "qcc-app" || app.doc.appId !== name || app.doc.tag !== tag) throw new ChainError("disagree", name);
    if (!c.nodesTx) throw new ChainError("nodes", name);
    const list = await nodeList(chain, c.nodesTx, name, owner), nodes = list.nodes.filter((n) => n.role === "web");
    if (!nodes.length) throw new ChainError("nodes", name);
    const domains = Array.isArray(app.doc.app?.domains) ? app.doc.app.domains.filter((d) => typeof d === "string" && /^[a-z0-9.-]{4,253}$/.test(d)) : [];
    const r = { name, owner, tagOwner, appTx: c.appTx, nodesTx: c.nodesTx, title: String(app.doc.app?.name ?? ""), domains, nodes, chainVotes: `${mine.n}/${chain.length}`, nameVotes: `${valid}/${registry.length}`, until: Date.now() + Math.min(600, Math.max(30, list.ttl)) * 1e3 };
    cache.set(name, r);
    return r;
  }
  function order(nodes) {
    return nodes.map((n) => ({ n, r: Math.random() })).sort((a, b) => a.n.priority - b.n.priority || a.r - b.r).map((x) => x.n);
  }

  // shim:shim
  var shim_default = '"use strict";(()=>{(()=>{let c=window.__QCC_PATH__,s=window.parent,o=new Map,u=0,l=e=>new Promise((r,t)=>{let n=++u;o.set(n,{ok:r,no:t}),s.postMessage({...e,id:n},"*")});window.addEventListener("message",e=>{if(e.source!==s||!e.data||!o.has(e.data.id))return;let r=o.get(e.data.id);o.delete(e.data.id),e.data.error?r.no(new TypeError(e.data.error)):r.ok(e.data)});for(let e of["localStorage","sessionStorage"]){let r=new Map;Object.defineProperty(window,e,{configurable:!0,value:{getItem:t=>r.get(String(t))??null,setItem:(t,n)=>{r.set(String(t),String(n)),s.postMessage({type:"store",area:e,key:String(t),value:String(n)},"*")},removeItem:t=>{r.delete(String(t))},clear:()=>r.clear(),key:t=>[...r.keys()][t]??null,get length(){return r.size}}});for(let[t,n]of Object.entries(window.__QCC_STORE__?.[e]??{}))r.set(t,n)}let a=e=>new URL(e,"http://qcc-site.invalid"+c).href;window.fetch=async(e,r)=>{let t=e instanceof Request?e.url:String(e);if(/^(data|blob):/.test(t))throw new TypeError("not supported");let n=r?.body==null?void 0:new Uint8Array(await new Response(r.body).arrayBuffer()),i={};new Headers(r?.headers).forEach((g,f)=>{i[f]=g});let d=await l({type:"fetch",url:e instanceof Request?t:a(t),method:r?.method??"GET",headers:i,body:n});return new Response([204,304].includes(d.status)?null:d.body,{status:d.status,headers:d.headers})},document.addEventListener("click",e=>{let r=e.target?.closest?.("a[href]");if(!r||e.defaultPrevented)return;let t=r.getAttribute("href");if(!/^javascript:/i.test(t)){if(e.preventDefault(),t.startsWith("#")){(t==="#"?document.documentElement:document.getElementById(decodeURIComponent(t.slice(1))))?.scrollIntoView({behavior:"smooth"});return}s.postMessage({type:"go",url:a(t),tab:e.ctrlKey||e.metaKey,download:r.hasAttribute("download")},"*")}}),document.addEventListener("submit",e=>{if(e.defaultPrevented)return;e.preventDefault();let r=e.target,t=new URLSearchParams(new FormData(r)).toString(),n=r.getAttribute("action")||c;(r.getAttribute("method")??"get").toLowerCase()==="get"?s.postMessage({type:"go",url:a(n.split("?")[0]+"?"+t)},"*"):s.postMessage({type:"note",text:"form-post"},"*")}),new MutationObserver(e=>{let r=t=>{let n=t.getAttribute("src");n&&!/^(data|blob):/i.test(n)&&(t.removeAttribute("src"),l({type:"image",url:a(n)}).then(i=>t.setAttribute("src",i.data),()=>{}))};for(let t of e)t.type==="attributes"&&r(t.target),t.addedNodes.forEach(n=>{n instanceof Element&&(n.matches("img")&&r(n),n.querySelectorAll("img").forEach(r))})}).observe(document,{subtree:!0,childList:!0,attributes:!0,attributeFilter:["src"]}),window.addEventListener("DOMContentLoaded",()=>{s.postMessage({type:"title",text:document.title},"*");let e=window.__QCC_HASH__;e&&document.getElementById(e)?.scrollIntoView()})})();})();\n';

  // src/viewer.ts
  var zh = navigator.language.toLowerCase().startsWith("zh");
  var t = (c, e) => zh ? c : e;
  var $ = (id) => document.getElementById(id);
  var addr = $("addr");
  var chip = $("chip");
  var info = $("info");
  var panel = $("panel");
  var note = $("note");
  var bar = $("load");
  var sites = /* @__PURE__ */ new Map();
  var stores = /* @__PURE__ */ new Map();
  var page = $("page");
  var turn = 0;
  var cur;
  var html = "";
  var hash = "";
  var skip = false;
  var setup = false;
  var chainList = async () => {
    const c = (await chrome.storage.local.get("chain")).chain;
    return Array.isArray(c) && c.length ? c : CHAIN;
  };
  var saved = async () => (await chrome.storage.local.get("sites")).sites ?? {};
  var el = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
    e.append(...kids);
    return e;
  };
  var button = (label, f, cls = "btn") => {
    const b = el("button", { type: "button", class: cls }, label);
    b.onclick = f;
    return b;
  };
  function show(...kids) {
    const d = el("div", {}, ...kids);
    panel.replaceChildren(d);
    panel.hidden = false;
    page.hidden = true;
    return d;
  }
  function fail(title, ...rest) {
    bar.hidden = true;
    chip.hidden = true;
    show(el("h1", {}, title), ...rest).className = "bad";
  }
  function ask2(text2, label, f) {
    const [a, n] = note.querySelectorAll("button");
    note.querySelector("span").textContent = text2;
    a.hidden = !label;
    a.textContent = label ?? "";
    a.onclick = () => {
      note.hidden = true;
      f?.();
    };
    n.textContent = t("关闭", "Close");
    n.onclick = () => {
      note.hidden = true;
    };
    note.hidden = false;
  }
  async function home() {
    turn++;
    cur = void 0;
    addr.value = "";
    chip.hidden = info.hidden = note.hidden = bar.hidden = true;
    document.title = "QCC-SSL";
    const all = Object.entries(await saved()).sort((a, b) => b[1].at - a[1].at), ul = el("ul");
    for (const [k, s] of all) ul.append(el(
      "li",
      {},
      el("a", { href: "#httpqs://" + (s.node ? `${s.node}@${k}` : k) + "/" }, el("b", {}, s.title || k), el("small", {}, s.node ? `${k} · ${s.node}` : `${k} · ${t("链上名字", "on-chain name")}`)),
      button(t("删除", "Remove"), async () => {
        const m = await saved();
        delete m[k];
        await chrome.storage.local.set({ sites: m });
        void home();
      })
    ));
    const chain = await chainList(), box = el("textarea", { rows: "4", spellcheck: "false", "aria-label": t("链节点", "Chain nodes"), placeholder: "http://203.0.113.10:9080" }), msg = el("small", {});
    box.value = chain.join("\n");
    const settings = el(
      "details",
      {},
      el("summary", {}, t(`QCC 链节点（${chain.length} 个）`, `QCC chain nodes (${chain.length})`)),
      el("p", {}, t("插件通过这些链节点查询网站由谁发布、授权了哪些服务器。每行一个，至少 3 个，过半数回答一致才采用。", "The extension asks these chain nodes who publishes a site and which servers are authorised. One per line, at least 3; a majority must agree.")),
      box,
      button(t("保存", "Save"), async () => {
        const lines = box.value.split("\n").map((x) => x.trim()).filter(Boolean), ok = lines.map(chainEntry), bad = ok.findIndex((x) => !x);
        if (bad >= 0) {
          msg.textContent = t(`第 ${bad + 1} 行格式不对，应该是 http://主机:端口`, `Line ${bad + 1} is not valid; expected http://host:port`);
          return;
        }
        if (new Set(ok).size !== ok.length) {
          msg.textContent = t("节点不能重复", "Nodes must be different");
          return;
        }
        const origins = ok.filter((x) => x.startsWith("http:")).map((x) => `http://${new URL(x).hostname}/*`);
        if (origins.length && !await chrome.permissions.request({ origins })) {
          msg.textContent = t("没有保存：需要允许访问这些节点", "Not saved: access to these nodes must be allowed");
          return;
        }
        await chrome.storage.local.set({ chain: ok });
        msg.textContent = ok.length && ok.length < 3 ? t("已保存。少于 3 个时，一个节点出问题就无法判断真假", "Saved. With fewer than 3 entries a single faulty node cannot be detected") : t("已保存", "Saved");
      }),
      " ",
      msg
    );
    show(
      el("h1", {}, t("用后量子加密打开网站", "Open a website over post-quantum encryption")),
      el("p", {}, t("输入 QCC 链上的名字，例如 ", "Enter a name from the QCC chain, for example "), el("code", {}, "httpqs://safe.qccio"), t("。也可以粘贴带 nodeId 的链接。", ". A link with a nodeId works too.")),
      ...all.length ? [ul] : [],
      settings
    );
    if (setup) {
      setup = false;
      settings.setAttribute("open", "");
      box.focus();
    } else addr.focus();
  }
  function errorText(e) {
    if (e instanceof ChainError) switch (e.kind) {
      case "setup":
        return [t("还没有设置 QCC 链节点", "No QCC chain nodes yet"), t("按名字打开网站，需要先查询 QCC 链。", "Opening a site by name needs the QCC chain.")];
      case "offline":
        return [t("查不到链上信息", "Cannot read the chain"), t(`回答的节点不够（${e.message}），无法确认这个网站的身份，所以没有连接。`, `Too few nodes answered (${e.message}), so the site cannot be confirmed and was not opened.`)];
      case "disagree":
        return [t("节点的回答不一致，已停止", "Nodes disagree. Stopped"), t(`不同节点对 ${e.message} 给出了不同的结果。可能是刚发布新版本、还没有同步，也可能有节点在说谎。请稍后再试。`, `Nodes gave different answers about ${e.message}. A new version may still be spreading, or a node may be lying. Try again later.`)];
      case "unknown":
        return [t("链上没有这个网站", "No such site on the chain"), t(`${e.message} 没有发布应用声明。`, `${e.message} has not published an application declaration.`)];
      case "unregistered":
        return [t("这个名字没有有效的登记", "This name is not validly registered"), t(`namespace 里没有 ${e.message}，或者它的质押已经撤销。`, `${e.message} is not in the namespace, or its pledge has been withdrawn.`)];
      case "owner":
        return [t("发布者不是名字的持有人，已停止", "The publisher does not own this name. Stopped"), t(`这个名字属于 ${e.message}，但持有人没有发布网站。链上的声明是别人发的，可能是冒充。`, `The name belongs to ${e.message}, who has not published a site. The declaration on the chain came from someone else and may be an impostor.`)];
      case "nodes":
        return [t("这个网站还没有可用的服务器名单", "This site has no usable server list"), e.message];
      case "alias":
        return [t("链上没有授权这个域名", "This domain is not authorised on the chain"), t(`网站的应用声明里没有写 ${e.message}。`, `The site’s declaration does not list ${e.message}.`)];
    }
    const code = e instanceof QError ? e.code : -1, m = e instanceof Error ? e.message : String(e);
    if (code === 3) return [t("身份不符，已停止连接", "Identity mismatch. Connection stopped"), t("这台服务器不能证明自己是链接里写的网关。可能是地址写错、服务器更换了密钥，或者有人冒充。没有发送任何请求。", "This server could not prove it is the gateway named in the link: wrong address, replaced keys, or an impostor. No request was sent.")];
    if (code === 0) return [t("连不上服务器", "Cannot reach the server"), t("请检查地址和端口；网关需要 0.6.0 或更高版本，并在端口映射里单独开放这个端口。", "Check the address and port. The gateway must be 0.6.0 or newer with this port opened in its port mapping.")];
    if (code === 4) return [t("没有权限", "Not allowed"), t("这个网站只允许指定的证书访问，浏览器插件目前只能打开公开网站。", "This site only accepts listed certificates. The extension can only open public sites for now.")];
    if (code === 11) return [t("服务器繁忙", "Server is busy"), t("请稍后再试。", "Try again later.")];
    if (code === 17) return [t("网站没有响应", "The website did not answer"), t("网关已连接，但后面的网站程序没有运行或回答不完整。", "The gateway is connected, but the website behind it is not running or sent an incomplete answer.")];
    return [t("打不开", "Cannot open"), m];
  }
  async function go(text2, trust = false, again = false) {
    const my = ++turn, i = text2.indexOf("#"), a = parseAddress(i < 0 ? text2 : text2.slice(0, i));
    hash = i < 0 ? "" : decodeURIComponent(text2.slice(i + 1));
    note.hidden = info.hidden = true;
    addr.value = text2;
    if (!a && /^(httpqs:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+){2,}(\/|$)/i.test(text2) && !/^(httpqs:\/\/)?[\d.]+(\/|$)/.test(text2)) return fail(
      t("不能确认这个域名对应哪个链上名字", "This domain is not linked to an on-chain name"),
      el("p", {}, t("任何人都能在链上注册名字，所以只有核实过归属的互联网域名才能直接使用。请改用链上名字，例如 ", "Anyone can register names on the chain, so only domains with verified ownership work directly. Use the on-chain name instead, for example "), el("code", {}, "httpqs://safe.qccio"))
    );
    if (!a) return fail(t("地址格式不对", "Invalid address"), el("p", {}, t("应该是这样：", "Expected: "), el("code", {}, "httpqs://safe.qccio"), t(" 或 ", " or "), el("code", {}, "httpqs://Q…@203.0.113.10:8443/")));
    const key = a.name || `${a.host}:${a.port}`, known = (await saved())[key];
    if (a.name) {
    } else if (!a.node) {
      if (!known) return fail(t("缺少网关身份", "Gateway identity is missing"), el("p", {}, t("第一次打开时，需要包含 nodeId 的完整链接，否则无法判断对方是不是真的。", "The first visit needs the full link including the nodeId; without it nobody can tell whether the server is genuine.")));
      a.node = known.node;
    } else if (known && known.node !== a.node && !trust) return fail(
      t("这个链接里的身份和上次不同", "This link names a different identity than last time"),
      el("p", {}, t("如果不是网站方通知过更换密钥，请不要继续。", "Do not continue unless the site announced a key change.")),
      el("p", {}, t("上次：", "Before: "), el("code", {}, known.node)),
      el("p", {}, t("这次：", "Now: "), el("code", {}, a.node)),
      button(t("返回", "Go back"), () => {
        location.hash = "";
      }, "btn pri"),
      " ",
      button(t("我已核实，继续", "I have verified it, continue"), () => void go(text2, true))
    );
    addr.value = formatAddress(a) + (hash ? "#" + hash : "");
    bar.hidden = false;
    bar.style.width = "15%";
    try {
      const { site, who } = await reach(a);
      if (my !== turn) return;
      if (who && known?.owner && known.owner !== who.owner && !trust) {
        site.close();
        return fail(
          t("这个名字的持有人和上次不同", "This name has a different owner than last time"),
          el("p", {}, t("可能是名字已经转让，也可能是你所在的网络有人伪造链上信息。请换一个网络再查一次，或向网站方核实。", "The name may have been transferred, or someone on your network may be forging chain data. Check again from another network, or ask the site.")),
          el("p", {}, t("上次：", "Before: "), el("code", {}, known.owner)),
          el("p", {}, t("这次：", "Now: "), el("code", {}, who.owner)),
          button(t("返回", "Go back"), () => {
            location.hash = "";
          }, "btn pri"),
          " ",
          button(t("我已核实，继续", "I have verified it, continue"), () => void go(text2, true))
        );
      }
      bar.style.width = "40%";
      const loader = new Loader(site), id = siteId(a);
      let r;
      for (let n = 0; ; n++) {
        r = await site.request(a.path, {}, (got, total) => {
          if (my === turn && total > 0) bar.style.width = `${40 + Math.min(1, got / total) * 40}%`;
        });
        const to = r.headers.get("location");
        if (r.status < 300 || r.status > 399 || !to) break;
        if (n >= 5) throw new QError(17, "too many redirects");
        const next = inside(new URL(to, BASE + a.path).href, a, who);
        if (!next) {
          bar.hidden = true;
          if (my === turn) external(new URL(to, BASE + a.path).href);
          return;
        }
        a.path = next;
      }
      if (my !== turn) return;
      if (r.status === 503 && who && !again) {
        site.close();
        return go(text2, trust, true);
      }
      const file = !/^text\/|^application\/(json|xhtml\+xml)$/.test(r.type);
      if (file && cur && !page.hidden) {
        save(r, a.path);
        bar.hidden = true;
        skip = true;
        addr.value = formatAddress(cur.a);
        return history.back();
      }
      cur = { site, loader, a, who };
      addr.value = formatAddress(a) + (hash ? "#" + hash : "");
      chip.textContent = who ? "✓ " + who.name : t("✓ 后量子加密", "✓ Post-quantum");
      chip.hidden = false;
      let title = "";
      if (r.type === "text/html" || r.type === "application/xhtml+xml") {
        html = await loader.html(new TextDecoder(/charset=([\w-]+)/i.exec(r.headers.get("content-type") ?? "")?.[1] ?? "utf-8").decode(r.body), a.path, shim_default);
        if (my !== turn) return;
        const s = JSON.stringify(stores.get(id) ?? {}).replace(/</g, "\\u003c");
        html = html.replace("<script>", () => `<script>__QCC_PATH__=${JSON.stringify(a.path).replace(/</g, "\\u003c")};__QCC_HASH__=${JSON.stringify(hash).replace(/</g, "\\u003c")};__QCC_STORE__=${s};<\/script><script>`);
        title = new DOMParser().parseFromString(html, "text/html").title;
        const q = a.path.indexOf("?");
        const f = el("iframe", { id: "page", src: "frame.html" + (q < 0 ? "" : a.path.slice(q)) });
        page.replaceWith(f);
        page = f;
        panel.hidden = true;
        document.title = title || key;
      } else if (r.type.startsWith("text/") || r.type === "application/json") show(el("pre", {}, new TextDecoder().decode(r.body)));
      else save(r, a.path);
      bar.style.width = "100%";
      setTimeout(() => {
        if (my === turn) bar.hidden = true;
      }, 250);
      if (loader.problems.length) console.warn("blocked or missing:", loader.problems);
      const m = await saved();
      m[key] = { title: title || m[key]?.title || key, node: a.name ? "" : a.node, at: Date.now(), ...who ? { owner: who.owner } : {} };
      await chrome.storage.local.set({ sites: m });
    } catch (e) {
      if (my !== turn) return;
      const [h, p] = errorText(e);
      fail(h, el("p", {}, p), e instanceof ChainError && e.kind === "setup" ? button(t("填写链节点", "Enter chain nodes"), () => {
        setup = true;
        location.hash = "";
      }, "btn pri") : button(t("重试", "Retry"), () => void go(text2, trust), "btn pri"));
    }
  }
  var siteId = (a) => a.name || `${a.node}@${a.host}:${a.port}`;
  async function reach(a) {
    const id = siteId(a), old = sites.get(id);
    if (!a.name) {
      const s = old ?? new Site(a.host, a.port, a.node);
      sites.set(id, s);
      await s.connect();
      return { site: s };
    }
    let last;
    for (const fresh of [false, true]) {
      const who = await resolve(await chainList(), a.name, a.alias, fresh);
      const nodes = order(who.nodes), i = old ? nodes.findIndex((n) => n.nodeId === old.node && n.host === old.host && n.port === old.port) : -1;
      if (i > 0) nodes.unshift(...nodes.splice(i, 1));
      for (const n of nodes) {
        const s = old && i >= 0 && n.nodeId === old.node && n.host === old.host ? old : new Site(n.host, n.port, n.nodeId, a.alias || who.domains[0] || a.name);
        try {
          await s.connect();
          if (s !== old && (await s.request(a.path.split("?")[0], { method: "HEAD" })).status === 503) throw new QError(11, "busy");
          if (old && old !== s) old.close();
          sites.set(id, s);
          return { site: s, who };
        } catch (e) {
          last = e;
          s.close();
          if (sites.get(id) === s) sites.delete(id);
        }
      }
    }
    throw last;
  }
  function inside(u, a, who) {
    const p = local(u, BASE + a.path);
    if (p) return p;
    try {
      const x = new URL(u);
      return (who ? x.host === who.name || who.domains.includes(x.host) : x.host === `${a.host}:${a.port}`) ? x.pathname + x.search : null;
    } catch {
      return null;
    }
  }
  function save(r, path) {
    const u = URL.createObjectURL(new Blob([r.body], { type: "application/octet-stream" })), name = decodeURIComponent(path.split("?")[0].split("/").pop() || "download");
    const a = el("a", { href: u, download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 6e4);
    if (page.hidden) show(el("h1", {}, t("已下载 ", "Downloaded ") + name), el("p", {}, `${(r.body.length / 1048576).toFixed(1)} MB · QCC-SSL`));
  }
  function external(u) {
    let x;
    try {
      x = new URL(u);
    } catch {
      return;
    }
    if (!["http:", "https:", "mailto:", "tel:"].includes(x.protocol)) return;
    ask2(t(`这个链接离开了 QCC-SSL：${x.href.slice(0, 200)}`, `This link leaves QCC-SSL: ${x.href.slice(0, 200)}`), t("用普通方式打开", "Open normally"), () => window.open(x.href, "_blank", "noopener,noreferrer"));
  }
  addEventListener("message", async (e) => {
    const c = cur, m = e.data, w = page.contentWindow;
    if (e.source !== w || !c || !m) return;
    const at = BASE + c.a.path, back = (x) => w.postMessage({ id: m.id, ...x }, "*");
    try {
      if (m.type === "ready") {
        if (html) w.postMessage({ html }, "*");
        html = "";
      } else if (m.type === "title") document.title = String(m.text).slice(0, 200) || document.title;
      else if (m.type === "store") {
        const id = siteId(c.a), s = stores.get(id) ?? {};
        if (String(m.key).length + String(m.value).length < 65536) (s[m.area === "sessionStorage" ? "sessionStorage" : "localStorage"] ??= {})[String(m.key)] = String(m.value);
        stores.set(id, s);
      } else if (m.type === "note") ask2(t("插件目前不支持提交这种表单", "This kind of form is not supported yet"));
      else if (m.type === "image") {
        const d = await c.loader.image(String(m.url), at);
        back(d ? { data: d } : { error: "not found" });
      } else if (m.type === "fetch") {
        const p = inside(String(m.url), c.a, c.who);
        if (!p) return back({ error: "blocked: outside this QCC-SSL site" });
        const r = await c.site.request(p, { method: String(m.method).toUpperCase(), headers: m.headers, body: m.body instanceof Uint8Array ? m.body : void 0 });
        back({ status: r.status, headers: { "content-type": r.headers.get("content-type") ?? "" }, body: r.body });
      } else if (m.type === "go") {
        const u = String(m.url), h = u.indexOf("#"), p = inside(u, c.a, c.who);
        if (!p) return external(u);
        if (m.download) {
          const r = await c.site.request(p);
          if (r.status === 200) save(r, p);
          return;
        }
        const to = formatAddress({ ...c.a, path: p }) + (h < 0 ? "" : u.slice(h));
        if (m.tab) window.open("viewer.html#" + to);
        else location.hash = to;
      }
    } catch (x) {
      if (m.id) back({ error: x instanceof Error ? x.message : String(x) });
    }
  });
  $("bar").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = addr.value.trim();
    if (!v) return void home();
    if (location.hash.slice(1) === v) void go(v);
    else location.hash = v;
  });
  chip.onclick = () => {
    if (!cur) return;
    const { site, loader, who } = cur, rows = who ? [
      [t("名字", "Name"), who.name],
      [t("持有人", "Owner"), who.owner],
      [t("链节点一致", "Chain nodes agree"), who.chainVotes],
      [t("namespace 节点一致", "Namespace nodes agree"), who.nameVotes],
      [t("应用声明", "Declaration"), who.appTx],
      [t("服务器名单", "Server list"), t(`${who.nodesTx}（${who.nodes.length} 台）`, `${who.nodesTx} (${who.nodes.length})`)],
      [t("当前服务器", "Current server"), `${site.host}:${site.port}`]
    ] : [];
    rows.push(
      [t("网关身份", "Gateway identity"), site.node],
      [t("签名核对", "Signature"), "ML-DSA-87 ✓"],
      [t("密钥交换", "Key exchange"), "ML-KEM-1024"],
      [t("内容加密", "Encryption"), "AES-256-GCM"],
      [t("证书机构", "Certificate authority"), t("没有使用", "none")],
      [t("连接耗时", "Connected in"), `${site.connectMs} ms`],
      [t("已接收", "Received"), `${(site.bytes / 1024).toFixed(0)} KB`]
    );
    if (loader.problems.length) rows.push([t("未载入", "Not loaded"), loader.problems.slice(0, 5).join("\n")]);
    info.replaceChildren(el("h2", {}, who ? t("QCC 链已确认：名字持有人授权了这台服务器", "Confirmed on the QCC chain: the name owner authorised this server") : t("对方已证明自己是这个网关", "The server proved it is this gateway")), el("dl", {}, ...rows.flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v)])));
    info.hidden = !info.hidden;
  };
  $("back").onclick = () => history.back();
  $("fwd").onclick = () => history.forward();
  $("reload").onclick = () => {
    if (location.hash.length > 1) void go(location.hash.slice(1));
  };
  $("home").onclick = () => {
    location.hash = "";
  };
  for (const [id, l] of [["back", t("后退", "Back")], ["fwd", t("前进", "Forward")], ["reload", t("刷新", "Reload")], ["home", t("网站列表", "Sites")]]) {
    $(id).title = l;
    $(id).setAttribute("aria-label", l);
  }
  addr.placeholder = "httpqs://safe.qccio";
  addr.setAttribute("aria-label", t("地址", "Address"));
  document.documentElement.lang = zh ? "zh-CN" : "en";
  var route = () => {
    if (skip) {
      skip = false;
      return;
    }
    if (location.hash.length > 1) void go(location.hash.slice(1));
    else void home();
  };
  addEventListener("hashchange", route);
  route();
})();
