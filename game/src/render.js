// The renderer: a follow camera that keeps the player car pointing up, the whole
// circuit drawn underneath (asphalt, kerbs on the corners, checkered start/finish),
// cars, dust, and the full HUD (lap, position, speed, lap times, minimap).
import { FIELD, PALETTE, TRACK, FONT } from './config.js';
import { SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_PAUSE, SCREEN_FINISH } from './world.js';

function fmtTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, -22 + 3, -11 + 4, 46, 24, 7);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.color;
  roundRect(ctx, -23, -12, 46, 24, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Nose stripe + cockpit + spoiler.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(8, -2, 12, 4);
  ctx.fillStyle = '#1b2430';
  roundRect(ctx, -6, -9, 16, 18, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(-4, -8, 10, 3);
  ctx.fillStyle = '#20242a';
  ctx.fillRect(-23, -13, 5, 26);
  // Wheels.
  ctx.fillStyle = '#14161a';
  ctx.fillRect(-16, -14, 10, 4);
  ctx.fillRect(-16, 10, 10, 4);
  ctx.fillRect(10, -14, 10, 4);
  ctx.fillRect(10, 10, 10, 4);
  // Number on the roof.
  if (car.isPlayer) {
    ctx.fillStyle = '#1b2430';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('1', 2, 0);
  }
  ctx.restore();
}

function drawTrack(ctx, world) {
  const pts = world.track.points;
  const n = pts.length;
  // Grass base is the canvas background; draw a sand runoff ring, then asphalt.
  const path = (width) => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < n; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  };
  // Runoff.
  path((TRACK.halfWidth + 34) * 2);
  ctx.strokeStyle = PALETTE.sand;
  ctx.stroke();
  // Kerbs on the corners: short red/white dashes outside the asphalt.
  for (let i = 0; i < n; i += 6) {
    const p = pts[i];
    if (p.curve < 0.3) continue;
    const side = p.curve > 0 ? 1 : 1;
    const nx = -Math.sin(p.heading);
    const ny = Math.cos(p.heading);
    ctx.beginPath();
    ctx.moveTo(p.x + nx * side * (TRACK.halfWidth + 2), p.y + ny * side * (TRACK.halfWidth + 2));
    ctx.lineTo(p.x + nx * side * (TRACK.halfWidth + 2) + Math.cos(p.heading) * 26, p.y + ny * side * (TRACK.halfWidth + 2) + Math.sin(p.heading) * 26);
    ctx.strokeStyle = (Math.floor(i / 6) % 2 === 0) ? PALETTE.kerbRed : PALETTE.kerbWhite;
    ctx.lineWidth = 9;
    ctx.stroke();
  }
  // Asphalt.
  path(TRACK.halfWidth * 2);
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.stroke();
  // Edge lines.
  path(TRACK.halfWidth * 2 - 6);
  ctx.strokeStyle = PALETTE.asphaltEdge;
  ctx.stroke();
  // Centre dashed line.
  ctx.setLineDash([26, 30]);
  path(3);
  ctx.strokeStyle = 'rgba(245,242,232,0.75)';
  ctx.stroke();
  ctx.setLineDash([]);
  // Start/finish: checkered band across the asphalt at sample 0.
  const s0 = pts[0];
  const nx = -Math.sin(s0.heading);
  const ny = Math.cos(s0.heading);
  const sq = 9;
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < Math.floor((TRACK.halfWidth * 2) / sq); c += 1) {
      const across = -TRACK.halfWidth + c * sq;
      const along = r * sq;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(
        s0.x + Math.cos(s0.heading) * along + nx * across,
        s0.y + Math.sin(s0.heading) * along + ny * across,
        sq + 0.5, sq + 0.5,
      );
    }
  }
}

function drawDecor(ctx, world) {
  const { trees, stacks } = world.decorations();
  for (const t of trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(t.x + 4, t.y + 5, t.r, t.r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c6e31';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f8f45';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of stacks) {
    ctx.fillStyle = '#d84336';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grandstand block beside the start straight.
  ctx.save();
  ctx.translate(-450, 430);
  ctx.fillStyle = '#5a6270';
  roundRect(ctx, -190, -26, 380, 52, 6);
  ctx.fill();
  ctx.fillStyle = '#7c8798';
  for (let i = 0; i < 9; i += 1) ctx.fillRect(-178 + i * 40, -20, 30, 12);
  ctx.fillStyle = '#e8e4da';
  ctx.font = 'bold 20px ' + FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SUNSET GP  •  MAIN GRANDSTAND', 0, 12);
  ctx.restore();
}

function drawMinimap(ctx, world) {
  const pts = world.track.points;
  const w = 190;
  const h = 118;
  const x0 = FIELD.width - w - 16;
  const y0 = FIELD.height - h - 16;
  // Fit the whole circuit into the box.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const scale = Math.min((w - 24) / (maxX - minX), (h - 24) / (maxY - minY));
  const cx = x0 + w / 2 - ((minX + maxX) / 2) * scale;
  const cy = y0 + h / 2 - ((minY + maxY) / 2) * scale;
  ctx.save();
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x0, y0, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelBorder;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 1) {
    const px = cx + pts[i].x * scale;
    const py = cy + pts[i].y * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = '#9aa2ad';
  ctx.lineWidth = 4;
  ctx.stroke();
  for (const car of world.cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(cx + car.x * scale, cy + car.y * scale, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHUD(ctx, world) {
  const p = world.player;
  const pos = world.positionOf(p);
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap + position.
  panel(ctx, 16, 16, 218, 86);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 30px ' + FONT;
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(p.lap, 3)}/3`, 30, 52);
  ctx.font = 'bold 22px ' + FONT;
  ctx.fillStyle = pos === 1 ? PALETTE.gold : PALETTE.text;
  ctx.fillText(`${pos}${pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'}  /  4`, 30, 86);
  // Top-right: speed.
  const kmh = Math.round(Math.abs(p.speed) * 0.62);
  panel(ctx, FIELD.width - 216, 16, 200, 86);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 44px ' + FONT;
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), FIELD.width - 62, 62);
  ctx.font = '16px ' + FONT;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('km/h', FIELD.width - 30, 62);
  ctx.font = 'bold 15px ' + FONT;
  ctx.fillStyle = p.offTrack ? PALETTE.red : PALETTE.green;
  ctx.fillText(p.offTrack ? 'OFF TRACK' : 'ON TRACK', FIELD.width - 30, 88);
  // Bottom-left: lap times.
  panel(ctx, 16, FIELD.height - 118, 250, 102);
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px ' + FONT;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('LAP TIMES', 30, FIELD.height - 92);
  ctx.font = '16px ' + FONT;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`Current  ${fmtTime(p.lapTime)}`, 30, FIELD.height - 66);
  ctx.fillText(`Last       ${fmtTime(p.lastLap)}`, 30, FIELD.height - 42);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(`Best       ${fmtTime(p.bestLap)}`, 30, FIELD.height - 18);
  drawMinimap(ctx, world);
  // Centre message.
  if (world.messageT > 0 && world.message) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 54px ' + FONT;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(world.message, FIELD.width / 2 + 3, 178);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(world.message, FIELD.width / 2, 175);
  }
  // Countdown number.
  if (world.screen === SCREEN_COUNTDOWN) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 110px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(String(Math.max(1, world.countdown)), FIELD.width / 2, 330);
  }
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 72px ' + FONT;
  ctx.fillText('SUNSET GP', FIELD.width / 2, 210);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 26px ' + FONT;
  ctx.fillText('A 3-lap sprint around the Sunset Circuit — 4 cars, 1 winner', FIELD.width / 2, 258);
  ctx.font = '19px ' + FONT;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('↑ accelerate   ↓ brake / reverse   ← → steer   P pause   M mute   R restart', FIELD.width / 2, 300);
  ctx.fillStyle = '#111';
  ctx.font = 'bold 22px ' + FONT;
  const label = 'PRESS SPACE TO RACE';
  const w = ctx.measureText(label).width + 44;
  roundRect(ctx, FIELD.width / 2 - w / 2, 330, w, 52, 12);
  ctx.fillStyle = PALETTE.gold;
  ctx.fill();
  ctx.fillStyle = '#1b2430';
  ctx.fillText(label, FIELD.width / 2, 364);
  ctx.font = '16px ' + FONT;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Beat your rivals over 3 laps. Fastest lap wins the bragging rights.', FIELD.width / 2, 420);
}

function drawFinish(ctx, world) {
  ctx.fillStyle = 'rgba(8, 12, 18, 0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const rows = world.results || [];
  const myRow = rows.findIndex((r) => r.isPlayer);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 56px ' + FONT;
  ctx.fillText(myRow === 0 ? 'YOU WIN!' : `P${myRow + 1} — RACE OVER`, FIELD.width / 2, 130);
  ctx.font = '20px ' + FONT;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`Your time ${fmtTime(world.player.finishTime)}   •   Best lap ${fmtTime(world.player.bestLap)}`, FIELD.width / 2, 168);
  const bw = 460;
  const bx = FIELD.width / 2 - bw / 2;
  let y = 200;
  ctx.font = 'bold 20px ' + FONT;
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    panel(ctx, bx, y, bw, 46);
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(bx + 30, y + 23, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  ${r.name}${r.isPlayer ? '  (YOU)' : ''}`, bx + 52, y + 30);
    ctx.textAlign = 'right';
    ctx.fillText(r.finished ? fmtTime(r.time) : 'DNF — lap ' + Math.min(3, r.lap || 1) + '/3', bx + bw - 20, y + 30);
    y += 56;
  }
  ctx.textAlign = 'center';
  ctx.font = '18px ' + FONT;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Press R to race again', FIELD.width / 2, y + 20);
}

export function render(ctx, world) {
  // Grass.
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const p = world.player;
  const zoom = world.screen === SCREEN_TITLE ? 0.42 : 0.85;
  ctx.save();
  if (world.screen === SCREEN_TITLE) {
    // Wide establishing shot: whole circuit, grid on the start line low in frame.
    ctx.translate(FIELD.width / 2, FIELD.height / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-p.x, -p.y + 520);
  } else {
    // Follow cam: player car centred, pointing up.
    ctx.translate(FIELD.width / 2, FIELD.height / 2 + 40);
    ctx.scale(zoom, zoom);
    ctx.rotate(-p.heading - Math.PI / 2);
    ctx.translate(-p.x, -p.y);
  }
  drawDecor(ctx, world);
  drawTrack(ctx, world);
  // Dust particles.
  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max) * 0.7;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Rivals first, player on top.
  for (const car of world.cars) if (!car.isPlayer) drawCar(ctx, car);
  drawCar(ctx, p);
  ctx.restore();

  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world);
  else if (world.screen === SCREEN_FINISH) drawFinish(ctx, world);
  else {
    drawHUD(ctx, world);
    if (world.screen === SCREEN_PAUSE) {
      ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 48px ' + FONT;
      ctx.fillText('PAUSED', FIELD.width / 2, 340);
      ctx.font = '19px ' + FONT;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('P to resume   •   R to restart', FIELD.width / 2, 380);
    }
  }
}
