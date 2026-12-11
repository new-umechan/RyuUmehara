import { figmaStroke } from '/static/home-wave-palette.js';
import { createWaveVector, waveHover } from '/static/home-wave-vector.js';

const modes = [
    [waveHover.parallax, '従来の傾き', '流線全体が傾き、手前と奥の線がずれる。'],
    [waveHover.thicken, '厚みが出る（Home）', '押すと近くの線が手前と奥にわずかに開き、離すと戻る。'],
    [waveHover.fold, '折れる', 'カーソルを通る斜めの折り目で、片側が手前にせり出す。'],
    [waveHover.swirl, 'ねじれる', '中心のまわりで線が巻き込まれ、離れるとほどける。'],
];

function createWaveSource() {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'scroll-wave density-0');
    svg.setAttribute('viewBox', '0 0 1100 492');

    let index = 0;
    for (let k = 0; k <= 198; k += 3) {
        const i = k / 3;
        const a = 1 + (i - 33) * .012;
        const b = .91 + (i - 33) * .009;
        const samples = 80;
        let d = '';
        for (let j = 0; j < samples; j++) {
            const angle = j * 2 * Math.PI / samples;
            const x = 550 + 329 * a * Math.cos(angle) + 82 * Math.cos(3 * angle + i * .066) + 33 * Math.sin(5 * angle + i * .09);
            const y = 246 + 153 * b * Math.sin(angle) + 58 * Math.sin(2 * angle + i * .097) + 28 * Math.cos(4 * angle + i * .08);
            d += `${j ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
        }
        const [color, width] = figmaStroke(index++);
        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', `${d}Z`);
        path.setAttribute('fill', 'none');
        path.setAttribute('data-wave-lanes', String(k));
        path.setAttribute('stroke', color);
        path.setAttribute('stroke-width', String(width));
        path.setAttribute('vector-effect', 'non-scaling-stroke');
        svg.append(path);
    }
    return svg;
}

const source = createWaveSource();
const grid = document.querySelector('[data-samples]');
const playAll = document.querySelector('[data-play-all]');
const status = document.querySelector('[data-status]');
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

const cards = modes.map(([mode, title, description]) => {
    const card = document.createElement('section');
    card.className = 'micro-hover-card';
    const head = document.createElement('div');
    head.className = 'micro-hover-card-head';
    const h2 = document.createElement('h2');
    h2.textContent = title;
    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.textContent = '再生';
    playBtn.disabled = true;
    playBtn.setAttribute('aria-label', `${title} のデモを再生`);
    head.append(h2, playBtn);

    const desc = document.createElement('p');
    desc.textContent = description;

    const stage = document.createElement('div');
    stage.className = 'micro-hover-stage';
    stage.setAttribute('aria-hidden', 'true');
    const fallback = source.cloneNode(true);
    fallback.classList.remove('scroll-wave');
    const canvas = document.createElement('canvas');
    canvas.className = 'micro-hover-canvas';
    canvas.hidden = true;
    const marker = document.createElement('span');
    marker.className = 'micro-hover-marker';
    marker.hidden = true;
    stage.append(fallback, canvas, marker);
    card.append(head, desc, stage);
    grid.append(card);

    const state = {
        renderer: null,
        hovered: false,
        pointer: null,
        demoStart: 0,
        demoUntil: 0,
        mix: 0,
        pressId: null,
        press: 0,
        x: 0,
        y: 0,
        xSlow: 0,
        ySlow: 0,
        prevX: 0,
        prevY: 0,
        vx: 0,
        vy: 0,
        lastTime: 0,
        frame: 0,
        dirty: true,
        wasActive: false,
    };

    const drawCard = time => {
        state.frame = 0;
        if (document.hidden || !state.renderer) return;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const dt = state.lastTime ? Math.min(.05, Math.max(0, (time - state.lastTime) / 1000)) : 1 / 60;
        state.lastTime = time;

        const drawW = fallback.getBoundingClientRect().width;
        const drawH = drawW * 492 / 1100;
        const originX = (rect.width - drawW) * .5;
        const originY = (rect.height - drawH) * .5;
        const halfW = Math.max(1, drawW * .5);
        const cx = rect.width * .5;
        const cy = rect.height * .5;

        const inDemo = time < state.demoUntil;
        marker.hidden = !inDemo;
        let activeInput = state.hovered && state.pointer;
        let pressing = activeInput && state.pressId !== null;
        let targetX = state.x;
        let targetY = state.y;

        if (inDemo) {
            activeInput = true;
            // Hold the cursor still through the press and release.
            const elapsed = time - state.demoStart;
            const p = elapsed < 750 ? elapsed / 1500 : .5 + clamp((elapsed - 2250) / 1500, 0, .5);
            pressing = elapsed >= 1000 && elapsed < 1750;
            targetX = cx + (-.58 + 1.16 * p) * halfW;
            targetY = cy + (.28 + .29 * Math.sin(Math.PI * p)) * (drawH * .5);
            marker.style.transform = `translate(${targetX}px, ${targetY}px) translate(-50%, -50%)`;
            marker.toggleAttribute('data-pressed', pressing);
        } else if (activeInput) {
            targetX = state.pointer.x - rect.left;
            targetY = state.pointer.y - rect.top;
        }

        if (activeInput) {
            if (state.mix < .01) {
                state.x = state.xSlow = state.prevX = targetX;
                state.y = state.ySlow = state.prevY = targetY;
            } else {
                const fastEase = 1 - Math.exp(-dt * 18);
                const slowEase = 1 - Math.exp(-dt * 6.5);
                state.x += (targetX - state.x) * fastEase;
                state.y += (targetY - state.y) * fastEase;
                state.xSlow += (targetX - state.xSlow) * slowEase;
                state.ySlow += (targetY - state.ySlow) * slowEase;
            }
            const dx = (state.x - state.prevX) / halfW;
            const dy = (state.y - state.prevY) / halfW;
            const dragEase = 1 - Math.exp(-dt * 14);
            state.vx += (dx * 1.6 - state.vx) * dragEase;
            state.vy += (dy * 1.6 - state.vy) * dragEase;
            state.prevX = state.x;
            state.prevY = state.y;
        } else {
            const decay = Math.exp(-dt * 5.5);
            const settle = 1 - Math.exp(-dt * 6.5);
            state.vx *= decay;
            state.vy *= decay;
            state.xSlow += (state.x - state.xSlow) * settle;
            state.ySlow += (state.y - state.ySlow) * settle;
        }

        const mixEase = 1 - Math.exp(-dt * (activeInput ? 7.5 : 3.4));
        state.mix += ((activeInput ? 1 : 0) - state.mix) * mixEase;
        state.press += ((pressing ? 1 : 0) - state.press) * (1 - Math.exp(-dt * (pressing ? 16 : 5)));
        const speed = Math.hypot(state.vx, state.vy);
        const maxDrag = .11;
        const clampScale = speed > maxDrag ? maxDrag / speed : 1;
        const dragX = state.vx * clampScale;
        const dragY = state.vy * clampScale;
        const active = activeInput || state.mix >= .002 || state.press >= .002 || Math.hypot(dragX, dragY) >= .002;

        if (!active) {
            state.mix = 0;
            state.press = 0;
            state.vx = 0;
            state.vy = 0;
        }

        if (active || state.dirty || state.wasActive) {
            state.renderer.draw({
                width: rect.width,
                height: rect.height,
                x: originX,
                y: originY,
                scaleX: drawW / 1100,
                scaleY: drawH / 492,
                time,
                frozen: true,
                extraOpacity: 0,
                dockWeight: 0,
                moreRed: false,
                intensity: 0,
                depth: 'flat',
                pointerHover: [state.x, state.y, state.xSlow, state.ySlow],
                pointerDrag: [dragX, dragY, state.mix, state.press],
                pointerBox: [cx, cy, halfW, mode],
            });
            state.dirty = false;
        }

        state.wasActive = active;
        if (active) schedule();
    };

    const schedule = () => {
        if (!state.frame && !document.hidden && state.renderer) {
            state.frame = requestAnimationFrame(drawCard);
        }
    };

    const follow = event => {
        if (event.pointerType === 'touch' && state.pressId !== event.pointerId) return;
        state.demoUntil = 0;
        state.hovered = true;
        state.pointer = { x: event.clientX, y: event.clientY };
        schedule();
    };
    canvas.addEventListener('pointerenter', follow);
    canvas.addEventListener('pointermove', follow);
    canvas.addEventListener('pointerdown', event => {
        if (event.button !== 0 || mode !== waveHover.thicken || state.pressId !== null) return;
        state.pressId = event.pointerId;
        state.press = Math.max(.32, state.press);
        state.mix = Math.max(.6, state.mix);
        state.x = state.xSlow = state.prevX = event.offsetX;
        state.y = state.ySlow = state.prevY = event.offsetY;
        follow(event);
    });
    const leave = () => {
        state.hovered = false;
        state.pointer = null;
        state.pressId = null;
        schedule();
    };
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('pointercancel', leave);
    addEventListener('pointerup', event => {
        if (state.pressId !== event.pointerId) return;
        state.pressId = null;
        if (event.pointerType === 'touch') leave();
    });
    addEventListener('blur', leave);

    function play(time) {
        state.hovered = false;
        state.pointer = null;
        state.pressId = null;
        state.mix = state.press = state.vx = state.vy = state.lastTime = 0;
        state.demoStart = time;
        state.demoUntil = time + 3000;
        schedule();
    }
    playBtn.addEventListener('click', () => play(performance.now()));

    function unavailable() {
        state.renderer = null;
        canvas.hidden = true;
        marker.hidden = true;
        fallback.style.visibility = '';
        playBtn.disabled = true;
        status.textContent = 'WebGLを利用できない図は静止画で表示しています。';
        status.hidden = false;
    }
    createWaveVector(canvas, stage, unavailable).then(renderer => {
        state.renderer = renderer;
        canvas.hidden = false;
        fallback.style.visibility = 'hidden';
        playBtn.disabled = false;
        playAll.hidden = false;
        state.dirty = true;
        schedule();
    }, unavailable);

    return {
        play,
        redraw() {
            state.dirty = true;
            schedule();
        },
    };
});

playAll.addEventListener('click', () => {
    const time = performance.now();
    for (const card of cards) card.play(time);
});

addEventListener('resize', () => {
    for (const card of cards) card.redraw();
});
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) for (const card of cards) card.redraw();
});
