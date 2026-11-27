export function createAnalytics({ getTasks, dateKey, $ }) {
  function weeklyCounts() {
    const result = [];
    const today = new Date();
    const tasks = getTasks();

    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      const key = dateKey(date);
      const count = tasks.filter(task =>
        !task.archived &&
        task.completed &&
        task.completedOn &&
        dateKey(task.completedOn) === key
      ).length;

      result.push({
        key,
        label: date.toLocaleDateString(undefined, { weekday: "short" }),
        count
      });
    }

    return result;
  }

  function monthlyCounts() {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const days = new Date(year, month + 1, 0).getDate();
    const tasks = getTasks();
    const result = [];

    for (let day = 1; day <= days; day++) {
      const key = dateKey(new Date(year, month, day));
      const count = tasks.filter(task =>
        !task.archived &&
        task.completed &&
        task.completedOn &&
        dateKey(task.completedOn) === key
      ).length;

      result.push({ day, count });
    }

    return result;
  }

  function drawBarChart(canvas, labels, values) {
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!ctx || width <= 0 || height <= 0) return;
    const ratio = window.devicePixelRatio || 1;

    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.scale(ratio, ratio);
    ctx.clearRect(0, 0, width, height);

    const style = getComputedStyle(document.body);
    const muted = style.getPropertyValue("--muted").trim();
    const border = style.getPropertyValue("--border").trim();
    const gold = style.getPropertyValue("--gold").trim();
    const max = Math.max(1, ...values);
    const left = 28;
    const right = 12;
    const top = 15;
    const bottom = 30;
    const chartH = height - top - bottom;
    const chartW = width - left - right;
    const tickCount = Math.min(4, max);

    ctx.font = "11px Inter";
    ctx.textAlign = "right";
    ctx.fillStyle = muted;

    for (let i = 0; i <= tickCount; i++) {
      const y = top + chartH * i / tickCount;
      ctx.strokeStyle = border;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(width - right, y);
      ctx.stroke();
      ctx.fillText(String(Math.round(max * (tickCount - i) / tickCount)), left - 7, y + 3);
    }

    const slot = chartW / labels.length;
    const barW = Math.min(24, slot * .48);
    labels.forEach((label, index) => {
      const barH = values[index] / max * chartH;
      const x = left + slot * index + (slot - barW) / 2;
      const y = top + chartH - barH;
      ctx.fillStyle = gold;
      ctx.beginPath();
      ctx.roundRect(x, y, barW, Math.max(2, barH), 4);
      ctx.fill();
      ctx.textAlign = "center";
      ctx.fillStyle = muted;
      ctx.fillText(label, x + barW / 2, height - 9);
    });
  }

  function drawLineChart(canvas, labels, values) {
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!ctx || width <= 0 || height <= 0) return;
    const ratio = window.devicePixelRatio || 1;

    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.scale(ratio, ratio);
    ctx.clearRect(0, 0, width, height);

    const style = getComputedStyle(document.body);
    const muted = style.getPropertyValue("--muted").trim();
    const border = style.getPropertyValue("--border").trim();
    const gold = style.getPropertyValue("--gold").trim();
    const goldRgb = style.getPropertyValue("--chart-gold-rgb").trim();
    const max = Math.max(1, ...values);
    const left = 28;
    const right = 12;
    const top = 18;
    const bottom = 30;
    const chartH = height - top - bottom;
    const chartW = width - left - right;
    const tickCount = Math.min(4, max);

    ctx.font = "11px Inter";
    ctx.textAlign = "right";
    ctx.fillStyle = muted;

    for (let i = 0; i <= tickCount; i++) {
      const y = top + chartH * i / tickCount;
      ctx.strokeStyle = border;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(width - right, y);
      ctx.stroke();
      ctx.fillText(String(Math.round(max * (tickCount - i) / tickCount)), left - 7, y + 3);
    }

    const points = values.map((value, index) => ({
      x: left + (values.length <= 1 ? 0 : index / (values.length - 1) * chartW),
      y: top + chartH - value / max * chartH
    }));

    if (points.length) {
      const gradient = ctx.createLinearGradient(0, top, 0, height - bottom);
      gradient.addColorStop(0, `rgba(${goldRgb},.22)`);
      gradient.addColorStop(1, `rgba(${goldRgb},0)`);
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      points.forEach(point => ctx.lineTo(point.x, point.y));
      ctx.lineTo(points[points.length - 1].x, height - bottom);
      ctx.lineTo(points[0].x, height - bottom);
      ctx.closePath();
      ctx.fillStyle = gradient;
      ctx.fill();

      ctx.beginPath();
      points.forEach((point, index) => {
        if (index === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.strokeStyle = gold;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      points.forEach(point => {
        ctx.beginPath();
        ctx.arc(point.x, point.y, 3, 0, Math.PI * 2);
        ctx.fillStyle = gold;
        ctx.fill();
      });
    }

    const step = Math.max(1, Math.ceil(labels.length / 8));
    ctx.textAlign = "center";
    ctx.fillStyle = muted;
    labels.forEach((label, index) => {
      if (index % step === 0 || index === labels.length - 1) {
        ctx.fillText(label, points[index].x, height - 9);
      }
    });
  }

  function drawDonutChart(canvas, values) {
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    const size = Math.min(canvas.clientWidth || 170, canvas.clientHeight || 170);
    if (!ctx || size <= 0) return;
    const ratio = window.devicePixelRatio || 1;

    canvas.width = size * ratio;
    canvas.height = size * ratio;
    ctx.scale(ratio, ratio);
    ctx.clearRect(0, 0, size, size);

    const style = getComputedStyle(document.body);
    const colors = ["--gold", "--orange", "--green"].map(name =>
      style.getPropertyValue(name).trim()
    );
    const center = size / 2;
    const outerRadius = size * .4;
    const innerRadius = size * .25;
    const total = values.reduce((sum, value) => sum + value, 0);
    const safeTotal = total || 1;
    let angle = -Math.PI / 2;

    values.forEach((value, index) => {
      const slice = value / safeTotal * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(center, center, outerRadius, angle, angle + slice);
      ctx.arc(center, center, innerRadius, angle + slice, angle, true);
      ctx.closePath();
      ctx.fillStyle = colors[index];
      ctx.fill();
      angle += slice;
    });

    ctx.fillStyle = style.getPropertyValue("--text").trim();
    ctx.textAlign = "center";
    ctx.font = `bold ${Math.max(14, size * .12)}px Inter`;
    ctx.fillText(String(total), center, center - 2);
    ctx.font = `${Math.max(8, size * .065)}px Inter`;
    ctx.fillStyle = style.getPropertyValue("--muted").trim();
    ctx.fillText("ACTIVE", center, center + size * .09);
  }

  function render() {
    const active = getTasks().filter(task => !task.archived);
    const completed = active.filter(task => task.completed);
    const week = weeklyCounts();
    const month = monthlyCounts();
    const rate = active.length
      ? Math.round(completed.length / active.length * 100)
      : 0;

    $("analyticsRate").textContent = `${rate}%`;
    $("analyticsWeek").textContent =
      week.reduce((sum, item) => sum + item.count, 0);
    $("analyticsMonth").textContent =
      month.reduce((sum, item) => sum + item.count, 0);
    drawBarChart($("weeklyChart"), week.map(item => item.label), week.map(item => item.count));
    drawLineChart($("monthlyChart"), month.map(item => String(item.day)), month.map(item => item.count));

    const priorities = [
      active.filter(task => task.priority === "High").length,
      active.filter(task => task.priority === "Medium").length,
      active.filter(task => task.priority === "Low").length
    ];
    drawDonutChart($("priorityChart"), priorities);

    const style = getComputedStyle(document.body);
    const labels = [
      ["High", style.getPropertyValue("--gold").trim()],
      ["Medium", style.getPropertyValue("--orange").trim()],
      ["Low", style.getPropertyValue("--green").trim()]
    ];
    $("priorityLegend").innerHTML = labels.map((item, index) => `
      <span>
        <i class="legend-dot" style="background:${item[1]}"></i>
        ${item[0]}
        <b>${priorities[index]}</b>
      </span>
    `).join("");
  }

  return { render, weeklyCounts, monthlyCounts };
}
