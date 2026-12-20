/**
 * Mathematically exact pronounced 2-cubic G2 curvature-continuous corner engine.
 *
 * For each corner radius r:
 *   shoulder p = min(r * 1.66, w / 2, h / 2)
 *   apex m = 0.185 * p, control points c1 = 0.68 * p, c2 = 0.37 * p (= 2 * m)
 * Guarantees curvature k = 0 identically at straight-edge joins AND exact
 * symmetric G2 continuity at the 45-degree corner apex.
 *
 * Immune to CSS transform: scale(...) entrance animations by falling back to
 * unscaled offsetWidth/offsetHeight whenever a scale transform is active, and
 * enforces preserveAspectRatio="none" on SVG strokes for exact 1:1 alignment.
 * Strictly skips Windows 11 native toggle switches (.f-toggle).
 */

function parseRadii(spec: string | null): [number, number, number, number] {
  const nums = String(spec || '14')
    .split(',')
    .map((n) => parseFloat(n.trim()) || 0);
  if (nums.length === 1) return [nums[0], nums[0], nums[0], nums[0]];
  if (nums.length === 2) return [nums[0], nums[1], nums[0], nums[1]];
  return [nums[0] || 0, nums[1] || 0, nums[2] || 0, nums[3] || 0];
}

export function buildG2Path(
  w: number,
  h: number,
  radii: [number, number, number, number],
  inset = 0
): string {
  const x0 = inset;
  const y0 = inset;
  const x1 = w - inset;
  const y1 = h - inset;
  const bw = Math.max(1, x1 - x0);
  const bh = Math.max(1, y1 - y0);
  const maxP = Math.min(bw / 2, bh / 2);
  const p = radii.map((r) => Math.max(0, Math.min(Math.max(0, r - inset * 0.5) * 1.66, maxP)));
  const [pTL, pTR, pBR, pBL] = p;
  const f = (n: number) => n.toFixed(2);
  const c1 = 0.68;
  const c2 = 0.37;
  const m = 0.185;

  let d = `M ${f(x0 + pTL)} ${f(y0)} `;
  // Top edge -> Top-Right corner
  d += `L ${f(x1 - pTR)} ${f(y0)} `;
  if (pTR > 0.2) {
    d += `C ${f(x1 - pTR * c1)} ${f(y0)}, ${f(x1 - pTR * c2)} ${f(y0)}, ${f(x1 - pTR * m)} ${f(y0 + pTR * m)} `;
    d += `C ${f(x1)} ${f(y0 + pTR * c2)}, ${f(x1)} ${f(y0 + pTR * c1)}, ${f(x1)} ${f(y0 + pTR)} `;
  }
  // Right edge -> Bottom-Right corner
  d += `L ${f(x1)} ${f(y1 - pBR)} `;
  if (pBR > 0.2) {
    d += `C ${f(x1)} ${f(y1 - pBR * c1)}, ${f(x1)} ${f(y1 - pBR * c2)}, ${f(x1 - pBR * m)} ${f(y1 - pBR * m)} `;
    d += `C ${f(x1 - pBR * c2)} ${f(y1)}, ${f(x1 - pBR * c1)} ${f(y1)}, ${f(x1 - pBR)} ${f(y1)} `;
  }
  // Bottom edge -> Bottom-Left corner
  d += `L ${f(x0 + pBL)} ${f(y1)} `;
  if (pBL > 0.2) {
    d += `C ${f(x0 + pBL * c1)} ${f(y1)}, ${f(x0 + pBL * c2)} ${f(y1)}, ${f(x0 + pBL * m)} ${f(y1 - pBL * m)} `;
    d += `C ${f(x0)} ${f(y1 - pBL * c2)}, ${f(x0)} ${f(y1 - pBL * c1)}, ${f(x0)} ${f(y1 - pBL)} `;
  }
  // Left edge -> Top-Left corner
  d += `L ${f(x0)} ${f(y0 + pTL)} `;
  if (pTL > 0.2) {
    d += `C ${f(x0)} ${f(y0 + pTL * c1)}, ${f(x0)} ${f(y0 + pTL * c2)}, ${f(x0 + pTL * m)} ${f(y0 + pTL * m)} `;
    d += `C ${f(x0 + pTL * c2)} ${f(y0)}, ${f(x0 + pTL * c1)} ${f(y0)}, ${f(x0 + pTL)} ${f(y0)} `;
  }
  return `${d}Z`;
}

export function buildG2TopEdgePath(
  w: number,
  h: number,
  radii: [number, number, number, number],
  inset = 0.75
): string {
  const x0 = inset;
  const y0 = inset;
  const x1 = w - inset;
  const bw = Math.max(1, x1 - x0);
  const bh = Math.max(1, h - inset * 2);
  const maxP = Math.min(bw / 2, bh / 2);
  const pTL = Math.min(radii[0] * 1.66, maxP);
  const pTR = Math.min(radii[1] * 1.66, maxP);
  const f = (n: number) => n.toFixed(2);
  const c1 = 0.68;
  const c2 = 0.37;
  const m = 0.185;
  return (
    `M ${f(x0)} ${f(y0 + pTL)} ` +
    `C ${f(x0)} ${f(y0 + pTL * c1)}, ${f(x0)} ${f(y0 + pTL * c2)}, ${f(x0 + pTL * m)} ${f(y0 + pTL * m)} ` +
    `C ${f(x0 + pTL * c2)} ${f(y0)}, ${f(x0 + pTL * c1)} ${f(y0)}, ${f(x0 + pTL)} ${f(y0)} ` +
    `L ${f(x1 - pTR)} ${f(y0)} ` +
    `C ${f(x1 - pTR * c1)} ${f(y0)}, ${f(x1 - pTR * c2)} ${f(y0)}, ${f(x1 - pTR * m)} ${f(y0 + pTR * m)} ` +
    `C ${f(x1)} ${f(y0 + pTR * c2)}, ${f(x1)} ${f(y0 + pTR * c1)}, ${f(x1)} ${f(y0 + pTR)}`
  );
}

const appliedKeys = new WeakMap<HTMLElement, string>();

function measureUnscaledBox(el: HTMLElement): { w: number; h: number } {
  const rect = el.getBoundingClientRect();
  const ow = el.offsetWidth;
  const oh = el.offsetHeight;
  // If a CSS transform scale animation is active, offsetWidth/offsetHeight stay true to layout size
  const w = ow > 0 && Math.abs(rect.width - ow) > 1.5 ? ow : rect.width || ow;
  const h = oh > 0 && Math.abs(rect.height - oh) > 1.5 ? oh : rect.height || oh;
  return { w, h };
}

export function applyG2Element(el: HTMLElement | null): void {
  if (!el) return;
  if (el.classList.contains('f-toggle')) return;

  const { w, h } = measureUnscaledBox(el);
  if (w < 2 || h < 2) return;

  const spec = el.getAttribute('data-g2') || '14';
  const strokeColor = el.getAttribute('data-g2-stroke') || '';
  const topEdgeColor = el.getAttribute('data-g2-top-edge') || '';
  const dash = el.getAttribute('data-g2-dash') || '';
  const sw = el.getAttribute('data-g2-sw') || (dash ? '1.5' : '1.15');

  const key = `${w.toFixed(1)}|${h.toFixed(1)}|${spec}|${strokeColor}|${topEdgeColor}|${dash}|${sw}`;
  if (appliedKeys.get(el) === key && el.style.clipPath) return;
  appliedKeys.set(el, key);

  const radii = parseRadii(spec);
  const clipPath = buildG2Path(w, h, radii, 0);
  el.style.clipPath = `path("${clipPath}")`;

  let svg = el.querySelector<SVGSVGElement>(':scope > .g2-stroke-svg');
  if (!strokeColor && !topEdgeColor) {
    if (svg) svg.remove();
    return;
  }

  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'g2-stroke-svg');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    el.appendChild(svg);
  }
  svg.setAttribute('viewBox', `0 0 ${w.toFixed(2)} ${h.toFixed(2)}`);

  if (strokeColor) {
    const swNum = parseFloat(sw) || 1.15;
    const sd = buildG2Path(w, h, radii, swNum * 0.65);
    svg.innerHTML = `<path d="${sd}" fill="none" stroke="${strokeColor}" stroke-width="${sw}" ${
      dash ? `stroke-dasharray="${dash}"` : ''
    } vector-effect="non-scaling-stroke"/>`;
  } else if (topEdgeColor) {
    const td = buildG2TopEdgePath(w, h, radii, 0.75);
    svg.innerHTML = `<path d="${td}" fill="none" stroke="${topEdgeColor}" stroke-width="1.2"/>`;
  }
}

export function refreshAllG2(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-g2]').forEach(applyG2Element);
}

let initialized = false;

export function initGlobalG2Observer(): void {
  if (initialized || typeof window === 'undefined' || typeof document === 'undefined') return;
  initialized = true;

  const observed = new WeakSet<Element>();
  let pendingRaf = 0;
  let pendingTimer = 0;
  let dirtyAll = false;
  const dirtySet = new Set<HTMLElement>();

  const flush = () => {
    if (pendingRaf) {
      window.cancelAnimationFrame(pendingRaf);
      pendingRaf = 0;
    }
    if (pendingTimer) {
      window.clearTimeout(pendingTimer);
      pendingTimer = 0;
    }
    if (dirtyAll) {
      dirtyAll = false;
      dirtySet.clear();
      refreshAllG2(document);
      return;
    }
    dirtySet.forEach((el) => {
      if (el.isConnected) applyG2Element(el);
    });
    dirtySet.clear();
  };

  const armFlush = () => {
    if (!pendingRaf) pendingRaf = window.requestAnimationFrame(flush);
    // Fallback timer guarantees G2 curves apply immediately on showInactive() / transparent HUD windows
    if (!pendingTimer) pendingTimer = window.setTimeout(flush, 32);
  };

  const scheduleElement = (el: HTMLElement) => {
    dirtySet.add(el);
    armFlush();
  };

  const scheduleAll = () => {
    dirtyAll = true;
    armFlush();
  };

  const ro = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const target = entry.target as HTMLElement;
      if (target === document.documentElement || target === document.body) {
        scheduleAll();
      } else if (target.hasAttribute('data-g2')) {
        scheduleElement(target);
      }
    }
  });

  const attachTree = (node: Node) => {
    if (!(node instanceof HTMLElement)) return;
    if (node.hasAttribute('data-g2') && !observed.has(node)) {
      observed.add(node);
      ro.observe(node);
      scheduleElement(node);
    }
    node.querySelectorAll<HTMLElement>('[data-g2]').forEach((el) => {
      if (!observed.has(el)) {
        observed.add(el);
        ro.observe(el);
        scheduleElement(el);
      }
    });
  };

  const mo = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'childList') {
        m.addedNodes.forEach((n) => {
          if (n instanceof SVGElement && n.classList.contains('g2-stroke-svg')) return;
          attachTree(n);
        });
      } else if (m.type === 'attributes' && m.target instanceof HTMLElement) {
        if (m.target.hasAttribute('data-g2')) {
          if (!observed.has(m.target)) {
            observed.add(m.target);
            ro.observe(m.target);
          }
          scheduleElement(m.target);
        }
      }
    }
  });

  const start = () => {
    ro.observe(document.documentElement);
    attachTree(document.documentElement);
    mo.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-g2', 'data-g2-stroke', 'data-g2-top-edge', 'data-g2-dash', 'data-g2-sw']
    });
    window.addEventListener('resize', scheduleAll);
    scheduleAll();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}
