/* Texas Hold'em. Cards 0–51 are grouped by suit (♠ ♥ ♣ ♦) and then rank (2 through A).
   All returned probabilities are percentages in [0, 100]. No network or storage is used. */
(() => {
  'use strict';
  const unit = 10000000;
  const labels = ['高牌', '一对', '两对', '三条', '顺子', '同花', '葫芦', '四条', '同花顺'];
  const A = new Uint16Array(52), B = new Uint16Array(52);
  const C = new Uint16Array(52), D = new Uint16Array(52);
  const suits = [A, B, C, D];
  for (let c = 0; c < 52; c++) suits[Math.floor(c / 13)][c] = 1 << (c % 13);

  // The 13 bits of a rank mask represent 2,3,...,K,A. Kickers use four bits each.
  const hi = new Uint8Array(8192), lower = new Uint16Array(8192);
  const top2 = new Uint16Array(8192), top3 = new Uint16Array(8192);
  const top5 = new Uint32Array(8192), straight = new Uint8Array(8192);
  const flush = new Uint32Array(8192);
  for (let m = 1; m < 8192; m++) {
    const h = hi[m] = 32 - Math.clz32(m);
    const rest = lower[m] = m ^ (1 << (h - 1));
    top2[m] = h * 16 + hi[rest];
    top3[m] = h * 256 + top2[rest];
    const starts = m & (m >> 1) & (m >> 2) & (m >> 3) & (m >> 4);
    straight[m] = starts ? 36 - Math.clz32(starts) : (m & 0x100f) === 0x100f ? 4 : 0;
    if (lower[lower[lower[rest]]]) {
      top5[m] = top2[m] * 4096 + top3[lower[rest]];
      flush[m] = straight[m] ? 8 * unit + straight[m] : 5 * unit + top5[m];
    }
  }

  // With at most seven cards, a flush cannot coexist with four of a kind or a full house.
  function score(a, b, c, d) {
    const suited = flush[a] || flush[b] || flush[c] || flush[d];
    if (suited) return suited;
    const ab = a | b, cd = c | d, all = ab | cd;
    const p = a & b, q = c & d;
    const pairs = p | q | (ab & cd);
    const trips = (p & cd) | (q & ab);
    if (trips) {
      const quads = p & q;
      if (quads) return 7 * unit + 16 * hi[quads] + hi[all ^ quads];
      const other = pairs ^ (1 << (hi[trips] - 1));
      if (other) return 6 * unit + 16 * hi[trips] + hi[other];
    }
    if (straight[all]) return 4 * unit + straight[all];
    if (trips) return 3 * unit + 256 * hi[trips] + top2[all ^ trips];
    if (lower[pairs]) {
      const topPairs = pairs ^ lower[lower[pairs]];
      return 2 * unit + 16 * top2[pairs] + hi[all ^ topPairs];
    }
    if (pairs) return unit + 4096 * hi[pairs] + top3[all ^ pairs];
    return top5[all];
  }

  function validate(cards, lengths) {
    if (!(Array.isArray(cards) || ArrayBuffer.isView(cards)) || !lengths.includes(cards.length)) {
      throw new RangeError('牌数不符');
    }
    let low = 0, high = 0;
    for (let i = 0; i < cards.length; i++) {
      const x = cards[i], bit = 1 << (x & 31);
      if (!Number.isInteger(x) || x < 0 || x > 51) throw new RangeError('牌号无效');
      if ((x < 32 ? low : high) & bit) throw new RangeError('不能使用重复牌');
      if (x < 32) low |= bit;
      else high |= bit;
    }
  }

  function rate(cards) {
    validate(cards, [5, 6, 7]);
    let a = 0, b = 0, c = 0, d = 0;
    for (let i = 0; i < cards.length; i++) {
      const x = cards[i];
      a |= A[x]; b |= B[x]; c |= C[x]; d |= D[x];
    }
    return score(a, b, c, d);
  }

  function deckExcept(cards) {
    const deck = [];
    for (let i = 0; i < 52; i++) if (!cards.includes(i)) deck.push(i);
    return deck;
  }

  function withPair(a, b, c, d, x, y) {
    return score(a | A[x] | A[y], b | B[x] | B[y], c | C[x] | C[y], d | D[x] | D[y]);
  }

  // Canonical suit order makes equivalent holdings and board permutations give the same estimate.
  function canonical(cards) {
    const keys = [0, 0, 0, 0];
    for (let i = 0; i < cards.length; i++) {
      const x = cards[i];
      keys[(x / 13) | 0] |= 1 << ((x % 13) + (i < 2 ? 13 : 0));
    }
    const order = [0, 1, 2, 3].sort((a, b) => keys[b] - keys[a]);
    return Array.from(cards, x => order.indexOf((x / 13) | 0) * 13 + (x % 13));
  }

  function odds(cards, opponents, trials = 30000) {
    validate(cards, [2, 5, 6, 7]);
    if (!Number.isInteger(opponents) || opponents < 1 || opponents > 9) throw new RangeError('对手人数须为 1 至 9');
    if (!Number.isSafeInteger(trials) || trials < 1) throw new RangeError('模拟次数须为正整数');
    const known = canonical(cards), deck = deckExcept(known);
    const x = known[0], y = known[1], missing = 7 - known.length;
    let a = 0, b = 0, c = 0, d = 0;
    for (let i = 2; i < known.length; i++) {
      const z = known[i];
      a |= A[z]; b |= B[z]; c |= C[z]; d |= D[z];
    }
    let wins = 0, ties = 0, shares = 0, samples = 0;
    // 2,520 units per pot keep 2-way through 10-way splits exact until final division.
    const exact = opponents === 1 && missing <= 1;
    if (exact) {
      // For each possible river, enumerate all C(45, 2) unordered opposing hole cards.
      for (let i = 0; i < (missing ? deck.length : 1); i++) {
        const z = deck[i];
        const aa = missing ? a | A[z] : a, bb = missing ? b | B[z] : b;
        const cc = missing ? c | C[z] : c, dd = missing ? d | D[z] : d;
        const us = withPair(aa, bb, cc, dd, x, y);
        for (let j = 0; j < deck.length - 1; j++) {
          if (missing && j === i) continue;
          for (let k = j + 1; k < deck.length; k++) {
            if (missing && k === i) continue;
            const them = withPair(aa, bb, cc, dd, deck[j], deck[k]);
            if (us > them) wins++;
            else if (us === them) ties++;
            samples++;
          }
        }
      }
      shares = 1260 * ties;
    } else {
      // Fixed-seed Mulberry32 and a partial Fisher–Yates shuffle. Each trial samples without
      // replacement. An opponent beating us ends the trial, regardless of the remaining hands.
      let seed = 0x621de14a;
      const draw = i => {
        seed = (seed + 0x6d2b79f5) | 0;
        let v = Math.imul(seed ^ (seed >>> 15), seed | 1);
        v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
        const j = i + Math.floor(((v ^ (v >>> 14)) >>> 0) / 4294967296 * (deck.length - i));
        const z = deck[j]; deck[j] = deck[i]; deck[i] = z;
        return z;
      };
      samples = trials;
      const fixed = missing ? 0 : withPair(a, b, c, d, x, y);
      for (let t = 0; t < trials; t++) {
        let aa = a, bb = b, cc = c, dd = d;
        for (let k = 0; k < missing; k++) {
          const z = draw(k);
          aa |= A[z]; bb |= B[z]; cc |= C[z]; dd |= D[z];
        }
        const us = fixed || withPair(aa, bb, cc, dd, x, y);
        let split = 1;
        for (let k = missing; k < missing + 2 * opponents; k += 2) {
          const them = withPair(aa, bb, cc, dd, draw(k), draw(k + 1));
          if (them > us) { split = 0; break; }
          if (them === us) split++;
        }
        if (split === 1) wins++;
        else if (split > 1) { ties++; shares += 2520 / split; }
      }
    }
    return {
      win: 100 * wins / samples,
      tie: 100 * ties / samples,
      equity: 100 * (wins * 2520 + shares) / (samples * 2520),
      exact, samples
    };
  }

  // These are hand-building probabilities, not winning outs. For a direct straight or flush
  // draw, count all runouts making the target (including straight flushes), even when another
  // stronger five-card selection is also possible. Otherwise count category improvements only.
  function draws(cards) {
    validate(cards, [5, 6]);
    const deck = deckExcept(cards);
    let a = 0, b = 0, c = 0, d = 0;
    for (const z of cards) {
      a |= A[z]; b |= B[z]; c |= C[z]; d |= D[z];
    }
    let best = score(a, b, c, d);
    const category = Math.floor(best / unit);
    let wantStraight = false, wantFlush = false;
    for (const z of deck) {
      const aa = a | A[z], bb = b | B[z], cc = c | C[z], dd = d | D[z];
      if (category < 4 && straight[aa | bb | cc | dd]) wantStraight = true;
      if (category < 5 && (flush[aa] || flush[bb] || flush[cc] || flush[dd])) wantFlush = true;
    }
    const kind = wantStraight ? (wantFlush ? '顺子或同花' : '顺子') : (wantFlush ? '同花' : '提升牌型');
    function hit(aa, bb, cc, dd) {
      const value = score(aa, bb, cc, dd);
      if (value > best) best = value;
      if (wantStraight || wantFlush) {
        return (wantStraight && straight[aa | bb | cc | dd]) ||
          (wantFlush && (flush[aa] || flush[bb] || flush[cc] || flush[dd]));
      }
      return value >= (category + 1) * unit;
    }
    const outs = [];
    let favorable = 0, total = 0;
    for (let i = 0; i < deck.length; i++) {
      const z = deck[i];
      const aa = a | A[z], bb = b | B[z], cc = c | C[z], dd = d | D[z];
      if (hit(aa, bb, cc, dd)) outs.push(z);
      if (cards.length === 5) {
        for (let j = i + 1; j < deck.length; j++) {
          const w = deck[j];
          if (hit(aa | A[w], bb | B[w], cc | C[w], dd | D[w])) favorable++;
          total++;
        }
      }
    }
    const next = 100 * outs.length / deck.length;
    return {
      next, byRiver: total ? 100 * favorable / total : next,
      cards: outs, kind, best: best === 80000013 ? '皇家同花顺' : labels[Math.floor(best / unit)]
    };
  }

  globalThis.Poker = Object.freeze({ rate, odds, draws });
})();
