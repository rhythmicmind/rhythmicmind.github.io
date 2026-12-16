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

class Koi {
  constructor() {
    this.x = Math.random() * width;
    this.y = Math.random() * height;
    this.angle = Math.random() * Math.PI * 2;
    this.speed = 0.6 + Math.random() * 0.5;
    this.turnSpeed = 0.02 + Math.random() * 0.02;
    this.size = 16 + Math.random() * 18;
    this.wiggle = Math.random() * 100;
  }

  update() {
    this.wiggle += 0.08;

    if (mouse.active) {
      const dx = mouse.x - this.x;
      const dy = mouse.y - this.y;
      const targetAngle = Math.atan2(dy, dx);

      let diff = targetAngle - this.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      this.angle += diff * 0.015;
    } else {
      this.angle += Math.sin(this.wiggle * 0.2) * this.turnSpeed;
    }

    this.x += Math.cos(this.angle) * this.speed;
    this.y += Math.sin(this.angle) * this.speed;

    // wrap screen
    if (this.x < -50) this.x = width + 50;
    if (this.x > width + 50) this.x = -50;
    if (this.y < -50) this.y = height + 50;
    if (this.y > height + 50) this.y = -50;
  }

  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    // glow
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, this.size * 2.2);
    glow.addColorStop(0, "rgba(255, 210, 120, 0.12)");
    glow.addColorStop(1, "rgba(255, 210, 120, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, this.size * 2.2, 0, Math.PI * 2);
    ctx.fill();

    // tail sway
    const sway = Math.sin(this.wiggle) * 4;

    // tail
    ctx.fillStyle = "rgba(212, 156, 52, 0.95)";
    ctx.beginPath();
    ctx.moveTo(-this.size, 0);
    ctx.lineTo(-this.size - 12, -8 + sway * 0.2);
    ctx.lineTo(-this.size - 12, 8 + sway * 0.2);
    ctx.closePath();
    ctx.fill();

    // fins
    ctx.fillStyle = "rgba(255, 210, 120, 0.55)";
    ctx.beginPath();
    ctx.ellipse(-4, -8, 8, 3, -0.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(-4, 8, 8, 3, 0.6, 0, Math.PI * 2);
    ctx.fill();

    // body
    const bodyGradient = ctx.createLinearGradient(-this.size, 0, this.size, 0);
    bodyGradient.addColorStop(0, "#c98924");
    bodyGradient.addColorStop(0.5, "#ffd27a");
    bodyGradient.addColorStop(1, "#e3a83a");

    ctx.fillStyle = bodyGradient;
    ctx.beginPath();
    ctx.ellipse(0, 0, this.size, this.size * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // head highlight
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.ellipse(this.size * 0.2, -this.size * 0.12, this.size * 0.35, this.size * 0.12, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // eye
    ctx.fillStyle = "#1b160f";
    ctx.beginPath();
    ctx.arc(this.size * 0.55, -2, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

const fishCount = window.innerWidth < 768 ? 8 : 14;
const kois = Array.from({ length: fishCount }, () => new Koi());

function drawWaterTexture() {
  ctx.save();
  ctx.globalAlpha = 0.06;

  for (let i = 0; i < 18; i++) {
    const y = (height / 18) * i + Math.sin(Date.now() * 0.0005 + i) * 8;
    ctx.strokeStyle = "rgba(180, 210, 255, 0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= width; x += 40) {
      ctx.lineTo(x, y + Math.sin(x * 0.01 + i) * 4);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function animate() {
  ctx.clearRect(0, 0, width, height);

  // water background
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#08111d");
  bg.addColorStop(1, "#0a1b2b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  drawWaterTexture();

  kois.forEach((koi) => {
    koi.update();
    koi.draw();
  });

  requestAnimationFrame(animate);
}

animate();
