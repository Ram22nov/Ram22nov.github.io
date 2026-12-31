// The top bar gets a background once the page is scrolled, and marks the section on screen.
const topBar = document.querySelector(".topbar");
const menu = document.querySelectorAll("nav a"), sections = [...document.querySelectorAll("main section")];
function onScroll() {
  topBar.classList.toggle("off", scrollY > innerHeight * 0.4);
  const atEnd = scrollY + innerHeight > document.documentElement.scrollHeight - 4;
  const here = atEnd ? sections.at(-1) : sections.findLast((section) => section.getBoundingClientRect().top < innerHeight * 0.4);
  menu.forEach((link) => link.classList.toggle("here", link.hash === `#${here?.id}`));
}
addEventListener("scroll", onScroll, { passive: true });
onScroll();

// The email buttons. A mail link does nothing on a computer without a mail app, so a click also copies the
// address and says so below the buttons.
for (const link of document.querySelectorAll('.links a[href^="mailto:"]')) {
  const address = link.href.slice("mailto:".length);
  const note = document.createElement("span");
  note.className = "note";
  note.setAttribute("role", "status");
  link.after(note);
  let timer;
  link.addEventListener("click", async () => {
    let text = address;
    try {
      await navigator.clipboard.writeText(address);
      text = `Address copied: ${address}`;
    } catch {
      // The browser does not allow copying. The note still shows the address.
    }
    note.textContent = text;
    const listLeft = note.offsetParent.getBoundingClientRect().left;
    const room = document.documentElement.clientWidth - 16 - listLeft - note.offsetWidth;
    note.style.left = `${Math.min(link.offsetLeft, room)}px`; // under the button, but inside the window
    note.classList.add("on");
    note.scrollIntoView({ block: "nearest" }); // moves the page only if the button is at the bottom of the window
    clearTimeout(timer);
    timer = setTimeout(() => note.classList.remove("on"), 5000);
  });
}

// The candles on the front page. The prices are simulated: a random walk with a small upward trend.
// The random numbers are always the same, so every visitor starts with the same picture.
{
  const SECONDS = 1.5; // the time one candle takes
  const MOVES = 24; // price moves inside one candle
  const START = 71, KEEP = 160; // candles at the start, and at most in memory
  const GOLD = "#f5c451", SKY = "#7db9f7", DARK_SKY = "#5e8ab7", WHITE = "#f2f3f5";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hero = document.querySelector(".hero");
  const canvas = hero.querySelector("canvas");
  const ctx = canvas.getContext("2d");

  let seed = 208;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

  const candles = [];
  let price = 0, trend = 0, average = 0;
  function addCandle() {
    trend = trend * 0.84 + normal() * 0.036 + 0.004;
    const path = [price];
    for (let i = 0; i < MOVES; i++) path.push(path[i] + trend / MOVES + normal() * 0.026);
    price = path[MOVES];
    const before = average;
    average += 0.228 * (price - average);
    candles.push({ path, before, average });
    if (candles.length > KEEP) candles.shift();
  }
  while (candles.length < START) addCandle();

  // Where the chart goes: to the right of the text, or above it in a narrow window.
  let width, height, box, low, high;
  function fit() {
    const sharp = Math.min(devicePixelRatio || 1, 2);
    width = hero.clientWidth;
    height = hero.clientHeight;
    canvas.width = width * sharp;
    canvas.height = height * sharp;
    ctx.scale(sharp, sharp);
    low = high = null;
    const left = Math.max(40, width / 2 - 580) + Math.min(620, width * 0.52) + 10;
    if (innerWidth >= 960) box = { left, right: width - 70, top: height * 0.2, bottom: height * 0.8, step: 26, fade: 190 };
    else if (innerWidth >= 680) box = { left: 0, right: width - 70, top: 104, bottom: 322, step: 26, fade: 90 };
    else box = { left: 0, right: width - 34, top: 90, bottom: 250, step: 21, fade: 50 };
  }

  // The candle with everything that has happened in it so far; part goes from 0 to 1.
  function soFar({ path, before, average }, part) {
    const i = Math.min(MOVES - 1, Math.floor(part * MOVES));
    const close = path[i] + (path[i + 1] - path[i]) * (part * MOVES - i);
    const seen = [...path.slice(0, i + 1), close];
    return { open: path[0], close, low: Math.min(...seen), high: Math.max(...seen), average: before + (average - before) * part };
  }

  let part = calm ? 1 : 0;
  function draw(seconds) {
    part += seconds / SECONDS;
    if (part >= 1 && !calm) { addCandle(); part -= 1; }
    const { left, right, top, bottom, step, fade } = box, body = step * 0.56;
    const count = Math.ceil((right - left) / step) + 3;
    const shown = candles.slice(-count).map((candle, i, { length }) => (
      { x: right - (length - 2 - i + part) * step, ...soFar(candle, i === length - 1 ? part : 1) }));

    // The price scale follows the candles slowly.
    const lowest = Math.min(...shown.map((c) => Math.min(c.low, c.average))), highest = Math.max(...shown.map((c) => c.high));
    const pull = 1 - Math.exp(-1.8 * seconds);
    low = low === null ? lowest : low + (lowest - low) * pull;
    high = high === null ? highest : high + (highest - high) * pull;
    const y = (value) => bottom - ((value - low) / (high - low)) * (bottom - top);

    ctx.clearRect(0, 0, width, height);
    for (const { x, open, close, low, high } of shown) {
      const up = close >= open;
      ctx.strokeStyle = up ? GOLD : SKY;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y(high));
      ctx.lineTo(x, y(low));
      ctx.stroke();
      ctx.fillStyle = up ? GOLD : DARK_SKY;
      ctx.beginPath();
      ctx.roundRect(x - body / 2, y(Math.max(open, close)), body, Math.max(2, y(Math.min(open, close)) - y(Math.max(open, close))), 2.5);
      ctx.fill();
    }

    // The moving average, as one smooth line.
    ctx.strokeStyle = WHITE;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    shown.forEach(({ x, average }, i) => {
      const after = shown[i + 1];
      if (i === 0) ctx.moveTo(x, y(average));
      else if (after) ctx.quadraticCurveTo(x, y(average), (x + after.x) / 2, (y(average) + y(after.average)) / 2);
      else ctx.lineTo(x, y(average));
    });
    ctx.stroke();
    ctx.globalAlpha = 1;

    // The chart fades in from the left.
    const mask = ctx.createLinearGradient(left, 0, left + fade, 0);
    mask.addColorStop(0, "#0000");
    mask.addColorStop(1, "#000");
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
  }

  // Nothing is drawn while the front page is out of sight, and the chart then goes on where it stopped.
  let before = null, waiting = null, visible = true;
  const next = () => { if (visible && !calm) waiting ??= requestAnimationFrame(tick); };
  function tick(now) {
    waiting = null;
    draw(Math.min(50, now - (before ?? now)) / 1000);
    before = now;
    next();
  }
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; next(); }).observe(hero);
  new ResizeObserver(() => {
    if (width === hero.clientWidth && height === hero.clientHeight) return;
    fit();
    draw(0);
  }).observe(hero);
  fit();
  draw(0);
  next();
}
