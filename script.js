const canvas = document.getElementById("bg-canvas");
const ctx = canvas.getContext("2d");

let width, height;
let mouse = { x: null, y: null, active: false };

function resizeCanvas() {
  width = canvas.width = window.innerWidth;
  height = canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener("resize", resizeCanvas);

window.addEventListener("mousemove", (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.active = true;
});

window.addEventListener("mouseleave", () => {
  mouse.active = false;
});

window.addEventListener("touchmove", (e) => {
  const t = e.touches[0];
  mouse.x = t.clientX;
  mouse.y = t.clientY;
  mouse.active = true;
}, { passive: true });

window.addEventListener("touchend", () => {
  mouse.active = false;
});

function rand(min, max) {
  return min + Math.random() * (max - min);
}

class Koi {
  constructor(type = "medium") {
    const types = {
      small:  { size: [18, 28], speed: [1.2, 1.8] },
      medium: { size: [30, 44], speed: [0.8, 1.2] },
      large:  { size: [48, 65], speed: [0.45, 0.8] },
      giant:  { size: [70, 95], speed: [0.22, 0.42] }
    };

    const config = types[type];

    this.type = type;
    this.x = rand(0, width);
    this.y = rand(0, height);
    this.angle = rand(0, Math.PI * 2);

    this.size = rand(...config.size);
    this.speed = rand(...config.speed);

    this.turnSpeed = rand(0.01, 0.03) * (35 / this.size);
    this.attraction = rand(0.02, 0.05); // stronger pointer response

    this.wavePhase = rand(0, Math.PI * 2);
    this.waveSpeed = rand(0.08, 0.14);
    this.waveAmplitude = rand(0.35, 0.75); // stronger body motion

    this.colorA = ["#c98924", "#d39c2c", "#b9781d", "#e0ac3b"][Math.floor(Math.random() * 4)];
    this.colorB = ["#ffd27a", "#ffe29a", "#f6c867", "#f9df95"][Math.floor(Math.random() * 4)];

    this.segmentCount = 8;
  }

  update() {
    this.wavePhase += this.waveSpeed;

    if (mouse.active) {
      const dx = mouse.x - this.x;
      const dy = mouse.y - this.y;
      const targetAngle = Math.atan2(dy, dx);

      let diff = targetAngle - this.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      this.angle += diff * this.attraction;
    } else {
      this.angle += Math.sin(this.wavePhase * 0.6) * this.turnSpeed;
    }

    this.x += Math.cos(this.angle) * this.speed;
    this.y += Math.sin(this.angle) * this.speed;

    // wrap around screen
    const pad = this.size * 2;
    if (this.x < -pad) this.x = width + pad;
    if (this.x > width + pad) this.x = -pad;
    if (this.y < -pad) this.y = height + pad;
    if (this.y > height + pad) this.y = -pad;
  }

  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    // glow
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, this.size * 2.2);
    glow.addColorStop(0, "rgba(255, 215, 120, 0.18)");
    glow.addColorStop(1, "rgba(255, 215, 120, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, this.size * 2.2, 0, Math.PI * 2);
    ctx.fill();

    // fish backbone + body wave
    const segmentSpacing = this.size * 0.28;
    const bodyPoints = [];

    for (let i = 0; i < this.segmentCount; i++) {
      const t = i / (this.segmentCount - 1);

      // stronger wave toward tail
      const sway =
        Math.sin(this.wavePhase - i * 0.65) *
        this.waveAmplitude *
        this.size *
        (0.18 + t * 0.75);

      const x = -i * segmentSpacing;
      const y = sway;
      bodyPoints.push({ x, y, t });
    }

    // fins
    ctx.fillStyle = "rgba(255, 220, 150, 0.45)";
    ctx.beginPath();
    ctx.ellipse(-this.size * 0.12, -this.size * 0.22, this.size * 0.22, this.size * 0.08, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(-this.size * 0.12, this.size * 0.22, this.size * 0.22, this.size * 0.08, 0.5, 0, Math.PI * 2);
    ctx.fill();

    // body segments
    for (let i = bodyPoints.length - 1; i >= 0; i--) {
      const p = bodyPoints[i];
      const radiusX = this.size * (0.46 - p.t * 0.27);
      const radiusY = this.size * (0.24 - p.t * 0.14);

      const grad = ctx.createLinearGradient(
        p.x - radiusX,
        p.y,
        p.x + radiusX,
        p.y
      );
      grad.addColorStop(0, this.colorA);
      grad.addColorStop(0.5, this.colorB);
      grad.addColorStop(1, this.colorA);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, Math.max(radiusX, 2), Math.max(radiusY, 1.5), 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // tail
    const tailBase = bodyPoints[bodyPoints.length - 1];
    const tailSwing = Math.sin(this.wavePhase - this.segmentCount * 0.65) * this.size * 0.28;

    ctx.fillStyle = this.colorA;
    ctx.beginPath();
    ctx.moveTo(tailBase.x - this.size * 0.15, tailBase.y);
    ctx.lineTo(tailBase.x - this.size * 0.75, tailBase.y - this.size * 0.22 + tailSwing);
    ctx.lineTo(tailBase.x - this.size * 0.75, tailBase.y + this.size * 0.22 + tailSwing);
    ctx.closePath();
    ctx.fill();

    // head highlight
    ctx.fillStyle = "rgba(255,255,255,0.17)";
    ctx.beginPath();
    ctx.ellipse(this.size * 0.2, -this.size * 0.08, this.size * 0.22, this.size * 0.08, -0.15, 0, Math.PI * 2);
    ctx.fill();

    // eye
    ctx.fillStyle = "#1a140c";
    ctx.beginPath();
    ctx.arc(this.size * 0.42, -this.size * 0.045, Math.max(1.8, this.size * 0.03), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

// More noticeable fish population
const kois = [
  ...Array.from({ length: 5 }, () => new Koi("small")),
  ...Array.from({ length: 4 }, () => new Koi("medium")),
  ...Array.from({ length: 3 }, () => new Koi("large")),
  ...Array.from({ length: 2 }, () => new Koi("giant"))
];

if (window.innerWidth < 768) {
  kois.splice(0, 6);
}

function drawWaterTexture(time) {
  ctx.save();
  ctx.globalAlpha = 0.08;

  for (let i = 0; i < 16; i++) {
    const y = (height / 16) * i + Math.sin(time * 0.0005 + i) * 10;
    ctx.strokeStyle = "rgba(180, 210, 255, 0.15)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= width; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.012 + i + time * 0.001) * 4);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawCursorRipple(time) {
  if (!mouse.active) return;

  ctx.save();
  ctx.strokeStyle = "rgba(255, 215, 140, 0.16)";
  ctx.lineWidth = 1.5;

  for (let i = 0; i < 3; i++) {
    const r = ((time * 0.05 + i * 26) % 90);
    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function animate(time) {
  ctx.clearRect(0, 0, width, height);

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#07111d");
  bg.addColorStop(1, "#0b1f2d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  drawWaterTexture(time);
  drawCursorRipple(time);

  // draw bigger fish first, smaller on top
  kois.sort((a, b) => b.size - a.size);

  kois.forEach((koi) => {
    koi.update();
    koi.draw();
  });

  requestAnimationFrame(animate);
}

animate(0);
