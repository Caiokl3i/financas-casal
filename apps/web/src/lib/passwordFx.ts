/**
 * Animação do campo de senha (inspirada no "campo que joga fora senhas fracas").
 *
 * - reject: a linha de baixo do campo afunda como um estilingue, as bolinhas
 *   escorregam para o meio, a linha volta e arremessa as bolinhas para cima;
 *   elas caem para fora da tela.
 * - accept: o resto da tela some, a linha com as bolinhas se curva até virar
 *   um círculo, as bolinhas viram um ✓ e o círculo cresce revelando o app.
 *
 * Tudo é desenhado num <canvas> fixo por cima da página, para as bolinhas
 * poderem sair do cartão. As posições saem do próprio <input>.
 */

type Pt = { x: number; y: number };

type Geo = {
  x0: number; x1: number; // pontas da linha
  base: number; // y da linha de baixo
  textY: number; // y do centro do texto
  r: number; // raio de cada bolinha
  step: number; // distância entre bolinhas
  dots: number[]; // x de cada bolinha visível
};

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeIn = (t: number) => t * t * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function cssVar(name: string, fallback: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

function colors() {
  return {
    ink: cssVar('--ink', '#0A0A0A'),
    line: cssVar('--line', '#0A0A0A'),
    paper: cssVar('--paper', '#F4F3EE'),
    blue: cssVar('--blue', '#2B50FF'),
    pink: cssVar('--pink', '#FF5CA3'),
  };
}

/** Onde estão as bolinhas que o navegador desenha no campo. */
function measure(input: HTMLInputElement, n: number): Geo {
  const rect = input.getBoundingClientRect();
  const cs = getComputedStyle(input);
  const fontSize = parseFloat(cs.fontSize) || 16;
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.font = cs.font || `${fontSize}px sans-serif`;
  const ls = parseFloat(cs.letterSpacing) || 0;
  const step = (ctx.measureText('•').width || fontSize * 0.45) + ls;
  const padL = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
  const padR = parseFloat(cs.paddingRight) + parseFloat(cs.borderRightWidth);
  const start = rect.left + padL - input.scrollLeft + step / 2;
  const dots: number[] = [];
  for (let i = 0; i < Math.min(n, 64); i++) {
    const x = start + i * step;
    if (x > rect.left + padL - 1 && x < rect.right - padR) dots.push(x);
  }
  const radius = parseFloat(cs.borderBottomLeftRadius) || 0;
  const bw = parseFloat(cs.borderBottomWidth) || 2;
  return {
    x0: rect.left + radius * 0.7,
    x1: rect.right - radius * 0.7,
    base: rect.bottom - bw / 2,
    textY: rect.top + rect.height / 2,
    r: Math.max(1.8, Math.min(3.2, step * 0.3)),
    step,
    dots,
  };
}

function makeCanvas() {
  const c = document.createElement('canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = Math.round(window.innerWidth * dpr);
  c.height = Math.round(window.innerHeight * dpr);
  Object.assign(c.style, {
    position: 'fixed', inset: '0', width: '100vw', height: '100vh',
    zIndex: '9999', pointerEvents: 'none',
  } as CSSStyleDeclaration);
  c.setAttribute('aria-hidden', 'true');
  document.body.appendChild(c);
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { c, ctx };
}

function loop(step: (t: number) => boolean) {
  return new Promise<void>((resolve) => {
    const t0 = performance.now();
    const frame = (now: number) => {
      if (step(now - t0)) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/* ------------------------------------------------------------------ */

/** Senha recusada: estilingue que joga as bolinhas fora da tela. */
export async function rejectPassword(input: HTMLInputElement, n: number, onRelease: () => void) {
  const g = measure(input, n);
  const col = colors();
  const { c, ctx } = makeCanvas();
  input.classList.add('pw-fx');
  input.blur();

  const W = g.x1 - g.x0;
  const D = Math.min(48, 10 + W * 0.11); // quanto a linha afunda
  const centroid = g.dots.length ? g.dots.reduce((a, b) => a + b, 0) / g.dots.length : (g.x0 + g.x1) / 2;
  const xv = Math.min(g.x1 - W * 0.35, Math.max(g.x0 + W * 0.35, centroid)); // vértice do "V"
  const PULL = 560; // puxando o estilingue
  const shape = (x: number) => {
    const u = x <= xv ? (x - g.x0) / (xv - g.x0) : (g.x1 - x) / (g.x1 - xv);
    const v = clamp01(u);
    return v * (1.3 - 0.3 * v);
  };
  // Afundamento no tempo: puxa, solta e balança até parar.
  const sag = (t: number) => {
    if (t < PULL) return D * ease(t / PULL);
    const s = t - PULL;
    return D * Math.exp(-s / 140) * Math.cos((2 * Math.PI * s) / 300);
  };
  const ropeY = (x: number, t: number) => g.base + sag(t) * shape(x);

  type P = { x: number; y: number; vx: number; vy: number; free: boolean; k: number; py: number; born: number };
  const ps: P[] = g.dots.map((x) => ({
    x, y: g.textY, vx: 0, vy: 0, free: false, k: 0.85 + Math.random() * 0.35, py: g.textY, born: 0,
  }));
  let released = false;
  let last = 0;
  const G = 0.0024; // gravidade (px/ms²)

  const drawRope = (t: number) => {
    const fade = clamp01((t - 1250) / 350); // depois de balançar, volta à cor normal
    ctx.strokeStyle = fade > 0 ? col.line : col.pink;
    ctx.globalAlpha = 1;
    ctx.lineWidth = lerp(3, 2, fade);
    ctx.lineCap = 'round';
    ctx.beginPath();
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const x = g.x0 + (W * i) / steps;
      const y = ropeY(x, t);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    if (fade > 0 && fade < 1) { // passa de rosa para a cor normal
      ctx.globalAlpha = 1 - fade;
      ctx.strokeStyle = col.pink;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  };

  await loop((t) => {
    const dt = Math.min(32, t - last || 16);
    last = t;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    drawRope(t);

    const s = sag(t);
    const goingUp = t > PULL && s < D * 0.15;
    ctx.fillStyle = col.ink;
    let alive = false;
    for (const p of ps) {
      if (!p.free) {
        const e = ease(clamp01(t / PULL));
        const targetX = xv + (p.x - centroid) * 0.8;
        const x = lerp(p.x, targetX, e * 0.9);
        const onRope = ropeY(x, t) - g.r - 1;
        const y = lerp(g.textY, onRope, ease(clamp01(t / 200)));
        p.py = p.y;
        p.y = y;
        if (goingUp) {
          // Solta: a velocidade é a da própria linha voltando, com um empurrão.
          p.free = true;
          p.born = t;
          p.x = x; // daqui em diante p.x é a posição livre
          p.vy = Math.min(-0.95, ((p.y - p.py) / dt) * 1.6 - 0.6) * p.k;
          p.vx = (x - xv) * 0.006 + (Math.random() - 0.5) * 0.4;
          if (!released) { released = true; onRelease(); }
        } else {
          dot(ctx, x, y, g.r * lerp(1, 1.3, e));
          alive = true;
          continue;
        }
      }
      p.vy += G * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const grow = 1.3 + 0.9 * ease(clamp01((t - p.born) / 320));
      if (p.y < window.innerHeight + 30) {
        alive = true;
        dot(ctx, p.x, p.y, g.r * grow);
      }
    }
    if (!released && ps.length === 0 && t > PULL) { released = true; onRelease(); }
    return alive || t < 1650;
  });

  if (!released) onRelease();
  c.remove();
  input.classList.remove('pw-fx');
}

/* ------------------------------------------------------------------ */

/**
 * Senha aceita: a linha vira um círculo, as bolinhas viram um ✓ e o círculo
 * cresce revelando o app. `release` é chamado com a tela já coberta, para o
 * app aparecer por baixo; `ready` diz quando ele terminou de carregar.
 */
export async function acceptPassword(
  input: HTMLInputElement,
  n: number,
  opts: { release: () => void; ready: () => boolean },
) {
  const g = measure(input, n);
  const col = colors();
  const { c, ctx } = makeCanvas();
  input.classList.add('pw-fx');
  input.blur();

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const W = g.x1 - g.x0;
  const L = Math.min(W, 330); // comprimento final da linha
  const R = L / (2 * Math.PI);
  const cxF = vw / 2;
  const cyF = vh * 0.46;
  const cx0 = (g.x0 + g.x1) / 2;
  const off0 = g.base - g.textY; // distância das bolinhas até a linha
  const dots = g.dots.map((x) => x - cx0);

  // ✓ dentro do círculo
  const A: Pt = { x: -0.44 * R, y: 0.02 * R };
  const B: Pt = { x: -0.12 * R, y: 0.34 * R };
  const C: Pt = { x: 0.47 * R, y: -0.31 * R };
  const lAB = Math.hypot(B.x - A.x, B.y - A.y);
  const lBC = Math.hypot(C.x - B.x, C.y - B.y);
  const onCheck = (f: number): Pt => {
    const d = f * (lAB + lBC);
    if (d <= lAB) return { x: lerp(A.x, B.x, d / lAB), y: lerp(A.y, B.y, d / lAB) };
    const u = (d - lAB) / lBC;
    return { x: lerp(B.x, C.x, u), y: lerp(B.y, C.y, u) };
  };

  const FADE = 300, CURL0 = 260, CURL1 = 860, CHK0 = 860, CHK1 = 1320, DRAW0 = 1180, DRAW1 = 1420, HOLD = 1750;

  /** Ponto no arco de curvatura k, com o meio em (cx, y0) e tangente horizontal. */
  const arc = (s: number, k: number, cx: number, y0: number, inward: number): Pt => {
    if (k < 1e-5) return { x: cx + s, y: y0 - inward };
    const a = k * s;
    const p = { x: cx + Math.sin(a) / k, y: y0 - (1 - Math.cos(a)) / k };
    return { x: p.x - Math.sin(a) * inward, y: p.y - Math.cos(a) * inward };
  };

  let released = false;
  let revealAt = 0;

  // Frame 0 síncrono: o canvas já cobre as bolinhas reais antes de esconder o texto.
  const frame = (t: number): boolean => {
    ctx.clearRect(0, 0, vw, vh);
    // fundo cobrindo a página
    ctx.globalAlpha = ease(clamp01(t / FADE));
    ctx.fillStyle = col.paper;
    ctx.fillRect(0, 0, vw, vh);
    ctx.globalAlpha = 1;

    const cu = ease(clamp01((t - CURL0) / (CURL1 - CURL0)));
    const len = lerp(W, L, cu);
    const k = (2 * Math.PI * cu) / len;
    const cx = lerp(cx0, cxF, cu);
    const y0 = lerp(g.base, cyF + R, cu);
    const center: Pt = { x: cxF, y: cyF };

    // Revelação: o círculo cresce e mostra o app por baixo.
    if (revealAt) {
      const rt = t - revealAt;
      const maxR = Math.hypot(Math.max(cxF, vw - cxF), Math.max(cyF, vh - cyF)) + 40;
      const rr = lerp(R, maxR, easeIn(clamp01(rt / 560)));
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(center.x, center.y, Math.max(0, rr - 4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ring(center, rr, 1);
      const ca = 1 - clamp01(rt / 160);
      if (ca > 0) check(center, 1, ca);
      return rt < 600;
    }

    // linha / círculo: contorno grosso no estilo do app (tinta + azul)
    const w = cu;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const path = () => {
      ctx.beginPath();
      const steps = 72;
      for (let i = 0; i <= steps; i++) {
        const s = -len / 2 + (len * i) / steps;
        const p = arc(s, k, cx, y0, 0);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      if (cu > 0.999) ctx.closePath();
    };
    path();
    ctx.strokeStyle = col.line;
    ctx.lineWidth = lerp(2, 11, w);
    ctx.stroke();
    if (w > 0.02) {
      ctx.strokeStyle = col.blue;
      ctx.lineWidth = lerp(0, 5, w);
      ctx.stroke();
    }

    // bolinhas: no texto → presas por dentro da curva → viram o ✓
    const inward = lerp(off0, 13, cu);
    // No círculo, as bolinhas ficam centradas embaixo e ocupam até metade dele.
    const span = Math.max(1, (dots[dots.length - 1] ?? 0) - (dots[0] ?? 0));
    const dc = dots.length ? (dots[0] + dots[dots.length - 1]) / 2 : 0;
    const spreadF = Math.min(0.5 * L, Math.max(span * (L / W), dots.length * g.r * 3.4)) / span;
    const dotsAlpha = 1 - clamp01((t - DRAW0) / (DRAW1 - DRAW0));
    ctx.fillStyle = col.ink;
    const m = dots.length;
    dots.forEach((d, i) => {
      const p = arc(lerp(d, (d - dc) * spreadF, cu), k, cx, y0, inward);
      const f = m > 1 ? i / (m - 1) : 0.5;
      const stagger = (CHK1 - CHK0) * 0.35 * f;
      const ct = ease(clamp01((t - CHK0 - stagger) / ((CHK1 - CHK0) * 0.65)));
      const q = onCheck(f);
      const x = lerp(p.x, center.x + q.x, ct);
      const y = lerp(p.y, center.y + q.y, ct);
      ctx.globalAlpha = dotsAlpha;
      dot(ctx, x, y, g.r * lerp(1, 1.7, cu));
    });
    ctx.globalAlpha = 1;
    const drawn = ease(clamp01((t - DRAW0) / (DRAW1 - DRAW0)));
    if (drawn > 0) check(center, drawn, 1);

    if (!released && t > CHK0) { released = true; opts.release(); }
    if (t > HOLD && (opts.ready() || t > HOLD + 1200)) revealAt = t;
    return true;
  };

  function ring(cen: Pt, rr: number, a: number) {
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(cen.x, cen.y, rr, 0, Math.PI * 2);
    ctx.strokeStyle = col.line;
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.strokeStyle = col.blue;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function check(cen: Pt, amount: number, a: number) {
    const total = lAB + lBC;
    const d = amount * total;
    ctx.globalAlpha = a;
    ctx.strokeStyle = col.ink;
    ctx.lineWidth = Math.max(6, g.r * 2.3);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cen.x + A.x, cen.y + A.y);
    if (d <= lAB) {
      ctx.lineTo(cen.x + lerp(A.x, B.x, d / lAB), cen.y + lerp(A.y, B.y, d / lAB));
    } else {
      ctx.lineTo(cen.x + B.x, cen.y + B.y);
      const u = (d - lAB) / lBC;
      ctx.lineTo(cen.x + lerp(B.x, C.x, u), cen.y + lerp(B.y, C.y, u));
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  frame(0);
  try {
    await loop(frame);
  } finally {
    if (!released) opts.release();
    c.remove();
    input.classList.remove('pw-fx');
  }
}
