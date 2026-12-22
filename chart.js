'use strict';
// Live telemetry chart for the power pages (USB ports and the adjustable supply).
//
// The app owns the sample buffers; this file owns the view (window span, pan
// offset), the axis scaling and the gestures. It replaces the old inline-SVG
// sparkline, which re-serialised its whole DOM on every telemetry frame and could
// only ever draw one metric, at one zoom level, with no axis labelling.
(function (global) {
  'use strict';

  const THEME_DEFAULTS = Object.freeze({
    light: { power: '#357f69', voltage: '#977c40', current: '#6e6e73', grid: '#e5e5ea', text: '#6e6e73', tooltip: '#ffffff', ink: '#1d1d1f' },
    dark: { power: '#9ed6bf', voltage: '#c6af7d', current: '#a1a1a6', grid: '#343437', text: '#a1a1a6', tooltip: '#2c2c2e', ink: '#f5f5f7' }
  });

  function readTheme() {
    const root = document.documentElement;
    const fallback = THEME_DEFAULTS[root.dataset.theme === 'dark' ? 'dark' : 'light'];
    const style = global.getComputedStyle(root);
    return Object.fromEntries(Object.entries(fallback).map(([key, value]) => [key, style.getPropertyValue(`--chart-${key}`).trim() || value]));
  }

  // Cache computed tokens between theme changes; telemetry paints up to 60 Hz.
  let theme = readTheme();

  // Each metric reads one field of a sample record ({t, v, a, w}) and scales it
  // into display units. `floor` keeps an idle channel from magnifying ADC noise
  // into a full-height sawtooth.
  const METRICS = Object.freeze({
    power: {
      key: 'w', get label(){return tr("chart.power");}, unit: 'W', scale: 1, decimals: 2, floor: 1,
      get stroke(){return theme.power;}
    },
    voltage: {
      key: 'v', get label(){return tr("chart.voltage");}, unit: 'V', scale: 1, decimals: 2, floor: 1,
      get stroke(){return theme.voltage;}
    },
    current: {
      key: 'a', get label(){return tr("chart.current");}, unit: 'mA', scale: 1000, decimals: 0, floor: 100,
      get stroke(){return theme.current;}
    }
  });
  const METRIC_ORDER = Object.freeze(['power', 'voltage', 'current']);

  const DEFAULT_SPAN_MS = 45_000;
  const MIN_SPAN_MS = 1_000;
  // The curves are a live-trend view, not a logger: two minutes is as far back as
  // anyone needs to look, so zooming out stops there instead of showing the whole
  // buffer.
  const MAX_SPAN_MS = 120_000;
  // Time constant of the optional first-order low-pass. Expressed in milliseconds
  // rather than as a fixed per-sample weight so the smoothing looks the same no
  // matter what rate the samples arrive at.
  const SMOOTHING_TAU_MS = 700;
  const MAX_TICKS_Y = 4;
  const MAX_TICKS_X = 6;
  const TIME_STEPS_S = [0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];
  const PAD = { top: 13, right: 10, bottom: 20, left: 48 };
  const FONT = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif';

  const clamp = (value, minimum, maximum) => Math.min(Math.max(value, minimum), maximum);

  // Round the axis ceiling up to a readable step (1 / 2 / 2.5 / 5 / 10 × magnitude).
  function niceScale(maximum, maxTicks) {
    if (!(maximum > 0)) return { max: 1, step: 1 };
    const magnitude = 10 ** Math.floor(Math.log10(maximum / maxTicks));
    for (const multiplier of [1, 2, 2.5, 5, 10]) {
      const step = multiplier * magnitude;
      const steps = Math.ceil(maximum / step - 1e-9);
      if (steps <= maxTicks) return { max: steps * step, step };
    }
    const step = 10 * magnitude;
    return { max: Math.ceil(maximum / step - 1e-9) * step, step };
  }

  const decimalsForStep = step => (step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3);

  // Weight of one low-pass step. Derived from the real gap between two samples, so a
  // burst of samples cannot over-smooth and a slow channel is not left unsmoothed.
  function smoothingAlpha(deltaMs) {
    const gap = clamp(deltaMs, 0, 5_000);
    if (!(gap > 0)) return 1;
    return 1 - Math.exp(-gap / SMOOTHING_TAU_MS);
  }

  // Time is always expressed as how long ago a point was sampled, relative to the
  // newest sample. The window can only look backwards, so labels carry no sign —
  // the axis ticks and the hover readout both read as plain elapsed seconds.
  // `decimals` follows the tick step, not the magnitude: rounding an 88.4 s offset
  // to whole seconds made every tick on a 0.2 s-stepped axis read "88s".
  function formatOffset(milliseconds, decimals = 0) {
    const seconds = Math.abs(milliseconds) / 1_000;
    if (seconds < 0.05) return '0s';
    const factor = 10 ** decimals;
    return `${Math.round(seconds * factor) / factor}s`;
  }

  // The widest step that still fits MAX_TICKS_X ticks into the given span.
  const stepForSpan = span => span === DEFAULT_SPAN_MS
    ? 15_000
    : (TIME_STEPS_S.find(seconds => span / (seconds * 1000) <= MAX_TICKS_X) || TIME_STEPS_S[TIME_STEPS_S.length - 1]) * 1000;
  // Sub-second steps need one decimal to stay readable; whole-second steps round.
  const tickDecimals = stepMs => (stepMs < 1_000 ? 1 : 0);

  // Samples are sorted by time, so the visible window is a pair of binary searches
  // instead of a walk over the whole buffer on every frame.
  function lowerBound(samples, time) {
    let low = 0;
    let high = samples.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (samples[middle].t < time) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  function upperBound(samples, time) {
    let low = 0;
    let high = samples.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (samples[middle].t <= time) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  class LiveTelemetryChart {
    constructor(options = {}) {
      this.host = options.host;
      this.metric = METRICS[options.metric] ? options.metric : 'power';
      this.label = options.label || tr("chart.liveChart");
      this.samples = [];
      this.on = false;
      // `freeze` pins the plot to the newest sample at the moment the user paused.
      // Keep the view fixed during hover, zoom and other redraws. The app also stops
      // appending curve samples while paused, then resumes from the latest reading.
      this.freeze = null;
      this.smoothing = false;
      this.series = null;
      this.view = options.view || { span: DEFAULT_SPAN_MS, offset: 0 };
      this.chip = options.chip || null;
      this.hover = null;
      this.drag = null;
      this.frame = 0;
      this.width = 0;
      this.height = 0;
      this.dpr = 0;
      this.plot = { left: PAD.left, right: 1, top: PAD.top, bottom: 1, width: 1, height: 1 };

      this.canvas = document.createElement('canvas');
      this.canvas.className = 'telemetry-chart-canvas';
      this.canvas.style.fontVariantNumeric = 'tabular-nums';
      this.canvas.setAttribute('role', 'img');
      this.host.append(this.canvas);
      this.ctx = this.canvas.getContext('2d');

      this.bind();
      this.observer = new ResizeObserver(() => this.measure());
      this.observer.observe(this.canvas);
      this.syncAccessibility();
      this.syncChip();
      this.measure();
    }

    // --- public API -------------------------------------------------------

    setMetric(metric) {
      if (!METRICS[metric] || metric === this.metric) return;
      this.metric = metric;
      this.series = null;
      this.syncAccessibility();
      this.syncChip();
      this.requestDraw();
    }

    setSmoothing(enabled) {
      const next = Boolean(enabled);
      if (next === this.smoothing) return;
      this.smoothing = next;
      this.series = null; // the filtered series is keyed to this flag
      this.requestDraw();
    }

    setPaused(paused) {
      const next = Boolean(paused);
      if (next === Boolean(this.freeze)) return;
      this.freeze = next ? { newest: this.liveNewest() } : null;
      this.requestDraw();
    }

    setData(samples, options = {}) {
      this.samples = Array.isArray(samples) ? samples : [];
      if (typeof options.on === 'boolean') this.on = options.on;
      if (typeof options.paused === 'boolean') this.setPaused(options.paused);
      // While frozen there is nothing new to show, so data flow must not repaint:
      // the only redraws left are the ones the user asks for (hover, zoom, pan).
      if (!this.freeze) this.requestDraw();
    }

    liveNewest() {
      const samples = this.samples;
      return samples.length ? samples[samples.length - 1].t : 0;
    }

    zoom(factor, ratio = 0.5) {
      const { newest, maxSpan, buffered } = this.bounds();
      const span = this.currentSpan();
      const offset = clamp(this.view.offset || 0, 0, Math.max(0, buffered - span));
      const windowStart = newest - offset - span;
      const anchor = windowStart + ratio * span;
      const nextSpan = clamp(span * factor, MIN_SPAN_MS, maxSpan);
      const nextEnd = anchor - ratio * nextSpan + nextSpan;
      this.view.span = nextSpan;
      this.view.offset = clamp(newest - nextEnd, 0, Math.max(0, buffered - nextSpan));
      this.syncChip();
      this.requestDraw();
    }

    panBy(pixels) {
      const { maxOffset } = this.bounds();
      const span = this.currentSpan();
      const delta = this.plot.width > 0 ? (pixels / this.plot.width) * span : 0;
      this.view.offset = clamp((this.view.offset || 0) + delta, 0, maxOffset);
      this.syncChip();
      this.requestDraw();
    }

    reset() {
      this.view.span = DEFAULT_SPAN_MS;
      this.view.offset = 0;
      this.syncChip();
      this.requestDraw();
    }
    destroy() {
      this.observer?.disconnect();
      if (this.frame) cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.canvas.remove();
    }

    // --- view helpers -----------------------------------------------------

    bounds() {
      const samples = this.samples;
      const count = samples.length;
      const newest = this.freeze ? this.freeze.newest : this.liveNewest();
      const oldest = count ? samples[0].t : 0;
      const buffered = Math.max(newest - oldest, 0);
      const maxSpan = Math.min(Math.max(DEFAULT_SPAN_MS, buffered), MAX_SPAN_MS);
      const span = clamp(this.view.span || DEFAULT_SPAN_MS, MIN_SPAN_MS, maxSpan);
      return {
        newest,
        oldest,
        buffered,
        maxSpan,
        // The window must stop at the oldest buffered sample. This used to be
        // `buffered - MIN_SPAN_MS`, which ignored the span: with a 120 s view the
        // left edge could be panned `span - MIN_SPAN` past the data, showing a
        // stretch of empty axis out to 150 s and beyond.
        maxOffset: Math.max(0, buffered - span)
      };
    }

    currentSpan() {
      const { maxSpan } = this.bounds();
      return clamp(this.view.span || DEFAULT_SPAN_MS, MIN_SPAN_MS, maxSpan);
    }

    // First-order low-pass, y[n] = y[n-1] + α·(x[n] − y[n-1]) with α derived from the
    // real gap between samples so the smoothing is independent of the sample rate.
    //
    // Returns the filtered values aligned with `samples`, or null when smoothing is
    // off. The result is cached and only extended as samples are appended; a trim
    // (the head timestamp moves), a metric change or toggling the filter rebuilds it
    // once from the start of the buffer, which is what keeps the left edge of the
    // window from showing the filter settling in from zero.
    seriesValues() {
      if (!this.smoothing) return null;
      const samples = this.samples;
      const metric = METRICS[this.metric];
      const length = samples.length;
      const head = length ? samples[0].t : 0;
      const cache = this.series;

      if (!cache || cache.metric !== this.metric || cache.head !== head || cache.length > length) {
        const values = new Array(length);
        let previous = 0;
        let previousTime = 0;
        for (let index = 0; index < length; index += 1) {
          const raw = (samples[index][metric.key] || 0) * metric.scale;
          if (index === 0) previous = raw;
          else previous += smoothingAlpha(samples[index].t - previousTime) * (raw - previous);
          values[index] = previous;
          previousTime = samples[index].t;
        }
        this.series = { metric: this.metric, head, length, values };
        return values;
      }

      for (let index = cache.length; index < length; index += 1) {
        const raw = (samples[index][metric.key] || 0) * metric.scale;
        cache.values[index] = cache.values[index - 1] + smoothingAlpha(samples[index].t - samples[index - 1].t) * (raw - cache.values[index - 1]);
      }
      cache.length = length;
      return cache.values;
    }

    syncChip() {
      if (this.chip) this.chip.textContent = METRICS[this.metric].label;
    }

    syncAccessibility() {
      const meta = METRICS[this.metric];
      this.canvas.setAttribute('aria-label', tr("chart.valueValueHistoryValueScrollToZoomDragTo",{value1:this.label,value2:meta.label,value3:meta.unit}));
    }

    requestDraw() {
      if (this.frame) return;
      this.frame = requestAnimationFrame(() => this.draw());
    }

    measure() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = global.devicePixelRatio || 1;
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      if (width === this.width && height === this.height && dpr === this.dpr) return;
      this.width = width;
      this.height = height;
      this.dpr = dpr;
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
      this.plot = {
        left: PAD.left,
        right: Math.max(PAD.left + 1, width - PAD.right),
        top: PAD.top,
        bottom: Math.max(PAD.top + 1, height - PAD.bottom)
      };
      this.plot.width = this.plot.right - this.plot.left;
      this.plot.height = this.plot.bottom - this.plot.top;
      this.requestDraw();
    }

    // --- gestures ---------------------------------------------------------

    ratioAt(clientX) {
      const rect = this.canvas.getBoundingClientRect();
      return clamp((clientX - rect.left - this.plot.left) / this.plot.width, 0, 1);
    }

    bind() {
      const canvas = this.canvas;

      canvas.addEventListener('wheel', (event) => {
        // Keep the wheel from scrolling the page: the chart owns it while hovered.
        event.preventDefault();
        this.zoom(event.deltaY > 0 ? 1.25 : 0.8, this.ratioAt(event.clientX));
      }, { passive: false });

      canvas.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        canvas.setPointerCapture(event.pointerId);
        this.drag = { pointerId: event.pointerId, x: event.clientX };
        canvas.classList.add('dragging');
      });

      canvas.addEventListener('pointermove', (event) => {
        if (this.drag && this.drag.pointerId === event.pointerId) {
          this.panBy(event.clientX - this.drag.x);
          this.drag.x = event.clientX;
        }
        this.hover = this.ratioAt(event.clientX);
        this.requestDraw();
      });

      const endDrag = (event) => {
        if (!this.drag || this.drag.pointerId !== event.pointerId) return;
        this.drag = null;
        canvas.classList.remove('dragging');
      };
      canvas.addEventListener('pointerup', endDrag);
      canvas.addEventListener('pointercancel', endDrag);
      canvas.addEventListener('pointerleave', () => {
        if (this.drag) return;
        this.hover = null;
        this.requestDraw();
      });
      canvas.addEventListener('dblclick', () => this.reset());
    }

    // --- painting ---------------------------------------------------------

    draw() {
      this.frame = 0;
      const ctx = this.ctx;
      if (!ctx || !this.width || !this.height) return;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.width, this.height);

      const metric = METRICS[this.metric];
      const plot = this.plot;
      const samples = this.samples;
      const { newest, maxSpan, maxOffset } = this.bounds();
      const span = clamp(this.view.span || DEFAULT_SPAN_MS, MIN_SPAN_MS, maxSpan);
      const offset = clamp(this.view.offset || 0, 0, maxOffset);
      this.view.span = span;
      this.view.offset = offset;

      const windowEnd = newest - offset;
      const windowStart = windowEnd - span;

      // Locate the window with two binary searches: the buffer holds thousands of
      // samples and this runs on every frame.
      const start = lowerBound(samples, windowStart);
      const end = upperBound(samples, windowEnd);

      const smoothed = this.seriesValues();
      const valueAt = smoothed && smoothed.length === samples.length
        ? (index) => smoothed[index]
        : (index) => (samples[index][metric.key] || 0) * metric.scale;

      let peak = 0;
      for (let index = start; index < end; index += 1) {
        const value = valueAt(index);
        if (value > peak) peak = value;
      }
      const scale = niceScale(Math.max(peak * 1.08, metric.floor), MAX_TICKS_Y);
      const yOf = value => plot.bottom - clamp(value / scale.max, 0, 1) * plot.height;
      const xOf = time => plot.left + ((time - windowStart) / span) * plot.width;

      this.drawGrid(ctx, scale, { newest, windowStart, windowEnd, span, xOf });

      if (end > start) {
        const points = this.buildPoints({ start, end, windowStart, windowEnd, valueAt, xOf, yOf });
        if (points.length > 1) {
          ctx.beginPath();
          ctx.moveTo(points[0][0], plot.bottom);
          for (const [x, y] of points) ctx.lineTo(x, y);
          ctx.lineTo(points[points.length - 1][0], plot.bottom);
          ctx.closePath();
          ctx.fillStyle = this.on ? metric.stroke : theme.current;
          ctx.globalAlpha = this.on ? .055 : .035;
          ctx.fill();
          ctx.globalAlpha = 1;

          ctx.beginPath();
          ctx.moveTo(points[0][0], points[0][1]);
          for (let index = 1; index < points.length; index += 1) ctx.lineTo(points[index][0], points[index][1]);
          ctx.strokeStyle = this.on ? metric.stroke : theme.current;
          ctx.lineWidth = 2;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.stroke();
        }
        this.drawLiveEdge(ctx, { end, valueAt, xOf, yOf, offset });
      } else {
        ctx.fillStyle = theme.text;
        ctx.font = FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tr("chart.waitingForSamples"), (plot.left + plot.right) / 2, (plot.top + plot.bottom) / 2);
      }

      if (this.hover !== null && end > start) {
        this.drawHover(ctx, { start, end, valueAt, xOf, yOf, newest, windowStart, span });
      }
    }

    // One vertical bucket per pixel column, keeping the min and the max so a
    // narrow spike survives the downsampling instead of being averaged away.
    buildPoints({ start, end, windowStart, windowEnd, valueAt, xOf, yOf }) {
      const samples = this.samples;
      const count = end - start;
      const columns = Math.max(1, Math.floor(this.plot.width));
      const bucket = count / columns;
      const points = [];
      if (bucket <= 2) {
        for (let index = start; index < end; index += 1) points.push([xOf(samples[index].t), yOf(valueAt(index))]);
      } else {
        for (let cursor = start; cursor < end; cursor += bucket) {
          const from = Math.floor(cursor);
          const stop = Math.min(end, Math.floor(cursor + bucket));
          let low = Infinity;
          let high = -Infinity;
          let lowIndex = from;
          let highIndex = from;
          for (let index = from; index < stop; index += 1) {
            const value = valueAt(index);
            if (value < low) { low = value; lowIndex = index; }
            if (value > high) { high = value; highIndex = index; }
          }
          const order = lowIndex === highIndex ? [lowIndex] : (lowIndex < highIndex ? [lowIndex, highIndex] : [highIndex, lowIndex]);
          for (const index of order) points.push([xOf(samples[index].t), yOf(valueAt(index))]);
        }
      }
      // Keep the visible line pinned to the time-window edges between samples.
      const boundaryPoint = (time, before, after) => {
        const ratio = (time - samples[before].t) / (samples[after].t - samples[before].t);
        return [xOf(time), yOf(valueAt(before) + ratio * (valueAt(after) - valueAt(before)))];
      };
      if (start > 0 && start < end && samples[start - 1].t < windowStart && samples[start].t > windowStart) {
        points.unshift(boundaryPoint(windowStart, start - 1, start));
      }
      if (end > start && end < samples.length && samples[end - 1].t < windowEnd && samples[end].t > windowEnd) {
        points.push(boundaryPoint(windowEnd, end - 1, end));
      }
      return points;
    }

    drawGrid(ctx, scale, view) {
      const plot = this.plot;
      const decimals = decimalsForStep(scale.step);
      const ticks = Math.round(scale.max / scale.step);

      ctx.font = FONT;
      ctx.lineWidth = 1;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let index = 0; index <= ticks; index += 1) {
        const value = index * scale.step;
        const y = Math.round(plot.bottom - (value / scale.max) * plot.height) + 0.5;
        ctx.strokeStyle = theme.grid;
        ctx.beginPath();
        ctx.moveTo(plot.left, y);
        ctx.lineTo(plot.right, y);
        ctx.stroke();
        ctx.fillStyle = theme.text;
        ctx.fillText(value.toFixed(decimals), plot.left - 7, y);
      }

      // Ticks are anchored on the newest sample, so the rightmost one reads exactly
      // "0s" while the view follows live data instead of drifting to an arbitrary offset.
      const stepMs = stepForSpan(view.span);
      const lastIndex = Math.floor((view.windowEnd - view.newest) / stepMs);
      const firstIndex = Math.ceil((view.windowStart - view.newest) / stepMs);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let index = firstIndex; index <= lastIndex; index += 1) {
        const time = view.newest + index * stepMs;
        const x = Math.round(view.xOf(time)) + 0.5;
        ctx.strokeStyle = theme.grid;
        ctx.beginPath();
        ctx.moveTo(x, plot.top);
        ctx.lineTo(x, plot.bottom);
        ctx.stroke();
        const label = formatOffset(index * stepMs, tickDecimals(stepMs));
        const half = ctx.measureText(label).width / 2;
        ctx.fillStyle = theme.text;
        ctx.fillText(label, clamp(x, plot.left + half, plot.right - half), plot.bottom + 5);
      }
    }

    drawLiveEdge(ctx, { end, valueAt, xOf, yOf, offset }) {
      if (offset > 250 || end <= 0) return;
      const last = end - 1;
      const x = xOf(this.samples[last].t);
      if (x < this.plot.left || x > this.plot.right) return;
      ctx.beginPath();
      ctx.arc(x, yOf(valueAt(last)), 3, 0, Math.PI * 2);
      ctx.fillStyle = this.on ? METRICS[this.metric].stroke : theme.current;
      ctx.fill();
    }

    drawHover(ctx, view) {
      const plot = this.plot;
      const samples = this.samples;
      const meta = METRICS[this.metric];
      const time = view.windowStart + this.hover * view.span;
      const x = plot.left + this.hover * plot.width;

      let nearest = view.start;
      let distance = Infinity;
      for (let index = view.start; index < view.end; index += 1) {
        const delta = Math.abs(samples[index].t - time);
        if (delta < distance) { distance = delta; nearest = index; }
      }
      const value = view.valueAt(nearest);
      const y = view.yOf(value);

      ctx.strokeStyle = theme.text;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, plot.top);
      ctx.lineTo(Math.round(x) + 0.5, plot.bottom);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = meta.stroke;
      ctx.fill();

      const decimals = meta.decimals === 0 ? 0 : value < 10 ? 2 : 1;
      // Same rule as the axis ticks: the time precision follows the tick step of the
      // current span, so a 0.2 s-stepped view reads "88.4s" instead of four "88s".
      const text = `${formatOffset(samples[nearest].t - view.newest, tickDecimals(stepForSpan(view.span)))} · ${value.toFixed(decimals)} ${meta.unit}`;
      ctx.font = FONT;
      const boxWidth = Math.min(plot.width, ctx.measureText(text).width + 16);
      const boxHeight = 20;
      const boxX = clamp(x - boxWidth / 2, plot.left, Math.max(plot.left, plot.right - boxWidth));
      const boxY = plot.top + 1;
      ctx.fillStyle = theme.tooltip;
      ctx.strokeStyle = theme.grid;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 5);
      else ctx.rect(boxX, boxY, boxWidth, boxHeight);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = theme.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, boxX + boxWidth / 2, boxY + boxHeight / 2);
    }
  }

  const charts = new Map();

  global.addEventListener('hub-theme-change', () => {
    theme = readTheme();
    // Paused charts must repaint too, without changing their frozen time window.
    for (const chart of charts.values()) chart.requestDraw();
  });

  function mount(host, key, options = {}) {
    if (!host) return null;
    const existing = charts.get(key);
    if (existing && existing.host === host) return existing;
    existing?.destroy();
    const chart = new LiveTelemetryChart({ ...options, host });
    charts.set(key, chart);
    return chart;
  }

  function get(key) {
    const chart = charts.get(key);
    return chart && chart.canvas.isConnected ? chart : null;
  }

  function all() {
    return [...charts.values()].filter(chart => chart.canvas.isConnected);
  }

  function destroyAll() {
    for (const chart of charts.values()) chart.destroy();
    charts.clear();
  }

  global.HubChart = {
    mount,
    get,
    all,
    destroyAll,
    metrics: METRICS,
    order: METRIC_ORDER,
    defaultSpanMs: DEFAULT_SPAN_MS
  };
})(window);
