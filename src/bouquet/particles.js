// Builds the particle buffers. Rose particles store only *where on which petal* they live
// (u, v on a parametric petal); the GPU evaluates the petal surface every frame, so blooming
// and wind move whole petals coherently — particles never scatter.
import * as THREE from 'three'
import { ROSES, LEAVES, rng, stemCurve, BUNDLE, WRAP_TOP, WRAP_H, WRAP_SMAX, BOW_S, coneR, coneY } from './layout'

const GOLDEN = 2.39996323
export const PER_ROSE = 13500
export const PETALS = 26 // 2 interleaved rings of 13 ray petals
export const BRACTS = 18 // green bracts behind the head

// ray petal outline: narrow at the base, widest about a third of the way out, pointed tip
const petalShape = (u) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.62))), 0.9)

export function buildRoses(density = 1) {
  const per = Math.round(PER_ROSE * density)
  const n = Math.ceil(ROSES.length * per * 1.06) // headroom for per-petal rounding
  const A = (k) => new Float32Array(n * k)
  const at = { position: A(3), aRoseA: A(4), aRoseB: A(4), aRoseT: A(4), aPetal: A(4), aPetal2: A(4), aUV: A(4) }
  let o = 0
  const counts = []
  ROSES.forEach((r) => {
    const R = rng(1000 + r.id)
    const start = o
    // ray petals: two interleaved rings (back ring longer, front ring in the gaps)
    const petals = Array.from({ length: PETALS }, (_, i) => {
      const layer = i % 2, ring = (i - layer) / 2
      return {
        k: (layer === 0 ? 0.92 : 0.5) + (R() - 0.5) * 0.12,
        theta: ((ring + layer * 0.5) / (PETALS / 2)) * Math.PI * 2 + r.spin + (R() - 0.5) * 0.14,
        L: (layer === 0 ? 0.98 : 0.86) * (0.9 + R() * 0.2),
        W: 0.195 * (0.9 + R() * 0.2),
        r0: layer === 0 ? 0.33 : 0.35, jit: (R() - 0.5) * 9,
      }
    })
    const area = petals.map((p) => p.L * p.W)
    const total = area.reduce((a, b) => a + b, 0)
    const nSepal = Math.round(per * 0.05), nHip = Math.round(per * 0.13) // bracts, seed disc
    const nPetal = per - nSepal - nHip
    const put = (pt, u, v, type) => {
      at.aRoseA.set([r.head.x, r.head.y, r.head.z, r.size], o * 4)
      at.aRoseB.set([r.axis.x, r.axis.y, r.axis.z, r.spin], o * 4)
      at.aRoseT.set([r.appear, r.bloom, r.dur, r.final], o * 4)
      at.aPetal.set([pt.theta, pt.k, pt.L, pt.W], o * 4)
      at.aPetal2.set([pt.r0, pt.jit, type, r.id], o * 4)
      at.aUV.set([u, v, R(), R()], o * 4)
      o++
    }
    petals.forEach((p, i) => {
      const cnt = Math.round((nPetal * area[i]) / total)
      for (let c = 0; c < cnt; c++) {
        let u, v
        if (c % 16 === 0) {
          // a share of particles traces the petal rim so every petal reads clearly
          u = 0.08 + R() * 0.92
          v = (R() < 0.5 ? -1 : 1) * (0.95 + R() * 0.05)
          if (R() < 0.12) { u = 0.94 + R() * 0.06; v = R() * 2 - 1 }
        } else {
          do { u = R() } while (R() > petalShape(u) + 0.05)
          v = R() * 2 - 1
        }
        put(p, u, v, 0)
      }
    })
    for (let s = 0; s < BRACTS; s++) {
      const sp = { theta: (s / BRACTS) * Math.PI * 2 + r.spin + (R() - 0.5) * 0.1, k: 0.5, L: 0.82 * (0.9 + R() * 0.2), W: 0.13, r0: 0.42, jit: 0 }
      // pointed bract: width ~ (1-u)^0.8, so sample u with density following it
      for (let c = 0; c < nSepal / BRACTS; c++) put(sp, 1 - Math.pow(R(), 1 / 1.8), R() * 2 - 1, 1)
    }
    // seed disc: u = radius fraction, v = angle fraction
    const hip = { theta: 0, k: 0, L: 0, W: 0, r0: 0, jit: 0 }
    for (let c = 0; c < nHip; c++) put(hip, Math.sqrt(R()), R(), 2)
    counts.push(o - start)
  })
  for (const k in at) at[k] = at[k].slice(0, o * (at[k].length / n))
  return { attributes: at, count: o, perRose: counts }
}

/* ---------------------------------------------------------------- foliage: leaves, stems, thorns */
export function buildFoliage(density = 1) {
  const recs = []
  const R = rng(4242)
  const roseInfo = (id) => (id < 0 ? [0, 0, 0, -1] : [ROSES[id].head.x, ROSES[id].head.y, ROSES[id].head.z, ROSES[id].appear])

  // leaves
  LEAVES.forEach((lf) => {
    const N = lf.normal.clone().normalize()
    const Dv = lf.dirv.clone().addScaledVector(N, -lf.dirv.dot(N)).normalize()
    const S = N.clone().cross(Dv).normalize()
    const Ll = 1.2 * lf.size, Wl = 0.55 * lf.size
    const lw = (u) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.55))), 0.85) // broad near the base, pointed tip
    const fold = 0.35 + R() * 0.2, curl = 0.2 + R() * 0.25
    const cnt = Math.round(2600 * lf.size * lf.size * density)
    for (let c = 0; c < cnt; c++) {
      let u, v
      if (c % 10 === 0) { u = R(); v = (R() - 0.5) * 0.06 } // midrib
      else {
        do { u = R() } while (R() > lw(u) + 0.03)
        v = R() * 2 - 1
      }
      const w = Wl * lw(u) * (1 + 0.05 * Math.sin(u * 40))
      const p = lf.base.clone().addScaledVector(Dv, u * Ll).addScaledVector(S, v * w)
        .addScaledVector(N, fold * Math.abs(v) * w * 0.4 - curl * u * u * Ll * 0.25)
      recs.push({ p, base: lf.base, rose: roseInfo(lf.rose), info: [0, lf.rose, lf.appear, lf.seed], param: [u, v, lf.rose < 0 ? 1 : 0.12, R()], n: N })
    }
  })

  // stems + thorns
  ROSES.forEach((r) => {
    const path = stemCurve(r)
    const cnt = Math.round(800 * density)
    const rad = 0.06
    const up = new THREE.Vector3(0, 0, 1)
    for (let c = 0; c < cnt; c++) {
      const s = R()
      const P = path.getPointAt(s), T = path.getTangentAt(s)
      const A = T.clone().cross(up).normalize(), B = T.clone().cross(A).normalize()
      const ang = R() * Math.PI * 2
      const nrm = A.clone().multiplyScalar(Math.cos(ang)).addScaledVector(B, Math.sin(ang))
      recs.push({ p: P.clone().addScaledVector(nrm, rad), base: P, rose: roseInfo(r.id), info: [1, r.id, r.appear, R()], param: [s, Math.cos(ang), s, R()], n: nrm })
    }
    // a few small thorns along the visible lower stems
    for (let k = 0; k < 4; k++) {
      const s = 0.5 + k * 0.1 + R() * 0.05
      const P = path.getPointAt(s), T = path.getTangentAt(s)
      const side = T.clone().cross(up).normalize().multiplyScalar(k % 2 ? 1 : -1)
      for (let c = 0; c < 70 * density; c++) {
        const h = R()
        const q = P.clone().addScaledVector(side, rad + h * 0.09).addScaledVector(T, h * 0.04).addScaledVector(new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5), (1 - h) * 0.025)
        recs.push({ p: q, base: P, rose: roseInfo(r.id), info: [2, r.id, r.appear, R()], param: [s, h, s, R()], n: side })
      }
    }
  })

  /* ---- gift wrap (kind 3) and satin bow (kind 4) ---- */
  const TAU = Math.PI * 2, HP = Math.PI / 2, FRONT = 2.2 // paper sheet covers ~125° either side of the front
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z)
  const sTopC = (th) => 0.12 + 0.2 * (0.5 - 0.5 * Math.cos(th - HP)) + 0.03 * Math.sin(12 * th) // cream sheet's top edge
  const conePt = (s, th, k = 1, add = 0) => { const r = coneR(s, th) * k + add; return V3(BUNDLE.x + r * Math.cos(th), coneY(s, th), BUNDLE.z + r * Math.sin(th)) }
  const coneN = (s, th) => {
    const e = 0.004, r = coneR(s, th)
    const drdy = -((coneR(s + e, th) - coneR(s - e, th)) / (2 * e)) / WRAP_H
    const drdt = (coneR(s, th + e) - coneR(s, th - e)) / (2 * e)
    return V3(Math.cos(th), -drdy, Math.sin(th)).addScaledVector(V3(-Math.sin(th), 0, Math.cos(th)), -drdt / r).normalize()
  }
  const axisAt = (y) => V3(BUNDLE.x, y, BUNDLE.z)
  const none = [0, 0, 0, -1]
  const paper = (kind, p, base, flutter, appear, shade, cid, nrm) =>
    recs.push({ p, base, rose: none, info: [kind, flutter, appear, R()], param: [R(), shade, cid, R()], n: nrm })
  const D = density

  // blush-pink outer paper: flared top rim, and the whole inside you can see through the opening
  for (let made = 0; made < 46000 * D; ) {
    const th = R() * TAU, s = R() * 0.42
    if (s > sTopC(th) + 0.03 || R() > coneR(s, th) / 2.1) continue
    const pleat = 0.5 + 0.5 * Math.sin(9 * th + 1)
    const p = conePt(s, th)
    paper(3, p, axisAt(p.y), Math.max(0, 1 - s / 0.3), 7.0 + 3.2 * (1 - s), 0.25 + 0.55 * pleat + 0.2 * R(), 0, coneN(s, th))
    made++
  }
  // cream sheet wrapped over the front, with a scalloped diagonal top edge; it ends at CREAM_END
  // (0 = top rim, 1 = bottom of the cone) so the green stems show below it
  const CREAM_END = 0.6
  for (let made = 0; made < 46000 * D; ) {
    const th = HP + (R() * 2 - 1) * FRONT, st = sTopC(th)
    const sb = CREAM_END - 0.04 * (0.5 + 0.5 * Math.sin(6 * th + 1)) // gently wavy bottom edge
    const s = st + R() * (sb - st)
    if (R() > coneR(s, th) / 1.7) continue
    const lip = Math.exp(-(s - st) / 0.04)
    const p = conePt(s, th, 1.045, 0.06 * lip)
    const pleat = 0.5 + 0.5 * Math.sin(9 * th + 1)
    paper(3, p, axisAt(p.y), Math.exp(-(s - st) / 0.1), 7.0 + 3.2 * (1 - s), 0.3 + 0.5 * pleat + 0.3 * Math.exp(-(s - st) / 0.015) + 0.2 * R(), 1, coneN(s, th))
    made++
  }

  const K = conePt(BOW_S, HP, 1.045, 0.05); K.z += 0.07 // the knot sits on the front of the neck
  const T0 = 13.5, BS = 1.3 // bow scale
  // ribbon band tied around the neck
  for (let c = 0; c < 6500 * D; c++) {
    const th = HP + (R() * 2 - 1) * FRONT, v = R() * 2 - 1
    const p = conePt(BOW_S + v * 0.03 * BS, th, 1.045, 0.045 + 0.02 * (1 - v * v))
    paper(4, p, axisAt(p.y), 0, T0 + (0.9 * Math.abs(th - HP)) / FRONT, 0.45 + 0.4 * (1 - v * v) + 0.15 * R(), 2, coneN(BOW_S, th))
  }
  // knot
  for (let c = 0; c < 2200 * D; c++) {
    const d = V3(R() - 0.5, R() - 0.5, R() - 0.5).addScaledVector(V3(1, 1, 1), 0).normalize()
    const rad = V3(0.17 * BS, 0.15 * BS, 0.12 * BS)
    const p = K.clone().add(d.clone().multiply(rad))
    paper(4, p, K, 0, T0 + 0.9 + R() * 0.2, 0.35 + 0.4 * (0.5 + 0.5 * d.y) + 0.15 * R(), 3, d.clone().divide(rad).normalize())
  }
  // loops: a big upper pair and a smaller lower pair, each a flat ribbon ring shaped like a teardrop
  ;[[0.78 * BS, 0.64 * BS, 26, 4600, 14.7], [0.64 * BS, 0.46 * BS, -30, 3200, 14.95]].forEach(([Lx, Hy, tilt, N, appear]) => {
    const phi = (tilt * Math.PI) / 180
    for (const sg of [-1, 1]) {
      for (let c = 0; c < N * D; c++) {
        const al = R() * TAU, ka = R()
        const a0 = 0.5 * Lx * (1 - Math.cos(al)), b0 = 0.5 * Hy * Math.sin(al) * (0.55 + 0.45 * (a0 / Lx))
        const cx = 0.5 * Lx, a = cx + (a0 - cx) * (1 - 0.4 * ka), b = b0 * (1 - 0.4 * ka)
        const A = a * Math.cos(phi) - b * Math.sin(phi), B = a * Math.sin(phi) + b * Math.cos(phi)
        const t = Math.min(1, Math.max(0, a0 / Lx))
        const p = V3(K.x + sg * A, K.y + 0.02 + B, K.z + 0.03 + 0.12 * Math.sin(Math.PI * t) - 0.2 * t * t)
        paper(4, p, K, 0.5 + 0.5 * t, appear + R() * 0.15, 0.4 + 0.5 * Math.sin(Math.PI * ka) + 0.12 * R(), 2, V3(sg * 0.5 * t, (0.5 * b) / Hy, 1).normalize())
      }
    }
  })
  // two tails hugging the paper, with swallow-tail ends
  for (const sg of [-1, 1]) {
    for (let c = 0; c < 3400 * D; c++) {
      const v = R() * 2 - 1, t = R() * (1 - 0.16 * (1 - Math.abs(v)))
      const dx = sg * (0.06 + 0.55 * Math.pow(t, 1.3) + 0.05 * Math.sin(t * 5))
      const dxdt = sg * (0.55 * 1.3 * Math.pow(t, 0.3) + 0.25 * Math.cos(t * 5)), dydt = -1.7
      const tl = Math.hypot(dxdt, dydt), w = 0.15 * v
      const x = K.x + dx + (-dydt / tl) * w, y = K.y - 0.12 - 1.7 * t + (dxdt / tl) * w
      const sy = Math.min(0.98, Math.max(0.01, (WRAP_TOP - y) / WRAP_H)) // stay on the cone
      const r = coneR(sy, HP) * 1.045
      const z = BUNDLE.z + Math.sqrt(Math.max(r * r - (x - BUNDLE.x) ** 2, 0.02)) + 0.06 + 0.015 * Math.sin(t * 9)
      paper(4, V3(x, y, z), K, 0.2 + 0.8 * t, 15.5 + t * 0.4, 0.45 + 0.4 * Math.cos(v * 1.3) + 0.12 * R(), 2, V3(x - BUNDLE.x, -0.2, z - BUNDLE.z).normalize())
    }
  }

  const n = recs.length
  const at = { position: new Float32Array(n * 3), aBase: new Float32Array(n * 3), aRose: new Float32Array(n * 4), aInfo: new Float32Array(n * 4), aParam: new Float32Array(n * 4), aNormal: new Float32Array(n * 3) }
  recs.forEach((q, i) => {
    q.p.toArray(at.position, i * 3)
    q.base.toArray(at.aBase, i * 3)
    at.aRose.set(q.rose, i * 4)
    at.aInfo.set(q.info, i * 4)
    at.aParam.set(q.param, i * 4)
    q.n.toArray(at.aNormal, i * 3)
  })
  return { attributes: at, count: n }
}

export function buildDust(count = 1800) {
  const R = rng(99)
  const pos = new Float32Array(count * 3), seed = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    pos.set([(R() - 0.5) * 16, -8 + R() * 18, -9 + R() * 12], i * 3)
    seed[i] = R()
  }
  return { position: pos, seed }
}
