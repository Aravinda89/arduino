// Runs Arduino sketches in the browser. Reads the C++ that beginners and
// this course use, turns it into small steps, and runs them on a virtual clock.
// The boards and modules it talks to are in sim-board.js.

class SketchError extends Error {
  constructor(message, line, file) { super(message); this.line = line; this.file = file; }
}

const SimEngine = (() => {
  // ---------- Types ----------
  function makeTypes(intBits) {
    const int = (n, bits, uns) => ({ n, k: 'num', int: true, bits, uns, size: bits / 8 });
    const T = {
      void: { n: 'void', k: 'void', size: 1 }, bool: int('bool', 8, true), char: { ...int('char', 8, false), ch: true },
      i8: int('int8_t', 8), u8: int('uint8_t', 8, true), i16: int('int16_t', 16), u16: int('uint16_t', 16, true),
      int: int('int', intBits), uint: int('unsigned int', intBits, true), long: int('long', 32), ulong: int('unsigned long', 32, true),
      float: { n: 'float', k: 'num', size: 4 }, double: { n: 'double', k: 'num', size: intBits === 16 ? 4 : 8 },
      String: { n: 'String', k: 'str', size: 12 }, cstr: { n: 'const char*', k: 'cstr', size: 4 },
      fn: { n: 'function', k: 'fn', size: 4 }, any: { n: 'any', k: 'any', size: 4 }
    };
    T.bool.bool = true;
    return T;
  }
  const arrayOf = (of, len) => ({ n: of.n + '[]', k: 'arr', of, len, get size() { return len * of.size; } });
  const isNum = t => t.k === 'num', isText = t => t.k === 'cstr' || t.k === 'str' || (t.k === 'arr' && t.of.ch);

  function wrap(v, t) {
    if (!t.int) return t.n === 'float' ? Math.fround(v) : v;
    if (t.bool) return v !== 0 ? 1 : 0;
    if (v !== v) return 0;
    v = Math.trunc(v);
    if (t.bits === 32) return t.uns ? v >>> 0 : v | 0;
    if (t.bits === 16) return t.uns ? v & 0xffff : (v << 16) >> 16;
    return t.uns ? v & 0xff : (v << 24) >> 24;
  }
  // Text can be a JS string or a char list that ends in a zero.
  const text = v => {
    if (typeof v === 'string') return v;
    if (!Array.isArray(v)) return String(v ?? '');
    let s = '';
    for (const c of v) { if (!c) break; s += String.fromCharCode(c & 255); }
    return s;
  };
  function show(v, t, extra) {                      // how Serial.print would write it
    if (isText(t)) return text(v);
    if (t.ch) return String.fromCharCode(v);
    if (isNum(t) && !t.int) return v !== v ? 'nan' : Math.abs(v) === Infinity ? 'inf' : v.toFixed(extra ?? 2);
    if (t.k === 'num') return (extra && extra !== 10 ? (v < 0 ? v >>> 0 : v).toString(extra).toUpperCase() : String(v));
    return text(v);
  }
  const truth = v => (v !== 0 && v != null && v !== false ? 1 : 0);

  // ---------- Reading the text ----------
  const OPS = ['<<=', '>>=', '...', '->', '++', '--', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '::'];
  const ESC = { n: 10, t: 9, r: 13, 0: 0, '\\': 92, "'": 39, '"': 34 };

  function tokenize(files, mainFile, headers) {
    const out = [], macros = new Map(), included = new Set();
    const fail = (m, line, file) => { throw new SketchError(m, line, file); };
    function read(file) {
      const s = files[file]; let i = 0, line = 1, fresh = true; const skips = [];
      const push = (t, v, more) => { const tok = { t, v, line, file, ...more }; out.push(tok); fresh = false; return tok; };
      while (i < s.length) {
        const c = s[i];
        if (c === '\n') { line++; i++; fresh = true; continue; }
        if (/\s/.test(c)) { i++; continue; }
        if (s.startsWith('//', i)) { while (i < s.length && s[i] !== '\n') i++; continue; }
        if (s.startsWith('/*', i)) {
          const e = s.indexOf('*/', i + 2); if (e < 0) fail('This comment never ends. Add */', line, file);
          line += s.slice(i, e).split('\n').length - 1; i = e + 2; continue;
        }
        if (c === '#' && fresh) {
          let e = s.indexOf('\n', i); if (e < 0) e = s.length;
          const d = s.slice(i, e).replace(/\/\/.*$/, '').trim(); i = e; let m;
          if (/^#\s*endif/.test(d)) { skips.pop(); continue; }
          if (/^#\s*else/.test(d)) { skips.push(!skips.pop()); continue; }
          if ((m = d.match(/^#\s*if(n?)def\s+(\w+)/))) { skips.push(m[1] ? macros.has(m[2]) : !macros.has(m[2])); continue; }
          if (skips.some(Boolean)) continue;
          if ((m = d.match(/^#\s*include\s*["<](.+?)[">]/))) {
            if (files[m[1]] != null) { if (!included.has(m[1])) { included.add(m[1]); read(m[1]); } }
            else headers(m[1], line, file);
          } else if ((m = d.match(/^#\s*define\s+(\w+)(\(.*)?\s*(.*)$/))) {
            if (m[2]) fail('The simulator can’t use #define with brackets. Write a function instead.', line, file);
            const keep = out.length, l = line;
            files['\u0001'] = m[3]; read('\u0001');
            macros.set(m[1], out.splice(keep).map(t => ({ ...t, line: l, file })));
          } else if (!/^#\s*pragma/.test(d)) fail('The simulator doesn’t know this # line.', line, file);
          continue;
        }
        if (skips.some(Boolean)) { i++; continue; }
        let m;
        if (s.startsWith('R"', i) && (m = s.slice(i).match(/^R"(\w*)\(([\s\S]*?)\)\1"/))) { push('str', m[2]); line += m[0].split('\n').length - 1; i += m[0].length; continue; }
        if ((m = s.slice(i, i + 60).match(/^[A-Za-z_]\w*/))) {
          i += m[0].length;
          if (macros.has(m[0])) { for (const t of macros.get(m[0])) out.push({ ...t, line, file }); fresh = false; } else push('id', m[0]);
          continue;
        }
        if ((m = s.slice(i, i + 60).match(/^(0[xX][\da-fA-F]+|0[bB][01]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([uUlLfF]*)/))) {
          const hex = /^0[xXbB]/.test(m[1]), fl = !hex && /[.eE]/.test(m[1]) || /f/i.test(m[2]);
          push('num', Number(m[1]), { fl, uns: /u/i.test(m[2]), long: /l/i.test(m[2]) }); i += m[0].length; continue;
        }
        if (c === '"' || c === "'") {
          let j = i + 1, v = '';
          while (s[j] !== c) {
            if (j >= s.length || s[j] === '\n') fail(`A ${c} is missing at the end of this text.`, line, file);
            if (s[j] === '\\') {
              j++; if (s[j] === 'x') { const h = s.slice(j + 1).match(/^[\da-fA-F]{1,2}/)[0]; v += String.fromCharCode(parseInt(h, 16)); j += h.length + 1; }
              else v += String.fromCharCode(ESC[s[j]] ?? s.charCodeAt(j)), j++;
            } else v += s[j++];
          }
          i = j + 1;
          if (c === "'") push('chr', v.charCodeAt(0));
          else if (out.length && out[out.length - 1].t === 'str') out[out.length - 1].v += v;
          else push('str', v);
          continue;
        }
        const op = OPS.find(o => s.startsWith(o, i)) || c;
        if (!/^[-+*/%=<>!&|^~?:;,.(){}[\]]/.test(op)) fail(`I don’t understand the character ${c}`, line, file);
        push('op', op); i += op.length;
      }
    }
    read(mainFile);
    const last = out[out.length - 1] || { line: 1, file: mainFile };
    out.push({ t: 'eof', v: 'the end of the file', line: last.line, file: last.file });
    return out;
  }

  // ---------- Understanding the grammar ----------
  const WORDS = new Set('void bool boolean char byte int unsigned long short float double String auto size_t word int8_t uint8_t int16_t uint16_t int32_t uint32_t const static volatile signed constexpr inline'.split(' '));
  const PREC = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10 };

  function parse(toks, T, types) {
    let p = 0;
    const at = (v, o = 0) => toks[p + o].v === v && (toks[p + o].t === 'op' || toks[p + o].t === 'id');
    const fail = (m, t = toks[p]) => { throw new SketchError(m, t.line, t.file); };
    const take = v => (at(v) ? toks[p++] : null);
    const need = v => {
      if (at(v)) return toks[p++];
      const prev = toks[p - 1] || toks[p];
      if (v === ';') throw new SketchError('A ; is missing at the end of this line.', prev.line, prev.file);
      if (toks[p].t === 'eof' && v === '}') fail('A } is missing. Count your { and } brackets.');
      throw new SketchError(`I expected ${v} here, but found ${toks[p].v}`, toks[p].line, toks[p].file);
    };
    const name = () => (toks[p].t === 'id' ? toks[p++].v : fail(`I expected a name here, but found ${toks[p].v}`));
    const startsType = () => toks[p].t === 'id' && (WORDS.has(toks[p].v) || types.has(toks[p].v)) && !at('::', 1);

    function type() {
      let isConst = false, isStatic = false, uns = false, longs = 0, base = null, short = false, seen = false;
      for (;;) {
        const t = toks[p]; if (t.t !== 'id') break; const v = t.v;
        if (v === 'const' || v === 'constexpr') isConst = true;
        else if (v === 'static') isStatic = true; else if (v === 'volatile' || v === 'inline') { /* nothing to do */ }
        else if (v === 'unsigned') uns = seen = true; else if (v === 'signed') seen = true;
        else if (v === 'long') { longs++; seen = true; } else if (v === 'short') short = seen = true;
        else if (!base && !(seen && v !== 'int' && v !== 'char') && (WORDS.has(v) || types.has(v))) {
          base = v; p++;
          if (at('<')) { while (!at('>')) p++; p++; }
          continue;
        } else break;
        p++;
      }
      if (!base && !seen) fail(`${toks[p].v} is not a type I know.`);
      if (longs > 1) fail('The simulator has no 64-bit numbers.');
      const MAP = { boolean: 'bool', byte: 'u8', word: 'uint', size_t: 'ulong', int8_t: 'i8', uint8_t: 'u8', int16_t: 'i16', uint16_t: 'u16', int32_t: 'long', uint32_t: 'ulong' };
      let ty = types.get(base) || T[MAP[base] || base];
      if (base === 'auto') ty = T.any;
      if (short) ty = uns ? T.u16 : T.i16; else if (longs) ty = base === 'double' ? T.double : uns ? T.ulong : T.long;
      else if (uns) ty = base === 'char' ? T.u8 : T.uint; else if (!base) ty = T.int;
      return { ty, isConst, isStatic };
    }
    // The part after the type: name, &, *, [sizes]. Sizes are worked out later.
    function declarator(base) {
      const d = { line: toks[p].line, file: toks[p].file, ...base, ref: false, dims: [] };
      while (at('&') || at('*') || at('const')) {
        if (take('&')) d.ref = true; else if (take('*')) { if (d.ty.ch) d.ty = T.cstr; else if (d.ty.n === 'void') fail('The simulator can’t use void* pointers.'); else d.dims.push(null); } else p++;
      }
      if (at('(') && at('*', 1)) { p += 2; d.name = name(); need(')'); need('('); while (!take(')')) p++; d.ty = T.fn; return d; }
      d.name = name();
      while (take('[')) { d.dims.push(at(']') ? null : expr()); need(']'); }
      return d;
    }
    function init(d) {
      if (take('=')) d.init = at('{') ? braces() : assign();
      else if (at('{')) d.init = braces();
      else if (at('(')) { p++; d.args = args(')'); }
      return d;
    }
    const args = end => { const a = []; if (take(end)) return a; do a.push(at('{') ? braces() : assign()); while (take(',')); need(end); return a; };
    const braces = () => { const t = need('{'), list = []; while (!at('}')) { list.push(at('{') ? braces() : assign()); if (!take(',')) break; } need('}'); return { e: 'init', list, line: t.line, file: t.file }; };
    const node = (e, t, more) => ({ e, line: t.line, file: t.file, ...more });

    const expr = () => { let a = assign(); while (at(',')) { const t = toks[p++]; a = node('comma', t, { a, b: assign() }); } return a; };
    function assign() {
      const a = cond(), t = toks[p];
      if (t.t === 'op' && /^(=|[-+*/%&|^]=|<<=|>>=)$/.test(t.v)) { p++; return node('asg', t, { op: t.v.slice(0, -1), a, b: at('{') ? braces() : assign() }); }
      return a;
    }
    function cond() {
      const c = binary(1); if (!at('?')) return c;
      const t = toks[p++], a = assign(); need(':'); return node('cond', t, { c, a, b: assign() });
    }
    function binary(min) {
      let a = unary();
      for (;;) { const t = toks[p], pr = t.t === 'op' ? PREC[t.v] : 0; if (!pr || pr < min) return a; p++; a = node('bin', t, { op: t.v, a, b: binary(pr + 1) }); }
    }
    function unary() {
      const t = toks[p];
      if (t.t === 'op') {
        if (['-', '+', '!', '~', '&', '*'].includes(t.v)) { p++; return node('un', t, { op: t.v, a: unary() }); }
        if (t.v === '++' || t.v === '--') { p++; return node('inc', t, { op: t.v, pre: true, a: unary() }); }
        if (t.v === '(') { p++; if (startsType()) { const ty = type().ty, star = take('*'); take('&'); need(')'); return node('cast', t, { ty: star && ty.ch ? T.cstr : ty, a: unary() }); } p--; }
      }
      if (at('sizeof')) { p++; const b = take('('); let r; if (b && startsType()) r = node('sizeof', t, { ty: type().ty }); else r = node('sizeof', t, { a: b ? expr() : unary() }); if (b) need(')'); return r; }
      return postfix(primary());
    }
    function primary() {
      const t = toks[p];
      if (t.t === 'num') { p++; return node('num', t, { v: t.v, ty: t.fl ? T.double : t.uns ? (t.long || t.v > 65535 ? T.ulong : T.uint) : t.long ? T.long : t.v > 2147483647 ? T.ulong : t.v > 32767 && T.int.bits === 16 ? T.long : T.int }); }
      if (t.t === 'chr') { p++; return node('num', t, { v: t.v, ty: T.char }); }
      if (t.t === 'str') { p++; return node('str', t, { v: t.v }); }
      if (take('(')) { const a = expr(); need(')'); return a; }
      if (startsType()) { const ty = type().ty; if (at('{')) return node('ctor', t, { ty, args: braces().list, brace: true }); need('('); return node('ctor', t, { ty, args: args(')') }); }
      if (t.t === 'id') { p++; if (take('::')) return node('scope', t, { en: t.v, n: name() }); return node('id', t, { n: t.v }); }
      fail(t.t === 'eof' ? 'The code stops too early. Is a } or ) missing?' : `I didn’t expect ${t.v} here.`);
    }
    function postfix(a) {
      for (;;) {
        const t = toks[p];
        if (take('(')) a = node('call', t, { f: a, args: args(')') });
        else if (take('[')) { const i = expr(); need(']'); a = node('idx', t, { a, i }); }
        else if (take('.') || take('->')) a = node('mem', t, { o: a, n: name() });
        else if (at('++') || at('--')) { p++; a = node('inc', t, { op: t.v, a }); }
        else return a;
      }
    }

    function declaration(base) { const list = []; do list.push(init(declarator(base))); while (take(',')); need(';'); return list; }
    function block() { const t = need('{'), body = []; while (!at('}')) { if (toks[p].t === 'eof') throw new SketchError('This { never gets its closing }', t.line, t.file); body.push(statement()); } p++; return { s: 'block', body }; }
    function statement() {
      const t = toks[p], st = (s, more) => ({ s, line: t.line, file: t.file, ...more });
      if (at('{')) return block();
      if (take(';')) return st('block', { body: [] });
      if (take('if')) { need('('); const c = expr(); need(')'); const a = statement(), b = take('else') ? statement() : null; return st('if', { c, a, b }); }
      if (take('while')) { need('('); const c = expr(); need(')'); return st('while', { c, body: statement() }); }
      if (take('do')) { const body = statement(); if (!take('while')) fail('do needs a while at the end.'); need('('); const c = expr(); need(')'); need(';'); return st('do', { c, body }); }
      if (take('for')) {
        need('('); let a = null;
        if (startsType()) {
          const d = declarator(type());
          if (take(':')) { const list = expr(); need(')'); return st('each', { d, list, body: statement() }); }
          const ds = [init(d)]; while (take(',')) ds.push(init(declarator({ ty: d.ty, isConst: d.isConst }))); need(';'); a = st('decl', { list: ds });
        } else if (!take(';')) { a = st('expr', { a: expr() }); need(';'); }
        const c = at(';') ? null : expr(); need(';'); const n = at(')') ? null : expr(); need(')');
        return st('for', { a, c, n, body: statement() });
      }
      if (take('switch')) {
        need('('); const v = expr(); need(')'); need('{'); const parts = [];
        while (!take('}')) {
          if (take('case')) { const c = cond(); need(':'); parts.push({ c }); } else if (at('default')) { p++; need(':'); parts.push({ def: true }); } else parts.push({ st: statement() });
        }
        return st('switch', { v, parts });
      }
      if (take('break')) { need(';'); return st('break'); }
      if (take('continue')) { need(';'); return st('continue'); }
      if (take('return')) { const a = at(';') ? null : at('{') ? braces() : expr(); need(';'); return st('return', { a }); }
      if (at('enum') || at('struct')) fail('Move this struct or enum above your functions.');
      if (startsType() && !at('(', 1)) return st('decl', { list: declaration(type()) });
      const a = expr(); need(';'); return st('expr', { a });
    }
    function params() {
      need('('); const ps = []; if (take(')')) return ps;
      if (at('void') && at(')', 1)) { p += 2; return ps; }
      do { const d = declarator(type()); if (take('=')) d.init = assign(); ps.push(d); } while (take(',')); need(')'); return ps;
    }

    const prog = { funcs: [], vars: [], enums: [] };
    function enumeration() {
      const scoped = take('class') || take('struct'), n = at('{') ? '' : name(), ty = { ...T.int, n: n || 'int', en: true };
      if (take(':')) type();
      need('{'); const items = []; while (!at('}')) { const t = toks[p], nm = name(); items.push({ n: nm, line: t.line, v: take('=') ? cond() : null }); if (!take(',')) break; } need('}');
      if (n) types.set(n, ty); prog.enums.push({ n, ty, scoped: !!scoped, items });
      if (at(';')) p++; else { const list = declaration({ ty }); prog.vars.push(...list); }
    }
    function struct() {
      const S = { n: name(), k: 'obj', fields: [], methods: new Map(), ctors: [] }; types.set(S.n, S);
      Object.defineProperty(S, 'size', { get: () => S.fields.reduce((a, f) => a + (f.type || f.ty).size, 0) });
      need('{');
      while (!take('}')) {
        if (toks[p].t === 'eof') fail('This struct never gets its closing };');
        if ((at('public') || at('private') || at('protected')) && at(':', 1)) { p += 2; continue; }
        take('explicit'); const t = toks[p];
        if (at(S.n) && at('(', 1)) {
          p++; const f = { name: S.n, params: params(), inits: [], ret: T.void, self: S, line: t.line, file: t.file };
          if (take(':')) do { const n = name(); need(at('{') ? '{' : '('); f.inits.push({ n, args: args(toks[p - 1].v === '{' ? '}' : ')'), line: t.line, file: t.file }); } while (take(','));
          f.body = block(); S.ctors.push(f); prog.funcs.push(f); take(';'); continue;
        }
        const base = type(), d = declarator(base);
        if (at('(')) { const f = { name: d.name, params: params(), ret: d.ty, retRef: d.ref, self: S, line: t.line, file: t.file }; take('const'); f.body = block(); S.methods.set(d.name, f); prog.funcs.push(f); take(';'); continue; }
        S.fields.push(init(d)); while (take(',')) S.fields.push(init(declarator(base))); need(';');
      }
      if (!take(';')) { if (toks[p].t === 'id' && !startsType()) prog.vars.push(...declaration({ ty: S })); else { const q = toks[p - 1]; throw new SketchError('A ; is missing after the } of this struct.', q.line, q.file); } }
    }
    while (toks[p].t !== 'eof') {
      if (take(';')) continue;
      if (take('enum')) { enumeration(); continue; }
      if (at('struct') || at('class')) { p++; struct(); continue; }
      if (at('ISR')) fail('This sketch controls the real chip directly, which the simulator can’t do.');
      const t = toks[p];
      if (!startsType()) fail(t.t === 'id' && at('(', 1) ? `${t.v}(...) is outside every function. Put it inside setup() or loop().` : t.v === '}' ? 'There is one } too many.' : `${t.v} is not a type I know. Is an #include missing?`);
      const base = type(), d = declarator(base);
      if (at('(') && (at(')', 1) || (toks[p + 1].t === 'id' && (WORDS.has(toks[p + 1].v) || types.has(toks[p + 1].v)) && !at('(', 2)))) {
        const f = { name: d.name, params: params(), ret: d.ty, line: t.line, file: t.file };
        if (take(';')) continue;                         // only an announcement of the function
        f.body = block(); prog.funcs.push(f); continue;
      }
      prog.vars.push(init(d)); while (take(',')) prog.vars.push(init(declarator(base))); need(';');
    }
    return prog;
  }

  // ---------- Turning it into steps ----------
  function copy(v) {
    if (Array.isArray(v)) return v.map(copy);
    if (!v || !v.$s) return v;
    const o = Object.create(null); for (const k in v) o[k] = k === '$s' ? v[k] : copy(v[k]); return o;
  }
  function blank(t) {
    if (t.k === 'arr') return Array.from({ length: Math.max(0, t.len) }, () => blank(t.of));
    if (t.k === 'obj') { const o = Object.create(null); o.$s = t; for (const f of t.fields) o[f.name] = blank(f.type); return o; }
    return t.k === 'str' || t.k === 'cstr' ? '' : t.k === 'native' || t.k === 'fn' ? null : 0;
  }

  function compile(files, mainFile, board) {
    const T = makeTypes(board.intBits), types = new Map();
    const toks = tokenize({ ...files }, mainFile, (h, line, file) => {
      const names = board.headers(h); if (typeof names === 'string') throw new SketchError(names, line, file);
      for (const n of names) types.set(n, { n, k: 'native', size: 4, def: board.classes[n] });
    });
    const prog = parse(toks, T, types);
    const code = [], where = [], globals = new Map(), funcs = new Map(), fns = [];
    let scopes = [], slots = 0, cur = null, loops = [], here = { line: 1, file: mainFile };
    const fail = (m, n = here) => { throw new SketchError(m, n.line, n.file); };
    const emit = f => { code.push(f); where.push(here); };
    const jump = (kind, to) => {
      const j = { to };
      emit(kind === 'always' ? v => { v.pc = j.to; } : kind === 'no' ? v => { if (!truth(v.s.pop())) v.pc = j.to; } : v => { if (truth(v.s.pop())) v.pc = j.to; });
      return j;
    };
    const mark = j => { j.to = code.length; };
    const key = s => (s === 'int' || T[s] ? T[s] : null);
    const num = (v, ty) => emit(s => s.s.push(v)) || ty;

    // Names
    let nGlobals = 0;
    const addGlobal = (n, ty, more) => { const g = { kind: 'G', i: nGlobals++, ty, ...more }; globals.set(n, g); return g; };
    const addLocal = (n, ty, more) => { const l = { kind: 'L', i: slots++, ty, ...more }; if (scopes[scopes.length - 1].has(n)) fail(`You already have something called ${n} here.`); scopes[scopes.length - 1].set(n, l); return l; };
    function find(n) {
      for (let i = scopes.length - 1; i >= 0; i--) if (scopes[i].has(n)) return scopes[i].get(n);
      if (cur?.self) { const f = cur.self.fields.find(x => x.name === n); if (f) return { kind: 'F', ty: f.type, n, isConst: f.isConst }; }
      if (globals.has(n)) return globals.get(n);
      const c = board.constants[n];
      if (c) return { kind: 'C', ty: c[0].def || c[0].k ? c[0] : key(c[0]) || (types.get(c[0]) ?? { n: c[0], k: 'native', size: 4, def: board.classes[c[0]] }), v: c[1] };
      return null;
    }
    function unknown(n) {
      const all = [...globals.keys(), ...funcs.keys(), ...Object.keys(board.functions), ...Object.keys(board.constants), ...scopes.flatMap(s => [...s.keys()])];
      const same = all.find(x => x.toLowerCase() === n.toLowerCase());
      const near = same || all.find(x => Math.abs(x.length - n.length) < 2 && n.length > 3 && distance(x, n) === 1);
      fail(`${n} was not declared.` + (same ? ` Did you mean ${same}? Capital letters matter.` : near ? ` Did you mean ${near}?` : ' Check the spelling, or create it first.'));
    }
    function distance(a, b) {
      let row = [...Array(b.length + 1).keys()];
      for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
      return row[b.length];
    }

    // Known at compile time: needed for list sizes, case labels and enums.
    function constant(e) {
      if (e.e === 'num') return e.v;
      if (e.e === 'id') { const x = find(e.n); if (x && 'v' in x && typeof x.v === 'number') return x.v; }
      if (e.e === 'scope') return scoped(e).v;
      if (e.e === 'un') { const a = constant(e.a); return e.op === '-' ? -a : e.op === '~' ? ~a : a; }
      if (e.e === 'cast') return wrap(constant(e.a), e.ty);
      if (e.e === 'sizeof') return sizeOf(e);
      if (e.e === 'bin') { const a = constant(e.a), b = constant(e.b), r = { '+': a + b, '-': a - b, '*': a * b, '/': Math.trunc(a / b), '%': a % b, '<<': a << b, '|': a | b }[e.op]; if (r !== undefined) return r; }
      fail('This number must be fixed: use a number or a const.', e);
    }
    function resolve(d) {                                   // the full type, list sizes included
      let ty = d.ty;
      for (const dim of [...d.dims].reverse()) {
        let len = dim ? constant(dim) : -1;
        if (!dim && d.init) len = d.init.e === 'init' ? d.init.list.length : d.init.e === 'str' ? d.init.v.length + 1 : -1;
        ty = arrayOf(ty, len);
      }
      return ty;
    }
    function scoped(e) { const en = prog.enums.find(x => x.n === e.en); const v = en?.values.get(e.n); if (v === undefined) fail(`${e.en} has no ${e.n}`, e); return { v, ty: en.ty }; }
    function typeOf(e) { const keep = code.length, h = here, sl = slots; const t = gen(e); code.length = where.length = keep; here = h; slots = sl; return t; }
    const sizeOf = e => (e.ty || typeOf(e.a)).size;

    // Converting one kind of value into another
    function convert(from, to, e) {
      if (from === to || to.k === 'any' || from.k === 'any') return;
      if (isNum(to)) {
        if (isNum(from)) { if (!(from.int && to.int && !to.bool && (to.bits > from.bits && (!from.uns || true) && !(to.uns && !from.uns)))) emit(v => { v.s[v.s.length - 1] = wrap(v.s[v.s.length - 1], to); }); return; }
        if (to.bool) { emit(v => { v.s[v.s.length - 1] = truth(v.s[v.s.length - 1]); }); return; }
        if (from.k === 'void') fail('This function gives nothing back, so there is no value to use.', e);
        fail(`You can’t put text or an object where a number (${to.n}) is needed.`, e);
      }
      if (to.k === 'str') { if (isText(from) || isNum(from)) { emit(v => { v.s.push(show(v.s.pop(), from)); }); return; } }
      if (to.k === 'cstr' && (from.k === 'cstr' || (from.k === 'arr' && from.of.ch))) return;
      if (to.k === 'cstr' && from.k === 'str') fail('Add .c_str() to use a String here.', e);
      if (to.k === 'arr' && from.k === 'arr' && to.of.k === from.of.k) return;
      if (to.k === from.k && (to.n === from.n || to.k === 'fn')) return;
      if ((to.k === 'native' || to.k === 'fn') && e?.e === 'num' && e.v === 0) { emit(v => { v.s.pop(); v.s.push(null); }); return; }
      fail(`This is ${from.n}, but ${to.n} is needed here.`, e);
    }

    const arith = (a, b) => (!a.int || !b.int ? T.double : (() => { const bits = Math.max(a.bits, b.bits, T.int.bits), uns = (a.uns && a.bits === bits) || (b.uns && b.bits === bits); return bits === 32 ? (uns ? T.ulong : T.int.bits === 32 ? T.int : T.long) : uns ? T.uint : T.int; })());
    function operator(op, a, b, e) {
      if (isText(a) || isText(b)) {
        if (op === '+' && (a.k === 'str' || b.k === 'str')) return [(x, y) => show(x, a) + show(y, b), T.String];
        if (['==', '!=', '<', '>'].includes(op) && (a.k === 'str' || b.k === 'str')) return [{ '==': (x, y) => +(text(x) === text(y)), '!=': (x, y) => +(text(x) !== text(y)), '<': (x, y) => +(text(x) < text(y)), '>': (x, y) => +(text(x) > text(y)) }[op], T.bool];
        if (op === '+' && isNum(b) && b.int) return [(x, y) => text(x).slice(y), T.cstr];
        if (op === '-' && isText(b)) return [(x, y) => text(y).length - text(x).length, T.int];
        if (op === '+') fail('To join text with +, make the first part a String: String("...") + ...', e);
        if (op === '==' || op === '!=') { if (isNum(b)) return [(x, y) => +((x === null) === (op === '==')), T.bool]; fail('This compares two addresses, not two texts. Use strcmp() or String.', e); }
      }
      if (a.k === 'any' || b.k === 'any') { a = a.k === 'any' ? b : a; b = b.k === 'any' ? a : b; if (a.k === 'any') a = b = T.double; }
      if (!isNum(a) || !isNum(b)) fail(`${op} doesn’t work with ${!isNum(a) ? a.n : b.n}.`, e);
      const t = arith(a, b), c = t.int ? x => wrap(x, t) : x => x;
      const cmp = { '<': (x, y) => +(c(x) < c(y)), '>': (x, y) => +(c(x) > c(y)), '<=': (x, y) => +(c(x) <= c(y)), '>=': (x, y) => +(c(x) >= c(y)), '==': (x, y) => +(c(x) === c(y)), '!=': (x, y) => +(c(x) !== c(y)) }[op];
      if (cmp) return [t.uns ? cmp : { '<': (x, y) => +(x < y), '>': (x, y) => +(x > y), '<=': (x, y) => +(x <= y), '>=': (x, y) => +(x >= y), '==': (x, y) => +(x === y), '!=': (x, y) => +(x !== y) }[op], T.bool];
      if (!t.int) {
        const f = { '+': (x, y) => x + y, '-': (x, y) => x - y, '*': (x, y) => x * y, '/': (x, y) => x / y }[op];
        if (!f) fail(`${op} only works with whole numbers. Put (int) in front.`, e);
        return [f, a.n === 'double' || b.n === 'double' ? T.double : T.float];
      }
      const sh = a.bits < T.int.bits ? T.int : a;
      return { '+': [(x, y) => c(x + y), t], '-': [(x, y) => c(x - y), t], '*': [(x, y) => c(Math.imul(x, y)), t],
        '/': [(x, y) => (c(y) === 0 ? 0 : c(c(x) / c(y))), t], '%': [(x, y) => (c(y) === 0 ? 0 : c(c(x) % c(y))), t],
        '&': [(x, y) => c(x & y), t], '|': [(x, y) => c(x | y), t], '^': [(x, y) => c(x ^ y), t],
        '<<': [(x, y) => wrap(x << y, sh), sh], '>>': [(x, y) => (sh.uns ? x >>> y : x >> y), sh] }[op];
    }
    const apply = f => emit(v => { const b = v.s.pop(), a = v.s.pop(); v.s.push(f(a, b)); });

    // A place that can be written to: pushes the container and the key.
    function place(e, writing) {
      here = e;
      if (e.e === 'id') {
        const x = find(e.n); if (!x) unknown(e.n);
        if (x.kind === 'C' && x.ty.k !== 'native') fail(`${e.n} is a fixed value, so you can’t change it.`, e);
        if (writing && x.isConst) fail(`${e.n} is const, so it can’t change. Remove const if you need to change it.`, e);
        const i = x.i;
        if (x.ref && !['obj', 'arr', 'native'].includes(x.ty.k)) emit(v => { const r = v.L[i]; v.s.push(r.c, r.k); });
        else if (x.kind === 'L') emit(v => v.s.push(v.L, i)); else if (x.kind === 'G') emit(v => v.s.push(v.G, i)); else emit(v => v.s.push(v.L[0], x.n));
        return x.ty;
      }
      if (e.e === 'mem') {
        const t = gen(e.o); here = e;
        if (t.k === 'native' && t.def?.fields?.[e.n]) { emit(v => v.s.push(e.n)); return key(t.def.fields[e.n]); }
        const f = t.k === 'obj' && t.fields.find(x => x.name === e.n); if (!f) fail(`${t.n} has nothing called ${e.n}.`, e);
        emit(v => v.s.push(e.n)); return f.type;
      }
      if (e.e === 'idx') {
        const t = gen(e.a), ti = gen(e.i); here = e;
        if (t.k !== 'arr') fail('Only a list can have [ ] after it.', e);
        if (!isNum(ti)) fail('The number in [ ] must be a whole number.', e);
        const label = e.a.e === 'id' ? e.a.n : 'this list';
        emit(v => { const i = v.s[v.s.length - 1], a = v.s[v.s.length - 2]; if (!(i >= 0 && i < a.length)) v.stop(`${label}[${i}] doesn’t exist. ${label} has ${a.length} items, numbered 0 to ${a.length - 1}.`); });
        return t.of;
      }
      if (e.e === 'un' && e.op === '*') { const t = gen(e.a); if (t.k !== 'arr') fail('The simulator can only use * with lists.', e); emit(v => v.s.push(0)); return t.of; }
      if (e.e === 'inc' && e.pre) { gen(e); emit(v => v.s.pop()); return place(e.a, writing); }
      fail('You can only change a variable, not a result.', e);
    }
    const load = () => emit(v => { const k = v.s.pop(), c = v.s.pop(); v.s.push(c[k]); });
    const store = () => emit(v => { const x = v.s.pop(), k = v.s.pop(), c = v.s.pop(); c[k] = x; v.s.push(x); });
    const clone = t => { if (t.k === 'obj') emit(v => v.s.push(copy(v.s.pop()))); };

    // Every expression leaves exactly one value on the stack and returns its type.
    function gen(e) {
      here = e;
      switch (e.e) {
        case 'num': num(e.v); return e.ty;
        case 'str': num(e.v); return T.cstr;
        case 'scope': { const s = scoped(e); num(s.v); return s.ty; }
        case 'id': {
          const x = find(e.n);
          if (!x) { const f = funcs.get(e.n); if (f) { emit(v => v.s.push(f)); return T.fn; } if (e.n === 'this' && cur?.self) { emit(v => v.s.push(v.L[0])); return cur.self; } if (e.n === 'nullptr' || e.n === 'NULL') { emit(v => v.s.push(null)); return T.any; } unknown(e.n); }
          const i = x.i;
          if (x.kind === 'C') num(x.v);
          else if (x.ref && !['obj', 'arr', 'native'].includes(x.ty.k)) emit(v => { const r = v.L[i]; v.s.push(r.c[r.k]); });
          else if (x.kind === 'L') emit(v => v.s.push(v.L[i])); else if (x.kind === 'G') emit(v => v.s.push(v.G[i])); else emit(v => v.s.push(v.L[0][x.n]));
          return x.ty;
        }
        case 'mem': case 'idx': {
          if (e.e === 'idx') { const t = typeOf(e.a); if (isText(t) && t.k !== 'arr') { gen(e.a); gen(e.i); apply((s, i) => { const c = text(s).charCodeAt(i); return c === c ? c : 0; }); return T.char; } }
          const t = place(e); load(); return t;
        }
        case 'un': {
          if (e.op === '&') { const t = typeOf(e.a); if (['obj', 'arr', 'native'].includes(t.k)) return gen(e.a); fail('The simulator can’t use & to take an address. Use a reference (int& x) in the function.', e); }
          if (e.op === '*') { const t = place(e); load(); return t; }
          const t = gen(e.a); here = e;
          if (e.op === '!') { emit(v => v.s.push(truth(v.s.pop()) ^ 1)); return T.bool; }
          if (!isNum(t)) fail(`${e.op} doesn’t work with ${t.n}.`, e);
          const r = t.int ? arith(t, T.int) : t;
          if (e.op === '-') emit(v => v.s.push(wrap(-v.s.pop(), r))); else if (e.op === '~') emit(v => v.s.push(wrap(~v.s.pop(), r)));
          return r;
        }
        case 'inc': {
          const t = place(e.a, true); here = e; if (!isNum(t)) fail(`${e.op} only works with numbers.`, e);
          const d = e.op === '++' ? 1 : -1, pre = e.pre;
          emit(v => { const k = v.s.pop(), c = v.s.pop(), o = c[k], n = wrap(o + d, t); c[k] = n; v.s.push(pre ? n : o); }); return t;
        }
        case 'asg': {
          const t = place(e.a, true);
          if (t.k === 'arr') fail('You can’t copy a whole list with =. Copy the items one by one in a for loop.', e);
          if (e.op) { emit(v => { const n = v.s.length; v.s.push(v.s[n - 2][v.s[n - 1]]); }); const b = gen(e.b); here = e; const [f, r] = operator(e.op, t, b, e); apply(f); convert(r, t, e); }
          else if (e.b.e === 'init') value(t, e.b); else { const b = gen(e.b); clone(b); here = e; convert(b, t, e.b); }
          store(); return t;
        }
        case 'bin': {
          if (e.op === '&&' || e.op === '||') {
            const or = e.op === '||'; gen(e.a); const j = jump(or ? 'yes' : 'no'); gen(e.b); emit(v => v.s.push(truth(v.s.pop()))); const end = jump('always'); mark(j); num(or ? 1 : 0); mark(end); return T.bool;
          }
          const a = gen(e.a), b = gen(e.b); here = e; const [f, t] = operator(e.op, a, b, e); apply(f); return t;
        }
        case 'cond': {
          gen(e.c); const no = jump('no'), ta = typeOf(e.a), tb = typeOf(e.b);
          const t = ta === tb ? ta : isNum(ta) && isNum(tb) ? arith(ta, tb) : ta.k === 'str' || tb.k === 'str' ? T.String : ta;
          convert(gen(e.a), t, e.a); const end = jump('always'); mark(no); convert(gen(e.b), t, e.b); mark(end); return t;
        }
        case 'comma': gen(e.a); emit(v => v.s.pop()); return gen(e.b);
        case 'cast': { const t = gen(e.a); convert(t, e.ty, e.a); return e.ty; }
        case 'sizeof': num(sizeOf(e)); return T.ulong;
        case 'ctor': {
          if (isNum(e.ty)) { if (e.args.length !== 1) fail(`${e.ty.n}( ) needs one value.`, e); convert(gen(e.args[0]), e.ty, e); return e.ty; }
          if (e.ty.k === 'str') { const ts = e.args.map(gen); here = e; const n = ts.length; emit(v => { const a = v.s.splice(v.s.length - n); v.s.push(!n ? '' : isNum(ts[0]) && ts[0].int && !ts[0].ch ? show(a[0], ts[0], a[1]).toLowerCase() : show(a[0], ts[0], a[1])); }); return e.ty; }
          value(e.ty, e.brace ? { e: 'init', list: e.args, line: e.line, file: e.file } : null, e.brace ? null : e.args); return e.ty;
        }
        case 'init': fail('A { } list can only be used when you create something.', e); break;
        case 'call': return call(e);
      }
      fail('The simulator doesn’t know this.', e);
    }

    // Pushes a new value of type t, filled from = ..., { ... } or ( ... ).
    function value(t, init, args) {
      if (init) here = init;
      if (t.k === 'arr') {
        if (t.len < 0) fail('This list needs a size, like [10].');
        if (!init) { emit(v => v.s.push(blank(t))); return; }
        if (init.e === 'str') { const s = init.v; if (s.length >= t.len) fail(`This text needs ${s.length + 1} places (one is for the hidden end mark), but there are ${t.len}.`, init); emit(v => { const a = blank(t); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); v.s.push(a); }); return; }
        if (init.e !== 'init') fail('Fill a list with { }.', init);
        if (init.list.length > t.len) fail(`There are ${init.list.length} items, but the list has room for ${t.len}.`, init);
        emit(v => v.s.push(blank(t)));
        init.list.forEach((x, i) => { value(t.of, x); emit(v => { const y = v.s.pop(); v.s[v.s.length - 1][i] = y; }); }); return;
      }
      if (t.k === 'obj' && init && init.e !== 'init') { const f = gen(init); clone(f); convert(f, t, init); return; }
      if (t.k === 'obj') {
        const list = args || init?.list;
        emit(v => v.s.push(blank(t)));
        const set = (f, go) => { go(); emit(v => { const y = v.s.pop(); v.s[v.s.length - 1][f.name] = y; }); };
        const ctor = t.ctors.length && t.ctors.find(c => c.params.length === (list?.length ?? 0));
        if (t.ctors.length && !ctor) fail(`${t.n} needs ${t.ctors[0].params.length} value(s) to start.`);
        for (const [i, f] of t.fields.entries()) {
          if (!ctor && list && i < list.length) set(f, () => value(f.type, list[i])); else if (f.init || f.args) set(f, () => value(f.type, f.init, f.args));
        }
        if (!ctor && list && list.length > t.fields.length) fail(`${t.n} only has ${t.fields.length} parts.`);
        if (ctor) { emit(v => v.s.push(v.s[v.s.length - 1])); pass(ctor, list || []); invoke(ctor, true); emit(v => v.s.pop()); }
        return;
      }
      if (t.k === 'native') {
        if (init && init.e !== 'init') { const f = gen(init); convert(f, t, init); return; }
        const a = args || init?.list || [], n = a.length, def = t.def; a.forEach(x => gen(x)); if (!def?.make) fail(`${t.n} can’t be created in the simulator.`);
        emit(v => { const x = v.s.splice(v.s.length - n); v.s.push(def.make(v.dev, x, v)); }); return;
      }
      const one = init?.e === 'init' ? init.list[0] : init || args?.[0];
      if (!one) { emit(v => v.s.push(blank(t))); return; }
      const f = gen(one); if (t.k !== 'any') convert(f, t, one);
    }

    function pass(f, args) {
      const min = f.params.filter(x => !x.init).length;
      if (args.length < min || args.length > f.params.length) fail(`${f.name}() needs ${f.params.length} value(s), but you gave it ${args.length}.`);
      f.params.forEach((q, i) => {
        const a = args[i] || q.init;
        if (q.ref && !q.isConst && !['obj', 'arr', 'native'].includes(q.type.k)) { const t = place(a, true); if (t !== q.type) fail(`${f.name}() needs a ${q.type.n} variable here.`, a); emit(v => { const k = v.s.pop(), c = v.s.pop(); v.s.push({ c, k }); }); return; }
        if (a.e === 'init') { value(q.type, a); return; }
        const t = gen(a); if (!q.ref) clone(t); convert(t, q.type, a);
      });
    }
    function invoke(f, self) {
      const n = f.params.length;
      emit(v => {
        if (v.frames.length > 400) v.stop(`${f.name}() keeps calling itself and never stops.`);
        const L = new Array(f.slots), off = self ? 1 : 0;
        for (let i = n - 1; i >= 0; i--) L[i + off] = v.s.pop();
        if (self) L[0] = v.s.pop();
        v.frames.push({ pc: v.pc, L: v.L }); v.L = L; v.pc = f.at;
      });
    }
    function call(e) {
      const f = e.f;
      if (f.e === 'mem') {
        const t = typeOf(f.o);
        if (t.k === 'str' || t.k === 'native') {
          const m = (t.k === 'str' ? board.stringMethods : t.def?.methods)?.[f.n];
          if (!m) { const same = Object.keys((t.k === 'str' ? board.stringMethods : t.def?.methods) || {}).find(x => x.toLowerCase() === f.n.toLowerCase()); fail(`${t.n} has no ${f.n}() in the simulator.` + (same ? ` Did you mean ${same}?` : ''), f); }
          const changes = m[3] === 'changes'; if (changes) place(f.o, true); else gen(f.o);
          const ts = e.args.map(gen), n = ts.length; here = e;
          if (changes) emit(v => { const a = v.s.splice(v.s.length - n), k = v.s.pop(), c = v.s.pop(); c[k] = m[1](v, c[k], a, ts); v.s.push(0); });
          else emit(v => { const a = v.s.splice(v.s.length - n), o = v.s.pop(); if (o == null) v.stop('This object was never opened or started.'); v.now += m[2] || 0; v.s.push(m[1](v, o, a, ts) ?? 0); });
          return typeof m[0] === 'function' ? m[0](ts, T) : key(m[0]) || types.get(m[0]) || { n: m[0], k: 'native', size: 4, def: board.classes[m[0]] };
        }
        if (t.k !== 'obj') fail(`${t.n} has no functions like ${f.n}().`, f);
        const m = t.methods.get(f.n);
        if (m) { gen(f.o); pass(m, e.args); here = e; invoke(m, true); return m.ret; }
        const fd = t.fields.find(x => x.name === f.n); if (!fd || fd.type.k !== 'fn') fail(`${t.n} has no function called ${f.n}.`, f);
      } else if (f.e === 'id') {
        const own = !find(f.n) && ((cur?.self?.methods.get(f.n)) || funcs.get(f.n));
        if (own) { if (own.self) emit(v => v.s.push(v.L[0])); pass(own, e.args); here = e; invoke(own, !!own.self); return own.ret; }
        const b = !find(f.n) && board.functions[f.n];
        if (b) {
          if (b[3] != null && e.args.length < b[3]) fail(`${f.n}() needs ${b[3]} value(s), but you gave it ${e.args.length}.`, e);
          const ts = e.args.map(gen), n = ts.length, cost = b[2] || 0; here = e; const go = b[1];
          ts.forEach((t, i) => { if (t.k === 'void') fail('This function gives nothing back, so there is no value to use.', e.args[i]); });
          emit(v => { const a = v.s.splice(v.s.length - n); v.now += cost; v.s.push(go(v, a, ts) ?? 0); });
          return typeof b[0] === 'function' ? b[0](ts, T, arith) : key(b[0]);
        }
        if (!find(f.n)) unknown(f.n);
      }
      const t = gen(f); if (t.k !== 'fn') fail('This is not a function.', e);
      emit(v => { const fn = v.s.pop(); if (!fn) v.stop('There is no function here to call.'); v.frames.push({ pc: v.pc, L: v.L }); v.L = new Array(fn.slots); v.pc = fn.at; }); return T.void;
    }

    // Statements
    function declare(d) {
      here = d; const ty0 = resolve(d); let ty = ty0;
      if (ty.k === 'void') fail('A variable can’t be void.', d);
      if (d.isStatic) { const g = { kind: 'G', i: nGlobals++, ty, isConst: d.isConst }; if (scopes[scopes.length - 1].has(d.name)) fail(`You already have something called ${d.name} here.`); scopes[scopes.length - 1].set(d.name, g); const i = g.i; emit(v => v.s.push(v.G[i] === undefined ? 1 : 0)); const j = jump('no'); value(ty, d.init, d.args); emit(v => { v.G[i] = v.s.pop(); }); mark(j); return; }
      if (d.ref) {
        if (!d.init) fail('A reference must be connected to something with =.', d);
        if (['obj', 'arr', 'native'].includes(ty.k) || d.isConst) { const t = gen(d.init); convert(t, ty, d.init); const l = addLocal(d.name, ty, { isConst: d.isConst }); emit(v => { v.L[l.i] = v.s.pop(); }); return; }
        place(d.init, true); emit(v => { const k = v.s.pop(), c = v.s.pop(); v.s.push({ c, k }); }); const l = addLocal(d.name, ty, { ref: true }); emit(v => { v.L[l.i] = v.s.pop(); }); return;
      }
      if (ty.k === 'any') ty = typeOf(d.init);
      value(ty, d.init, d.args); const more = { isConst: d.isConst };
      if (d.isConst && isNum(ty) && d.init) try { more.v = wrap(constant(d.init), ty); } catch { /* only known while running */ }
      const l = addLocal(d.name, ty, more); emit(v => { v.L[l.i] = v.s.pop(); });
    }
    function inScope(go) { scopes.push(new Map()); go(); scopes.pop(); }
    function statement(x) {
      if (x.line) here = x;
      const drop = () => emit(v => { v.s.pop(); });
      switch (x.s) {
        case 'block': inScope(() => x.body.forEach(statement)); return;
        case 'decl': x.list.forEach(declare); return;
        case 'expr': if (x.a.e === 'bin' && x.a.op === '==') fail('== only compares. To change a value, use a single =', x); gen(x.a); drop(); return;
        case 'if': {
          if (x.c.e === 'asg' && !x.c.op) fail('A single = changes the value. To compare, use ==', x.c);
          gen(x.c); const no = jump('no'); inScope(() => statement(x.a)); if (!x.b) return mark(no); const end = jump('always'); mark(no); inScope(() => statement(x.b)); mark(end); return;
        }
        case 'while': { const top = code.length, l = { brk: [], cont: [] }; loops.push(l); gen(x.c); const out = jump('no'); inScope(() => statement(x.body)); l.cont.forEach(mark); jump('always', top); mark(out); loops.pop().brk.forEach(mark); return; }
        case 'do': { const top = code.length, l = { brk: [], cont: [] }; loops.push(l); inScope(() => statement(x.body)); l.cont.forEach(mark); gen(x.c); jump('yes', top); loops.pop().brk.forEach(mark); return; }
        case 'for': inScope(() => {
          if (x.a) statement(x.a); const top = code.length, l = { brk: [], cont: [] }; loops.push(l); let out; if (x.c) { gen(x.c); out = jump('no'); }
          inScope(() => statement(x.body)); l.cont.forEach(mark); if (x.n) { gen(x.n); drop(); } jump('always', top); if (out) mark(out); loops.pop().brk.forEach(mark);
        }); return;
        case 'each': inScope(() => {
          const t = gen(x.list); if (t.k !== 'arr') fail('for (x : list) needs a list.', x);
          const list = slots++, i = slots++, ty = x.d.ty.k === 'any' ? t.of : x.d.ty, item = addLocal(x.d.name, ty, { isConst: x.d.isConst });
          emit(v => { v.L[list] = v.s.pop(); v.L[i] = 0; }); const top = code.length, l = { brk: [], cont: [] }; loops.push(l);
          emit(v => v.s.push(v.L[i] < v.L[list].length ? 1 : 0)); const out = jump('no'); emit(v => v.s.push(v.L[list][v.L[i]])); if (!x.d.ref) clone(t.of); convert(t.of, ty, x); emit(v => { v.L[item.i] = v.s.pop(); });
          inScope(() => statement(x.body)); l.cont.forEach(mark); emit(v => { v.L[i]++; }); jump('always', top); mark(out); loops.pop().brk.forEach(mark);
        }); return;
        case 'switch': inScope(() => {
          const t = gen(x.v); if (!isNum(t) || !t.int) fail('switch only works with whole numbers.', x);
          const tmp = slots++; emit(v => { v.L[tmp] = v.s.pop(); }); const js = []; let def = null;
          for (const q of x.parts) if (q.c) { const c = constant(q.c); emit(v => v.s.push(v.L[tmp] === c ? 1 : 0)); js.push([q, jump('yes')]); }
          const other = jump('always'); loops.push({ brk: [], cont: null });
          for (const q of x.parts) { if (q.c) mark(js.find(z => z[0] === q)[1]); else if (q.def) { def = true; mark(other); } else statement(q.st); }
          if (!def) mark(other); loops.pop().brk.forEach(mark);
        }); return;
        case 'break': if (!loops.length) fail('break only works inside a loop or a switch.', x); loops[loops.length - 1].brk.push(jump('always')); return;
        case 'continue': { const l = [...loops].reverse().find(q => q.cont); if (!l) fail('continue only works inside a loop.', x); l.cont.push(jump('always')); return; }
        case 'return': {
          if (x.a && cur.ret.k === 'void') fail(`${cur.name}() is void, so it can’t give a value back.`, x);
          if (!x.a && cur.ret.k !== 'void') fail(`${cur.name}() must give back a ${cur.ret.n}.`, x);
          if (x.a) { if (x.a.e === 'init') value(cur.ret, x.a); else { const t = gen(x.a); clone(t); convert(t, cur.ret, x.a); } } else num(0);
          emit(back); return;
        }
      }
    }
    const back = v => { const f = v.frames.pop(); v.pc = f.pc; v.L = f.L; if (f.isr) { v.wake = f.wake; v.s.pop(); v.inISR = false; } };

    // Enums, structs, then global variables, then functions
    for (const en of prog.enums) { let n = 0; en.values = new Map(); for (const it of en.items) { if (it.v) n = constant(it.v); en.values.set(it.n, n); if (!en.scoped) globals.set(it.n, { kind: 'C', ty: en.ty, v: n }); n++; } }
    for (const f of prog.funcs) if (!f.self) { if (funcs.has(f.name) ) fail(`You have two functions called ${f.name}(). In the simulator every name can be used once.`, f); funcs.set(f.name, f); }
    for (const d of prog.vars) if (d.isConst && d.init && !d.dims.length && isNum(d.ty)) try { globals.set(d.name, { v: wrap(constant(d.init), d.ty), ty: d.ty }); } catch { globals.delete(d.name); }
    for (const S of types.values()) if (S.k === 'obj') S.fields.forEach(f => { here = f; f.type = resolve(f); });
    for (const f of prog.funcs) f.params.forEach(q => { q.type = resolve(q); });
    for (const d of prog.vars) {
      here = d; const ty = resolve(d), known = globals.get(d.name); if (known && known.kind) fail(`You already have something called ${d.name}.`, d);
      const g = addGlobal(d.name, ty, { isConst: d.isConst, ...(known ? { v: known.v } : {}) }); scopes = [new Map()];
      value(ty, d.init, d.args); emit(v => { v.G[g.i] = v.s.pop(); });
    }
    for (const need of ['setup', 'loop']) if (!funcs.has(need)) fail(`Your sketch has no ${need}() function.`, { line: 1, file: mainFile });
    here = funcs.get('setup'); invoke(funcs.get('setup')); emit(v => v.s.pop()); const again = code.length; here = funcs.get('loop'); invoke(funcs.get('loop')); emit(v => { v.s.pop(); v.loops++; }); jump('always', again);
    for (const f of prog.funcs) {
      cur = f; here = f; f.at = code.length; scopes = [new Map()]; slots = f.self ? 1 : 0; loops = [];
      f.params.forEach(q => addLocal(q.name, q.type, { ref: q.ref && !q.isConst, isConst: q.isConst }));
      for (const q of f.inits || []) { const fd = f.self.fields.find(z => z.name === q.n); if (!fd) fail(`${f.self.n} has no part called ${q.n}.`, q); value(fd.type, null, q.args); emit(v => { v.L[0][q.n] = v.s.pop(); }); }
      statement(f.body); num(0); emit(f.ret.k === 'void' ? back : v => v.stop(`${f.name}() ended without giving back a value. Add a return.`)); f.slots = slots; fns.push(f);
    }
    return { code, where, nGlobals };
  }

  // ---------- Running it ----------
  class Machine {
    constructor(program, dev, options = {}) {
      Object.assign(this, { program, dev, s: [], L: [], G: new Array(program.nGlobals), frames: [], pc: 0, now: options.startAt || 0, wake: 0, loops: 0, queue: [], masked: false, inISR: false, error: null, step: options.step || dev.board.step });
      dev.machine = this;
    }
    stop(message) { const w = this.program.where[this.pc - 1] || {}; throw new SketchError(message, w.line, w.file); }
    interrupt(fn) { if (this.queue.length < 50) this.queue.push(fn); }
    // Runs until the virtual clock (in microseconds) reaches `until`, or time runs out.
    run(until, deadline = Infinity) {
      const { code } = this.program; let n = 0;
      try {
        while (this.now < until) {
          if (this.queue.length && !this.masked && !this.inISR) {
            const fn = this.queue.shift(); this.frames.push({ pc: this.pc, L: this.L, isr: true, wake: this.wake }); this.wake = 0; this.inISR = true; this.L = new Array(fn.slots); this.pc = fn.at;
          }
          if (this.wake > this.now) { this.now = Math.min(this.wake, until); continue; }
          code[this.pc++](this); this.now += this.step;
          if ((++n & 4095) === 0 && performance.now() > deadline) return false;
        }
        return true;
      } catch (e) {
        if (!(e instanceof SketchError)) { const w = this.program.where[this.pc - 1] || {}; e = new SketchError('The simulator got stuck here: ' + e.message, w.line, w.file); }
        this.error = e; return true;
      }
    }
  }
  return { compile, Machine, text, show, wrap };
})();
if (typeof module !== 'undefined') module.exports = { SimEngine, SketchError };
