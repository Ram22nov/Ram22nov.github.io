// Small SVG charts. Each one is drawn at the real size of its box, so the text stays readable on a phone,
// and drawn again when the box changes width. The numbers are in data.js.

const el = (tag, attributes = {}, text) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const name in attributes) node.setAttribute(name, attributes[name]);
  if (text !== undefined) node.textContent = text;
  return node;
};
const scale = (from, to, a, b) => (v) => a + ((v - from) / (to - from)) * (b - a);
const signed = (v, digits) => `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(digits)}`;

// A smooth line through every point that never swings past them (monotone cubic interpolation).
function curve(points) {
  const n = points.length;
  const slope = points.slice(1).map((p, i) => (p[1] - points[i][1]) / (p[0] - points[i][0]));
  const tangent = points.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  let d = `M${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let i = 1; i < n; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i], third = (x1 - x0) / 3;
    d += `C${[x0 + third, y0 + tangent[i - 1] * third, x1 - third, y1 - tangent[i] * third, x1, y1].map((v) => v.toFixed(1)).join(" ")}`;
  }
  return d;
}

// A bar from the zero line with rounded corners at its far end.
function bar(x, zero, width, end, r = 4) {
  const s = Math.sign(end - zero) || 1;
  r = Math.min(r, Math.abs(end - zero), width / 2);
  return `M${x} ${zero}V${end - s * r}Q${x} ${end} ${x + r} ${end}H${x + width - r}Q${x + width} ${end} ${x + width} ${end - s * r}V${zero}Z`;
}

// Marks with clip-path="url(#id)" only show inside this rectangle.
function clip(svg, id, x, y, width, height) {
  const area = el("clipPath", { id });
  area.append(el("rect", { x, y, width, height }));
  svg.append(area);
}

// A fill that is strongest at `strong` and fades out towards `weak` (two heights in the chart).
function fade(svg, id, color, strong, weak) {
  const paint = el("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: 0, x2: 0, y1: strong, y2: weak });
  paint.append(el("stop", { offset: 0, class: `${color} stop` }), el("stop", { offset: 1, class: `${color} stop end` }));
  svg.append(paint);
  return `url(#${id})`;
}

// Each function draws into the <svg> and returns what the pointer can read:
// the x position of every step and the text for it.
const charts = {
  orderBook(svg, w, h) {
    const left = 44, bottom = h - 34, n = orderBook.length;
    const x = scale(0, 100, left, w), y = scale(-0.86, 0.86, bottom, 0), at = (i) => i * 10 + 5;
    for (const v of [0.5, 0, -0.5]) {
      svg.append(el("line", { class: v ? "grid" : "zero", x1: left, x2: w, y1: y(v), y2: y(v) }),
        el("text", { x: left - 10, y: y(v) + 4.5, "text-anchor": "end" }, v ? signed(v, 1) : "0"));
    }
    const points = orderBook.map((v, i) => [x(at(i)), y(v)]), d = curve(points);
    clip(svg, "rise", left, 0, w - left, y(0));
    clip(svg, "fall", left, y(0), w - left, bottom - y(0));
    for (const [style, part, far] of [["gold", "rise", 0], ["sky", "fall", bottom]]) {
      svg.append(el("path", { fill: fade(svg, `${part}-fill`, style, far, y(0)), d: `${d}V${y(0)}H${points[0][0]}Z`, "clip-path": `url(#${part})` }),
        el("path", { class: `${style} line`, d, "clip-path": `url(#${part})` }));
    }
    points.forEach(([px, py], i) => svg.append(el("circle", { class: `${orderBook[i] > 0 ? "gold" : "sky"} point`, cx: px, cy: py, r: 5.5 })));
    svg.append(
      el("text", { class: "strong", x: points[n - 1][0] - 14, y: points[n - 1][1] + 2, "text-anchor": "end" }, "+0.72 ticks"),
      el("text", { class: "strong", x: points[0][0] + 14, y: points[0][1] + 8 }, "−0.72 ticks"),
      el("text", { x: left, y: h - 6 }, "Mostly sellers"),
      el("text", { x: x(50), y: h - 6, "text-anchor": "middle" }, "Balanced"),
      el("text", { x: w, y: h - 6, "text-anchor": "end" }, "Mostly buyers"),
    );
    return {
      steps: points.map(([px]) => px),
      say: (i) => [`${i * 10} to ${i * 10 + 10}% waiting to buy`,
        `The price ${orderBook[i] > 0 ? "rises" : "falls"} by ${Math.abs(orderBook[i]).toFixed(2)} ticks on average. A tick is $0.01.`],
    };
  },

  hedging(svg, w, h) {
    const n = hedging.daily.length, bottom = h - 28;
    const value = (i) => hedging.from + i * hedging.step;
    const x = scale(value(0), value(n - 1), 0, w), y = scale(0, 22.6, bottom, 8);
    svg.append(el("line", { class: "zero", x1: 0, x2: w, y1: bottom, y2: bottom }));
    for (const [name, style, label, at] of [["monthly", "mist", "monthly", 3.1], ["weekly", "sky", "weekly", 7.4], ["daily", "gold", "Hedged daily", 14]]) {
      const d = curve(hedging[name].map((v, i) => [x(value(i)), y(v)]));
      const peak = Math.min(...hedging[name].map(y));
      svg.append(el("path", { fill: fade(svg, `${name}-fill`, style, peak, bottom), d: `${d}V${bottom}H0Z` }), el("path", { class: `${style} line`, d }));
      const i = hedging[name].findLastIndex((v) => v > at);
      svg.append(el("text", { class: "strong", x: x(value(i)) + 14, y: y(at) }, label));
    }
    for (const v of [-4, -2, 0, 2, 4]) svg.append(el("text", { x: x(v), y: h - 6, "text-anchor": "middle" }, v ? `${v < 0 ? "−" : "+"}$${Math.abs(v)}` : "$0"));
    const money = (v) => (Math.abs(v) < 0.05 ? "$0" : `${v < 0 ? "−" : "+"}$${Math.abs(v).toFixed(2)}`);
    return {
      steps: hedging.daily.map((_, i) => x(value(i))),
      say: (i) => [`${money(value(i) - 0.1)} to ${money(value(i) + 0.1)}`,
        `${hedging.daily[i].toFixed(1)}% of markets when hedged daily, ${hedging.weekly[i].toFixed(1)}% weekly, ${hedging.monthly[i].toFixed(1)}% monthly`],
    };
  },

  pension(svg, w, h) {
    const left = 36, bottom = h - 28, step = (w - left) / pension.due.length;
    const y = scale(0, 1720, bottom, 6), mid = (i) => left + (i + 0.5) * step;
    for (const v of [0, 500, 1000, 1500]) {
      svg.append(el("line", { class: v ? "grid" : "zero", x1: left, x2: w, y1: y(v), y2: y(v) }),
        el("text", { x: left - 8, y: y(v) + 4.5, "text-anchor": "end" }, v ? `$${v / 1000}` : "0"));
    }
    pension.due.forEach((due, i) => {
      if (!due) return;
      const x = left + i * step + 2, cash = due - pension.bonds[i];
      const slice = y(cash) - y(due) > 1; // thinner than that, the bonds cannot be seen
      svg.append(el("path", { class: "bar sky", d: bar(x, bottom, step - 4, slice ? y(cash) + 1.5 : y(due), slice ? 0 : 3) }));
      if (slice) svg.append(el("path", { class: "bar gold", d: bar(x, y(cash), step - 4, y(due), 3) }));
    });
    svg.append(el("text", { class: "strong", x: mid(3) - step / 2 + 4, y: y(1690) + 5 }, "$1.69 billion in 2029"));
    for (const i of [0, 4, 9, 14]) svg.append(el("text", { x: mid(i), y: h - 6, "text-anchor": "middle" }, pension.start + i));
    svg.append(el("text", { x: w, y: h - 6, "text-anchor": "end" }, pension.start + 19));
    const money = (v) => (v < 1000 ? `$${v} million` : `$${(v / 1000).toFixed(2)} billion`);
    return {
      steps: pension.due.map((_, i) => mid(i)),
      say: (i) => {
        const due = pension.due[i], bonds = pension.bonds[i];
        return [`${pension.start + i}: ${due ? "" : "less than "}${money(due || 5)} due`,
          !due ? "The last payments are small." : bonds ? `Bonds pay $${bonds} million of it, cash pays the rest.` : "Cash pays nearly all of it."];
      },
    };
  },

  recession(svg, w, h) {
    const bottom = h - 28, n = recession.score.length, line = 0;
    const x = scale(0, n - 1, 0, w), y = scale(-4.6, 5.4, bottom, 0);
    const month = w / (n - 1);
    for (const [a, b] of recession.official) svg.append(el("rect", { class: "shade", x: x(a) - month / 2, width: (b - a + 1) * month, y: 0, height: bottom }));
    clip(svg, "above", 0, 0, w, y(line));
    clip(svg, "below", 0, y(line), w, bottom - y(line));
    const d = "M" + recession.score.map((v, i) => `${x(i).toFixed(1)} ${y(Math.max(-9, Math.min(9, v))).toFixed(1)}`).join("L");
    svg.append(
      el("path", { class: "sky line thin", d, "clip-path": "url(#below)" }),
      el("path", { fill: fade(svg, "above-fill", "gold", 0, y(line)), d: `${d}V${y(line)}H0Z`, "clip-path": "url(#above)" }),
      el("path", { class: "gold line", d, "clip-path": "url(#above)" }),
      el("line", { class: "zero", x1: 0, x2: w, y1: y(line), y2: y(line) }),
    );
    if (w > 380) svg.append(el("text", { class: "strong", x: x(50), y: y(line) - 9 }, "Recession")); // no room for it on a phone
    for (const year of [1990, 2000, 2010, 2020]) svg.append(el("text", { x: x((year - recession.start) * 12), y: h - 6, "text-anchor": year === 1990 ? "start" : "middle" }, year));
    const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return {
      steps: recession.score.map((_, i) => x(i)),
      say: (i) => {
        const official = recession.official.some(([a, b]) => i >= a && i <= b), calls = recession.score[i] > 0;
        return [`${names[i % 12]} ${recession.start + Math.floor(i / 12)}`,
          `${calls ? "The rule calls a recession" : "No recession, says the rule"}, ${calls === official ? "and" : "but"} officially it was ${official ? "one" : "a normal month"}.`];
      },
    };
  },

  beam(svg, w, h) {
    const bottom = h - 28, n = beam.network.length;
    const x = scale(0, n - 1, 5, w - 5), y = scale(-1.06, 1.06, bottom, 6);
    svg.append(el("line", { class: "zero", x1: 0, x2: w, y1: y(0), y2: y(0) }));
    const draw = (series, style) => svg.append(el("path", { class: `${style} line`, d: curve(series.map((v, i) => [x(i), y(v)])) }));
    draw(beam.textbook, "sky");
    draw(beam.network, "gold");
    for (let i = 0; i < n; i += 4) svg.append(el("circle", { class: "dot", cx: x(i), cy: y(beam.elements[i]), r: 3.4 }));
    for (const t of [0, 0.25, 0.5, 0.75, 1]) svg.append(el("text", { x: x((t / beam.end) * (n - 1)), y: h - 6, "text-anchor": t ? "middle" : "start" }, t === 1 ? "1 ms" : t));
    return {
      steps: beam.network.map((_, i) => x(i)),
      say: (i) => [`After ${((i / (n - 1)) * beam.end).toFixed(2)} ms`,
        `Finite elements ${signed(beam.elements[i], 2)}, network ${signed(beam.network[i], 2)}, network from the textbook form ${signed(beam.textbook[i], 2)}`],
    };
  },
};

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

for (const box of document.querySelectorAll("[data-chart]")) {
  const tip = document.createElement("div");
  tip.className = "tip";
  let read, guide, svg;

  const draw = () => {
    const w = box.clientWidth, h = box.clientHeight;
    const seen = svg ? svg.getAttribute("class") : still ? "" : "wait";
    svg = el("svg", { width: w, height: h, class: seen });
    read = charts[box.dataset.chart](svg, w, h);
    guide = el("line", { class: "guide", y1: 0, y2: h - 26 });
    svg.append(guide);
    box.replaceChildren(svg, tip);
  };

  const show = (event) => {
    const at = event.clientX - box.getBoundingClientRect().left;
    let i = 0;
    read.steps.forEach((s, k) => { if (Math.abs(s - at) < Math.abs(read.steps[i] - at)) i = k; });
    const [title, text] = read.say(i);
    tip.innerHTML = `<b>${title}</b>${text}`;
    guide.setAttribute("x1", read.steps[i]);
    guide.setAttribute("x2", read.steps[i]);
    const width = tip.offsetWidth, right = read.steps[i] + 14 + width <= box.clientWidth;
    const x = right ? read.steps[i] + 14 : Math.max(0, read.steps[i] - 14 - width);
    const y = box.clientWidth < 420 ? box.clientHeight + 4 : 4; // on a phone: below the chart, not over it
    tip.style.transform = `translate(${x}px, ${y}px)`;
    tip.classList.add("on");
    guide.classList.add("on");
  };
  const hide = () => { tip.classList.remove("on"); guide.classList.remove("on"); };
  box.addEventListener("pointermove", show);
  box.addEventListener("pointerdown", show);
  // After a tap the text stays until the next tap somewhere else.
  box.addEventListener("pointerleave", (event) => { if (event.pointerType !== "touch") hide(); });
  document.addEventListener("pointerdown", (event) => { if (!box.contains(event.target)) hide(); });

  draw();
  let width = box.clientWidth;
  new ResizeObserver(() => {
    if (box.clientWidth !== width) { width = box.clientWidth; draw(); }
  }).observe(box);

  // The first time a chart scrolls into view it is drawn from left to right.
  if (!still) {
    new IntersectionObserver(([entry], watcher) => {
      if (!entry.isIntersecting) return;
      svg.setAttribute("class", "drawn");
      watcher.disconnect();
    }, { threshold: 0.35 }).observe(box);
  }
}
