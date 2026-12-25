// Added before any page script: counts the bytes the page itself asks WebGL to hold, by use.
// Exact for what is requested; drivers add their own padding, and the screen buffers are extra.
(() => {
  const P = WebGL2RenderingContext.prototype,
    held = new Map(),
    bound = new Map(),
    names = { 0x8892: 'attributes', 0x8893: 'indices', 0x8a11: 'uniforms' };
  const pixel = (format, type) => {
    const sized = {
      0x8814: 16,
      0x881a: 8,
      0x8058: 4,
      0x8c43: 4,
      0x8c3a: 4,
      0x8051: 3,
      0x8229: 1,
      0x822b: 2,
      0x822d: 2,
      0x822f: 4,
      0x822e: 4,
      0x8230: 8,
      0x81a5: 2,
      0x81a6: 4,
      0x8cac: 4,
      0x88f0: 4,
      0x8cad: 8,
      0x8d62: 2,
      0x8d70: 16,
      0x8236: 4,
      0x823c: 8,
    }[format];
    if (sized) return sized;
    const channels =
        { 0x1908: 4, 0x1907: 3, 0x1903: 1, 0x8227: 2 }[format] ?? 4,
      size = { 0x1401: 1, 0x140b: 2, 0x1406: 4, 0x1405: 4 }[type] ?? 1;
    return channels * size;
  };
  const block = (format) =>
    [0x83f0, 0x83f1, 0x8c4c, 0x8c4d, 0x9274, 0x9275].includes(format) ? 8 : 16;
  let unit = 0;
  const key = (target) =>
      target >= 0x8515 && target <= 0x851a ? 0x8513 : target,
    on = (target) => bound.get(`${unit}:${key(target)}`),
    put = (thing, use, part, bytes) => {
      if (!thing) return;
      let h = held.get(thing);
      if (!h) held.set(thing, (h = { use, parts: new Map() }));
      h.parts.set(part, bytes);
    };
  const wrap = (name, after) => {
    const original = P[name];
    P[name] = function (...a) {
      const out = original.apply(this, a);
      after(a, out);
      return out;
    };
  };
  wrap('activeTexture', ([u]) => (unit = u));
  wrap('bindTexture', ([t, x]) => bound.set(`${unit}:${t}`, x));
  wrap('bindBuffer', ([t, b]) => bound.set(`b${t}`, b));
  wrap('bindBufferBase', ([t, , b]) => bound.set(`b${t}`, b));
  wrap('bindRenderbuffer', ([, b]) => bound.set('r', b));
  wrap('bufferData', ([t, d]) => {
    const b = bound.get(`b${t}`);
    held.delete(b);
    put(
      b,
      names[t] ?? 'other buffers',
      0,
      typeof d === 'number' ? d : (d?.byteLength ?? 0),
    );
  });
  wrap('texStorage2D', ([t, levels, f, w, h]) => {
    let bytes = 0;
    const compressed =
      (f >= 0x83f0 && f <= 0x83f3) ||
      (f >= 0x8e8c && f <= 0x8e8f) ||
      (f >= 0x9274 && f <= 0x9279) ||
      (f >= 0x93b0 && f <= 0x93dd) ||
      (f >= 0x8c4c && f <= 0x8c4f);
    for (let l = 0; l < levels; l++) {
      const x = Math.max(1, w >> l),
        y = Math.max(1, h >> l);
      bytes += compressed
        ? Math.ceil(x / 4) * Math.ceil(y / 4) * block(f)
        : x * y * pixel(f);
    }
    put(
      on(t),
      compressed ? 'compressed textures' : 'plain textures',
      'all',
      bytes * (key(t) === 0x8513 ? 6 : 1),
    );
  });
  wrap('texStorage3D', ([t, , f, w, h, d]) =>
    // three.js keeps morph targets (and nothing else here) in full-float array textures.
    put(
      on(t),
      f === 0x8814 ? 'morph textures' : 'array textures',
      'all',
      w * h * d * pixel(f),
    ),
  );
  wrap('texImage3D', ([t, l, f, w, h, d, , , type]) =>
    put(
      on(t),
      f === 0x8814 ? 'morph textures' : 'array textures',
      l,
      w * h * d * pixel(f, type),
    ),
  );
  wrap('texImage2D', (a) => {
    const [t, l, f] = a,
      image = a.at(-1),
      [w, h, type] =
        a.length > 6
          ? [a[3], a[4], a[7]]
          : [image?.width ?? 0, image?.height ?? 0, a[4]];
    put(on(t), 'plain textures', `${t}:${l}`, w * h * pixel(f, type));
  });
  wrap('compressedTexImage2D', (a) => {
    const [t, l, f, w, h] = a;
    put(
      on(t),
      'compressed textures',
      `${t}:${l}`,
      Math.ceil(w / 4) * Math.ceil(h / 4) * block(f),
    );
  });
  wrap('generateMipmap', ([t]) => {
    const x = on(t),
      h = held.get(x);
    if (!h || h.parts.has('all')) return;
    let base = 0;
    for (const [part, bytes] of h.parts) if (/:0$/.test(part)) base += bytes;
    h.parts.set('mips', base / 3);
  });
  wrap('renderbufferStorage', ([, f, w, h]) =>
    put(bound.get('r'), 'render buffers', 0, w * h * pixel(f)),
  );
  wrap('renderbufferStorageMultisample', ([, n, f, w, h]) =>
    put(bound.get('r'), 'render buffers', 0, Math.max(1, n) * w * h * pixel(f)),
  );
  for (const name of ['deleteBuffer', 'deleteTexture', 'deleteRenderbuffer'])
    wrap(name, ([x]) => held.delete(x));
  window.gpuLedger = () => {
    const out = { total: 0 };
    for (const { use, parts } of held.values())
      for (const bytes of parts.values()) {
        out[use] = (out[use] ?? 0) + bytes;
        out.total += bytes;
      }
    for (const k in out) out[k] = +(out[k] / 1048576).toFixed(2);
    return out;
  };
})();
